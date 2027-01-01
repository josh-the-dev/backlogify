import {
	type BeforeApplicationShutdown,
	HttpException,
	HttpStatus,
	Inject,
	Injectable,
	Logger,
} from "@nestjs/common";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { errorStack } from "../common/error-stack";
import { WikidataService } from "../covers/wikidata.service";
import { DRIZZLE, steamGames } from "../database";
import * as schema from "../database/schema";
import type { GameSummary } from "../games/games.service";
import type { RawgGame } from "../rawg/interfaces/rawg.interface";
import { RawgService } from "../rawg/rawg.service";

export type SteamLink = typeof steamGames.$inferSelect;

const DAY_MS = 24 * 60 * 60 * 1000;
// A game missing from RAWG may be added later
const RETRY_MS = 30 * DAY_MS;
// After a failure, so an outage isn't met with more requests
const PAUSE_MS = 5 * 60 * 1000;
// One failure may be about one game. This many in a row is an outage.
const MAX_FAILURES = 3;
// At most 7,500 of the 20,000 requests RAWG allows a month, for the whole site
const MAX_LOOKUPS_A_DAY = 250;
const MAX_REMEMBERED = 50_000;

/** What RAWG says about a game, as saved. */
export const toRawgFacts = (game: RawgGame) => ({
	rawgId: String(game.id),
	name: game.name,
	coverUrl: game.background_image || null,
	released: game.released ?? null,
	checkedAt: new Date(),
});

/**
 * Wikidata's links from Steam games to RAWG, saved along with each game's name
 * and cover. Games RAWG hasn't been asked about are looked up in the
 * background, once for everyone.
 */
@Injectable()
export class SteamLinksService implements BeforeApplicationShutdown {
	private readonly logger = new Logger(SteamLinksService.name);
	/** Steam games Wikidata has no link for, and when it said so */
	private readonly unlinked = new Map<number, number>();
	private readonly waiting = new Set<string>();
	/** Slugs RAWG failed on, which go last so they can't hold up the rest */
	private readonly failed = new Set<string>();
	private working: Promise<void> | null = null;
	private stopped = false;
	private pausedUntil = 0;
	private lookupsToday = 0;
	private dayStartedAt = 0;

	constructor(
		@Inject(DRIZZLE) private readonly db: NodePgDatabase<typeof schema>,
		private readonly wikidata: WikidataService,
		private readonly rawg: RawgService,
	) {}

	/**
	 * Links by Steam game. A game missing from the map couldn't be looked up
	 * this time, and one with an empty list has none.
	 */
	async find(appIds: number[]): Promise<Map<number, SteamLink[]>> {
		const links = await this.load(appIds);
		const missing = appIds.filter((id) => !links.has(id));
		for (const id of missing.filter((id) => this.isUnlinked(id))) {
			links.set(id, []);
		}

		const unknown = missing.filter((id) => !links.has(id));
		for (const [id, found] of await this.learn(unknown)) links.set(id, found);

		this.lookUpDue([...links.values()].flat());
		return links;
	}

	/** Names and covers by RAWG ID, for the games an import can add. */
	async getSummaries(rawgIds: string[]): Promise<Map<string, GameSummary>> {
		const rows = await this.db
			.select()
			.from(steamGames)
			.where(
				and(inArray(steamGames.rawgId, rawgIds), isNotNull(steamGames.name)),
			);
		const summaries = new Map<string, GameSummary>();
		for (const { rawgId, name, coverUrl } of rows) {
			if (rawgId && name) summaries.set(rawgId, { name, coverUrl });
		}
		return summaries;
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

	private async load(appIds: number[]): Promise<Map<number, SteamLink[]>> {
		if (appIds.length === 0) return new Map();
		const rows = await this.db
			.select()
			.from(steamGames)
			.where(inArray(steamGames.steamAppId, appIds));
		const links = new Map<number, SteamLink[]>();
		for (const row of rows) {
			links.set(row.steamAppId, [...(links.get(row.steamAppId) ?? []), row]);
		}
		return links;
	}

	private isUnlinked(appId: number): boolean {
		const since = this.unlinked.get(appId);
		return since !== undefined && Date.now() - since < DAY_MS;
	}

	/** Asks Wikidata. Without it, the games we already know will do. */
	private async learn(appIds: number[]): Promise<Map<number, SteamLink[]>> {
		if (appIds.length === 0) return new Map();
		try {
			const found = await this.wikidata.findRawgLinks(appIds);
			if (found.length > 0) {
				await this.db.insert(steamGames).values(found).onConflictDoNothing();
			}
			const links = await this.load(appIds);
			for (const id of appIds.filter((id) => !links.has(id))) {
				this.rememberUnlinked(id);
				links.set(id, []);
			}
			return links;
		} catch (error) {
			this.logger.warn(`Failed to ask Wikidata: ${errorStack(error)}`);
			return new Map();
		}
	}

	private rememberUnlinked(appId: number): void {
		if (this.unlinked.size >= MAX_REMEMBERED) this.unlinked.clear();
		this.unlinked.set(appId, Date.now());
	}

	private lookUpDue(links: SteamLink[]): void {
		if (this.stopped || Date.now() < this.pausedUntil) return;
		const due = links.filter(isDue).map(({ rawgSlug }) => rawgSlug);
		const fresh = due.filter((slug) => !this.failed.has(slug));
		for (const slug of [...fresh, ...due]) this.waiting.add(slug);
		if (this.waiting.size === 0) return;
		this.working ??= this.work().finally(() => {
			this.working = null;
		});
	}

	/** One game at a time, so searches aren't held up. */
	private async work(): Promise<void> {
		// Lets the request that asked go first
		await new Promise((resolve) => setImmediate(resolve));
		let failures = 0;
		for (const slug of this.waiting) {
			if (!this.hasLookupsLeft()) {
				this.logger.warn("Asked RAWG about enough Steam games for today");
				break;
			}
			this.lookupsToday++;
			const succeeded = await this.tryLookUp(slug);
			this.waiting.delete(slug);
			failures = succeeded ? 0 : failures + 1;
			if (failures === MAX_FAILURES) {
				this.logger.warn("Too many failed, pausing Steam game lookups");
				this.pausedUntil = Date.now() + PAUSE_MS;
				break;
			}
		}
		// Whoever imports next asks again about any that are left
		this.waiting.clear();
	}

	private hasLookupsLeft(): boolean {
		if (Date.now() - this.dayStartedAt > DAY_MS) {
			this.dayStartedAt = Date.now();
			this.lookupsToday = 0;
		}
		return this.lookupsToday < MAX_LOOKUPS_A_DAY;
	}

	private async tryLookUp(slug: string): Promise<boolean> {
		try {
			await this.lookUp(slug);
			this.failed.delete(slug);
			return true;
		} catch (error) {
			this.failed.add(slug);
			this.logger.warn(`Steam game lookup failed: ${errorStack(error)}`);
			return false;
		}
	}

	private async lookUp(slug: string): Promise<void> {
		const game = await this.findOnRawg(slug);
		await this.db
			.update(steamGames)
			.set(game ? toRawgFacts(game) : { checkedAt: new Date() })
			.where(eq(steamGames.rawgSlug, slug));
	}

	private async findOnRawg(slug: string): Promise<RawgGame | null> {
		try {
			return await this.rawg.getGameBySlug(slug);
		} catch (error) {
			const isMissing =
				error instanceof HttpException &&
				error.getStatus() === HttpStatus.NOT_FOUND;
			if (isMissing) return null;
			throw error;
		}
	}
}

function isDue({ rawgId, checkedAt }: SteamLink): boolean {
	if (rawgId) return false;
	return !checkedAt || Date.now() - checkedAt.getTime() > RETRY_MS;
}
