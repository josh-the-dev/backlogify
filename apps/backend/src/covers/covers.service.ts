import {
	type BeforeApplicationShutdown,
	Inject,
	Injectable,
	Logger,
} from "@nestjs/common";
import { and, inArray, isNotNull, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { errorStack } from "../common/error-stack";
import { DRIZZLE, gameCovers, steamGames } from "../database";
import * as schema from "../database/schema";
import {
	CoverMatcher,
	type CoverRequest,
	type CoverResult,
} from "./cover-matcher";
import { IgdbService } from "./igdb.service";

type CoverRow = typeof gameCovers.$inferSelect;
type CoverStatus = Pick<CoverRow, "imageId" | "steamChecked" | "checkedAt">;

const DAY_MS = 24 * 60 * 60 * 1000;
// IGDB deletes a replaced image after 30 days
const REFRESH_MS = 14 * DAY_MS;
const RETRY_MS = 30 * DAY_MS;
// After a failure, so an outage isn't met with a request for every page view
const PAUSE_MS = 5 * 60 * 1000;
// Small, since a batch is saved as a whole
const BATCH = 20;
// Enough for many pages of results. Games beyond it are asked about when next
// seen.
const MAX_WAITING = 1000;
/** Marks a game nobody has managed to look up yet */
const NEVER = new Date(0);

/** Whether to look a game up again. */
export function isDue(
	cover: CoverStatus,
	inLibrary: boolean,
	now = Date.now(),
): boolean {
	const age = now - cover.checkedAt.getTime();
	if (cover.imageId) return age > REFRESH_MS;
	return age > RETRY_MS || (inLibrary && !cover.steamChecked);
}

const toUrl = (imageId: string) =>
	`https://images.igdb.com/igdb/image/upload/t_cover_big/${imageId}.jpg`;

type WithBoxArt<T> = T & { boxArtUrl: string | null };

/** Saves what the matcher found. */
export async function saveCovers(
	db: NodePgDatabase<typeof schema>,
	results: CoverResult[],
): Promise<void> {
	if (results.length === 0) return;
	// Always in the same order, or two saves at once can deadlock
	const sorted = [...results].sort((a, b) => (a.id < b.id ? -1 : 1));
	await db
		.insert(gameCovers)
		.values(
			sorted.map(({ id, match, steamChecked }) => ({
				externalServiceId: id,
				igdbId: match?.igdbId ?? null,
				imageId: match?.imageId ?? null,
				matchedBy: match?.matchedBy ?? null,
				steamChecked,
				checkedAt: new Date(),
			})),
		)
		.onConflictDoUpdate({
			target: gameCovers.externalServiceId,
			set: {
				igdbId: sql`excluded.igdb_id`,
				imageId: sql`excluded.image_id`,
				matchedBy: sql`excluded.matched_by`,
				steamChecked: sql`excluded.steam_checked`,
				checkedAt: sql`excluded.checked_at`,
			},
		});
}

/**
 * Box art from IGDB. Pages only ever wait for our own database: games without
 * a saved match are looked up in the background, and show RAWG's picture until
 * they are next loaded. Without the IGDB keys, nothing is looked up or shown.
 */
@Injectable()
export class CoversService implements BeforeApplicationShutdown {
	private readonly logger = new Logger(CoversService.name);
	private readonly waiting = new Map<string, CoverRequest>();
	private working: Promise<void> | null = null;
	private pausedUntil = 0;
	private stopped = false;

	constructor(
		@Inject(DRIZZLE) private readonly db: NodePgDatabase<typeof schema>,
		private readonly igdb: IgdbService,
		private readonly matcher: CoverMatcher,
	) {}

	/** Adds box art to games from RAWG, and looks up the ones it's missing. */
	async addToList<
		T extends { id: number; name: string; releaseDate: string | null },
	>(games: (T & { slug?: string })[]): Promise<WithBoxArt<Omit<T, "slug">>[]> {
		const covers = await this.load(games.map(({ id }) => String(id)));
		return games.map(({ slug, ...game }) => {
			const id = String(game.id);
			const cover = covers?.get(id);
			if (covers && (!cover || isDue(cover, false))) {
				const { name, releaseDate: released } = game;
				this.lookUp({ id, inLibrary: false, facts: { slug, name, released } });
			}
			return { ...game, boxArtUrl: toBoxArtUrl(cover) };
		});
	}

	/**
	 * Adds box art to games in a library. Ones without a row were added before
	 * there was box art, and wait for match-covers.cli.ts.
	 */
	async addToLibrary<T extends { externalServiceId: string }>(
		games: T[],
	): Promise<WithBoxArt<T>[]> {
		const covers = await this.load(
			games.map(({ externalServiceId }) => externalServiceId),
		);
		return games.map((game) => {
			const id = game.externalServiceId;
			const cover = covers?.get(id);
			if (cover && isDue(cover, true)) this.lookUp({ id, inLibrary: true });
			return { ...game, boxArtUrl: toBoxArtUrl(cover) };
		});
	}

	/** Adds the box art we have, and looks nothing up. */
	async addSaved<T extends { id: number }>(
		games: T[],
	): Promise<WithBoxArt<T>[]> {
		const covers = await this.load(games.map(({ id }) => String(id)));
		return games.map((game) => ({
			...game,
			boxArtUrl: toBoxArtUrl(covers?.get(String(game.id))),
		}));
	}

	/** Looks up games someone has just added. Nobody waits for it. */
	requestForNewEntries(ids: string[]): void {
		if (!this.igdb.enabled || ids.length === 0) return;
		// In the same order as saveCovers, or two imports at once can deadlock
		const rows = [...ids]
			.sort()
			.map((id) => ({ externalServiceId: id, checkedAt: NEVER }));
		// Noted first, so it is tried again later if IGDB is down
		this.db
			.insert(gameCovers)
			.values(rows)
			.onConflictDoNothing()
			.then(() =>
				this.addToLibrary(ids.map((id) => ({ externalServiceId: id }))),
			)
			.catch((error: unknown) => {
				this.logger.warn(`Failed to note new games: ${errorStack(error)}`);
			});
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

	/** Saved covers by RAWG ID, or null if there is no box art to show. */
	private async load(ids: string[]): Promise<Map<string, CoverRow> | null> {
		if (!this.igdb.enabled) return null;
		if (ids.length === 0) return new Map();
		try {
			const rows = await this.db
				.select()
				.from(gameCovers)
				.where(inArray(gameCovers.externalServiceId, ids));
			return new Map(rows.map((row) => [row.externalServiceId, row]));
		} catch (error) {
			// RAWG's pictures will do
			this.logger.error("Failed to load box art", errorStack(error));
			return null;
		}
	}

	private lookUp(request: CoverRequest): void {
		if (this.stopped || Date.now() < this.pausedUntil) return;
		const queued = this.waiting.get(request.id);
		if (!queued && this.waiting.size >= MAX_WAITING) return;
		this.waiting.set(request.id, {
			id: request.id,
			facts: request.facts ?? queued?.facts,
			inLibrary: request.inLibrary || (queued?.inLibrary ?? false),
		});
		this.working ??= this.work().finally(() => {
			this.working = null;
		});
	}

	/** Gives up on everything waiting. Pages ask again when next loaded. */
	private pause(reason: string): void {
		this.logger.warn(`Box art lookup failed, pausing: ${reason}`);
		this.pausedUntil = Date.now() + PAUSE_MS;
		this.waiting.clear();
	}

	private async work(): Promise<void> {
		// Lets the page that asked go first, and the rest of its games join
		await new Promise((resolve) => setImmediate(resolve));
		while (this.waiting.size > 0) {
			const batch = [...this.waiting.values()].slice(0, BATCH);
			try {
				await this.handle(batch);
			} catch (error) {
				this.pause(errorStack(error));
				return;
			}
			for (const request of batch) {
				// Unless it was asked for again, as a library game this time
				if (this.waiting.get(request.id) === request) {
					this.waiting.delete(request.id);
				}
			}
		}
	}

	private async handle(batch: CoverRequest[]): Promise<void> {
		const ids = batch.map(({ id }) => id);
		const saved = await this.db
			.select()
			.from(gameCovers)
			.where(inArray(gameCovers.externalServiceId, ids));
		const byId = new Map(saved.map((row) => [row.externalServiceId, row]));
		// The same game can be queued again just as it is being saved
		const due = batch.filter(({ id, inLibrary }) => {
			const cover = byId.get(id);
			return !cover || isDue(cover, inLibrary);
		});

		const matched = due.flatMap(({ id }) => {
			const cover = byId.get(id);
			return cover?.igdbId && cover.imageId ? cover : [];
		});
		const gone = await this.refresh(matched);
		const keep = new Set(matched.map((cover) => cover.externalServiceId));
		for (const id of gone) keep.delete(id);

		const unmatched = due.filter(({ id }) => !keep.has(id));
		const results = await this.matcher.match(await this.addFacts(unmatched));
		await saveCovers(this.db, results);
		if (results.length < unmatched.length) this.pause("RAWG didn't answer");
		const found = results.filter(({ match }) => match).length;
		this.logger.log(
			`Box art: matched ${found} of ${results.length}, refreshed ${keep.size}`,
		);
	}

	/**
	 * Adds what the last Steam import learned about games, as asking RAWG about
	 * hundreds of them would use up its monthly allowance.
	 */
	private async addFacts(requests: CoverRequest[]): Promise<CoverRequest[]> {
		if (requests.length === 0) return [];
		const rows = await this.db
			.select()
			.from(steamGames)
			.where(
				and(
					inArray(
						steamGames.rawgId,
						requests.map(({ id }) => id),
					),
					isNotNull(steamGames.name),
				),
			);
		const byId = new Map(rows.map((row) => [row.rawgId, row]));
		return requests.map((request) => {
			const row = byId.get(request.id);
			if (!row?.name) return request;
			const { rawgSlug: slug, name, released } = row;
			return {
				...request,
				facts: request.facts ?? { slug, name, released },
				steamAppId: String(row.steamAppId),
			};
		});
	}

	/**
	 * Picks up new images for games already matched. Returns the ones IGDB no
	 * longer has, which need matching again.
	 */
	private async refresh(covers: CoverRow[]): Promise<string[]> {
		const games = await this.igdb.findByIds(
			covers.flatMap(({ igdbId }) => igdbId ?? []),
		);
		const images = new Map(games.map(({ id, cover }) => [id, cover?.image_id]));
		const gone: string[] = [];
		for (const { externalServiceId, igdbId } of covers) {
			const imageId = images.get(igdbId ?? 0);
			if (!imageId || !/^\w+$/.test(imageId)) {
				gone.push(externalServiceId);
				continue;
			}
			await this.db
				.update(gameCovers)
				.set({ imageId, checkedAt: new Date() })
				.where(sql`${gameCovers.externalServiceId} = ${externalServiceId}`);
		}
		return gone;
	}
}

function toBoxArtUrl(cover: CoverRow | undefined): string | null {
	return cover?.imageId ? toUrl(cover.imageId) : null;
}
