import type { BacklogMoods } from "@backlogify/types";
import {
	type BeforeApplicationShutdown,
	Inject,
	Injectable,
	Logger,
} from "@nestjs/common";
import { inArray, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { errorStack } from "../common/error-stack";
import { DRIZZLE, gameTraits } from "../database";
import * as schema from "../database/schema";
import type { RawgTraits } from "../rawg/interfaces/rawg.interface";
import { RawgService } from "../rawg/rawg.service";
import { getMoods } from "./moods";

type TraitsRow = typeof gameTraits.$inferSelect;

const DAY_MS = 24 * 60 * 60 * 1000;
// Tags hardly change once a game is out
const REFRESH_MS = 180 * DAY_MS;
// A game with nothing to go on may get tags later
const RETRY_MS = 30 * DAY_MS;
// After an outage, so it isn't met with more requests
const PAUSE_MS = 5 * 60 * 1000;
// RAWG often answers the second time
const MAX_FAILURES = 3;
// At most 3,000 of the 20,000 requests RAWG allows a month, for the whole site
const MAX_REQUESTS_A_DAY = 100;
// Two of the largest libraries
const MAX_WAITING = 10_000;

/**
 * Asked about in every batch. The ids filter isn't in RAWG's docs, so if this
 * game is missing it has stopped working, and the other games aren't gone.
 */
export const KNOWN_GAME = "3498";
/** RAWG answers for 40 games at a time */
const BATCH = 39;

// The only IDs RAWG has. The database would take others.
const isRawgId = (id: string) => /^[1-9]\d{0,8}$/.test(id);

function isDue({ genres, tags, checkedAt }: TraitsRow): boolean {
	const isEmpty = genres.length === 0 && tags.length === 0;
	const age = Date.now() - checkedAt.getTime();
	return age > (isEmpty ? RETRY_MS : REFRESH_MS);
}

/**
 * RAWG's genres and tags, which say what mood a game suits. Nobody waits for
 * RAWG: games it hasn't been asked about are looked up in the background, once
 * for everyone.
 */
@Injectable()
export class GameTraitsService implements BeforeApplicationShutdown {
	private readonly logger = new Logger(GameTraitsService.name);
	private readonly waiting = new Set<string>();
	private working: Promise<void> | null = null;
	private stopped = false;
	private pausedUntil = 0;
	private requestsToday = 0;
	private dayStartedAt = 0;

	constructor(
		@Inject(DRIZZLE) private readonly db: NodePgDatabase<typeof schema>,
		private readonly rawg: RawgService,
	) {}

	/** The moods of these games, as far as we know them. */
	async getMoods(ids: string[]): Promise<BacklogMoods> {
		const wanted = ids.filter(isRawgId);
		const rows =
			wanted.length > 0
				? await this.db
						.select()
						.from(gameTraits)
						.where(inArray(gameTraits.externalServiceId, wanted))
				: [];
		const known = new Set(rows.map((row) => row.externalServiceId));
		const missing = wanted.filter((id) => !known.has(id));
		const due = rows.filter(isDue).map((row) => row.externalServiceId);
		// Games nobody has looked up go first
		this.lookUp([...missing, ...due]);

		return {
			games: Object.fromEntries(
				rows.map((row) => [row.externalServiceId, getMoods(row)]),
			),
			pending: missing.length,
			sorting: missing.length > 0 && this.working !== null,
		};
	}

	/** Once there is nothing left to look up. */
	async whenIdle(): Promise<void> {
		while (this.working) await this.working;
	}

	// Before the database connection closes
	async beforeApplicationShutdown(): Promise<void> {
		this.stopped = true;
		this.waiting.clear();
		await this.working;
	}

	private lookUp(ids: string[]): void {
		if (this.stopped || Date.now() < this.pausedUntil) return;
		if (!this.hasRequestsLeft()) return;
		for (const id of ids) {
			if (this.waiting.size >= MAX_WAITING) break;
			this.waiting.add(id);
		}
		if (this.waiting.size === 0) return;
		this.working ??= this.work().finally(() => {
			this.working = null;
		});
	}

	/** One batch at a time, so searches aren't held up. */
	private async work(): Promise<void> {
		// Lets the request that asked go first
		await new Promise((resolve) => setImmediate(resolve));
		let failures = 0;
		while (this.waiting.size > 0) {
			if (!this.hasRequestsLeft()) {
				this.logger.warn("Asked RAWG for enough genres and tags for today");
				break;
			}
			this.requestsToday++;
			const batch = [...this.waiting].slice(0, BATCH);
			try {
				await this.save(batch, await this.ask(batch));
				failures = 0;
				for (const id of batch) this.waiting.delete(id);
			} catch (error) {
				this.logger.warn(`Genre and tag lookup failed: ${errorStack(error)}`);
				failures++;
				if (failures === MAX_FAILURES) {
					this.logger.warn("Too many failed, pausing genre and tag lookups");
					this.pausedUntil = Date.now() + PAUSE_MS;
					break;
				}
			}
		}
		// Whoever picks next asks again about any that are left
		this.waiting.clear();
	}

	private hasRequestsLeft(): boolean {
		if (Date.now() - this.dayStartedAt > DAY_MS) {
			this.dayStartedAt = Date.now();
			this.requestsToday = 0;
		}
		return this.requestsToday < MAX_REQUESTS_A_DAY;
	}

	/** What RAWG says, by ID. Games it doesn't have are left out. */
	private async ask(ids: string[]): Promise<Map<string, RawgTraits>> {
		const games = await this.rawg.getTraits([...new Set([KNOWN_GAME, ...ids])]);
		const byId = new Map(games.map((game) => [String(game.id), game]));
		if (!byId.has(KNOWN_GAME)) {
			throw new Error("RAWG didn't answer about the games we asked for");
		}
		return byId;
	}

	private async save(
		ids: string[],
		games: Map<string, RawgTraits>,
	): Promise<void> {
		// Always in the same order, or two saves at once can deadlock
		const rows = [...ids].sort().map((externalServiceId) => {
			const game = games.get(externalServiceId);
			return {
				externalServiceId,
				genres: game?.genres?.map(({ slug }) => slug) ?? [],
				tags:
					game?.tags
						// The rest are the same tags in Russian
						?.filter(({ language }) => !language || language === "eng")
						.map(({ slug }) => slug) ?? [],
				checkedAt: new Date(),
			};
		});
		await this.db
			.insert(gameTraits)
			.values(rows)
			.onConflictDoUpdate({
				target: gameTraits.externalServiceId,
				set: {
					genres: sql`excluded.genres`,
					tags: sql`excluded.tags`,
					checkedAt: sql`excluded.checked_at`,
				},
			});
	}
}
