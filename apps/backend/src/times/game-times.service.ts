import {
	type BeforeApplicationShutdown,
	Inject,
	Injectable,
	Logger,
} from "@nestjs/common";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { errorStack } from "../common/error-stack";
import { IgdbService, MAX_RESULTS } from "../covers/igdb.service";
import { DRIZZLE, gameCovers, gameTimes } from "../database";
import * as schema from "../database/schema";
import { getHoursToBeat } from "./hours-to-beat";

const DAY_MS = 24 * 60 * 60 * 1000;
// Twitch's terms ask for its data to be kept up to date
const REFRESH_MS = 30 * DAY_MS;
// After a failure, so an outage isn't met with a request for every page view
const PAUSE_MS = 5 * 60 * 1000;
// Many libraries. Games beyond it are asked about when next seen.
const MAX_WAITING = 10_000;

/**
 * How long games take to finish, from IGDB. Like box art, which finds the game
 * on IGDB, pages only wait for our own database: times nobody has asked for
 * are looked up in the background and show when next loaded. Without the IGDB
 * keys, nothing is looked up or shown.
 */
@Injectable()
export class GameTimesService implements BeforeApplicationShutdown {
	private readonly logger = new Logger(GameTimesService.name);
	/** IDs on IGDB */
	private readonly waiting = new Set<number>();
	private working: Promise<void> | null = null;
	private pausedUntil = 0;
	private stopped = false;

	constructor(
		@Inject(DRIZZLE) private readonly db: NodePgDatabase<typeof schema>,
		private readonly igdb: IgdbService,
	) {}

	/** Hours by RAWG ID, for the games we can say it about. */
	async getHours(ids: string[]): Promise<Map<string, number>> {
		const hours = new Map<string, number>();
		if (!this.igdb.enabled || ids.length === 0) return hours;
		try {
			const rows = await this.db
				.select({
					id: gameCovers.externalServiceId,
					igdbId: gameCovers.igdbId,
					times: gameTimes,
				})
				.from(gameCovers)
				.leftJoin(gameTimes, eq(gameTimes.igdbId, gameCovers.igdbId))
				.where(
					and(
						inArray(gameCovers.externalServiceId, ids),
						isNotNull(gameCovers.igdbId),
					),
				);
			for (const { id, times } of rows) {
				const known = times && getHoursToBeat(times);
				if (known !== null) hours.set(id, known);
			}
			this.lookUp(
				rows.flatMap(({ igdbId, times }) => {
					const age = Date.now() - (times?.checkedAt.getTime() ?? 0);
					return igdbId && age > REFRESH_MS ? igdbId : [];
				}),
			);
		} catch (error) {
			// Games are still worth showing without them
			this.logger.error("Failed to load times to beat", errorStack(error));
		}
		return hours;
	}

	/** Once there is nothing left to look up. */
	async whenIdle(): Promise<void> {
		while (this.working) await this.working;
	}

	// Before the database connection closes
	async beforeApplicationShutdown(): Promise<void> {
		this.stopped = true;
		this.waiting.clear();
		this.igdb.close();
		await this.working;
	}

	private lookUp(igdbIds: number[]): void {
		if (this.stopped || Date.now() < this.pausedUntil) return;
		for (const id of igdbIds) {
			if (this.waiting.size >= MAX_WAITING) break;
			this.waiting.add(id);
		}
		if (this.waiting.size === 0) return;
		this.working ??= this.work().finally(() => {
			this.working = null;
		});
	}

	private async work(): Promise<void> {
		// Lets the page that asked go first
		await new Promise((resolve) => setImmediate(resolve));
		while (this.waiting.size > 0) {
			const batch = [...this.waiting].slice(0, MAX_RESULTS);
			try {
				await this.refresh(batch);
			} catch (error) {
				// Pages ask again when next loaded
				this.logger.warn(
					`Time to beat lookup failed, pausing: ${errorStack(error)}`,
				);
				this.pausedUntil = Date.now() + PAUSE_MS;
				this.waiting.clear();
				return;
			}
			for (const id of batch) this.waiting.delete(id);
		}
	}

	private async refresh(ids: number[]): Promise<void> {
		const found = new Map(
			(await this.igdb.findTimes(ids)).map((times) => [times.game_id, times]),
		);
		// Games without times are saved too, so they aren't asked about each time.
		// Always in the same order, or two saves at once can deadlock.
		const rows = [...ids]
			.sort((a, b) => a - b)
			.map((igdbId) => {
				const times = found.get(igdbId);
				return {
					igdbId,
					hastily: times?.hastily ?? null,
					normally: times?.normally ?? null,
					completely: times?.completely ?? null,
					count: times?.count ?? null,
					checkedAt: new Date(),
				};
			});
		await this.db
			.insert(gameTimes)
			.values(rows)
			.onConflictDoUpdate({
				target: gameTimes.igdbId,
				set: {
					hastily: sql`excluded.hastily`,
					normally: sql`excluded.normally`,
					completely: sql`excluded.completely`,
					count: sql`excluded.count`,
					checkedAt: sql`excluded.checked_at`,
				},
			});
		this.logger.log(`Times to beat: found ${found.size} of ${ids.length}`);
	}
}
