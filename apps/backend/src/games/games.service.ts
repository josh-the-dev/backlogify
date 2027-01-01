import type {
	GameDetails,
	GameExtras,
	GameSearchResult,
} from "@backlogify/types";
import { Cache, CACHE_MANAGER } from "@nestjs/cache-manager";
import {
	HttpException,
	HttpStatus,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common";
import type {
	RawgGame,
	RawgGameDetails,
} from "../rawg/interfaces/rawg.interface";
import { CoversService } from "../covers/covers.service";
import { errorStack } from "../common/error-stack";
import { GameTimesService } from "../times/game-times.service";
import { RawgService } from "../rawg/rawg.service";

/**
 * RAWG store IDs are stable public constants; the per-game stores endpoint
 * returns deep-link URLs keyed by store_id but not the store names.
 */
const RAWG_STORE_NAMES: Record<number, string> = {
	1: "Steam",
	2: "Xbox Store",
	3: "PlayStation Store",
	4: "App Store",
	5: "GOG",
	6: "Nintendo Store",
	7: "Xbox 360 Store",
	8: "Google Play",
	9: "itch.io",
	11: "Epic Games",
};

/** What a library entry saves about its game. */
export type GameSummary = Pick<GameSearchResult, "name" | "coverUrl">;

/** As cached: what IGDB knows is added when answering, as it arrives later. */
type FromRawg<T> = Omit<T, "boxArtUrl" | "hoursToBeat"> & { slug?: string };

const MAX_SCREENSHOTS = 8;

const HOUR_MS = 60 * 60 * 1000;
// RAWG's free plan allows 20,000 requests a month. Popular games and search
// results move slowly, and a released game's page hardly ever changes.
const LIST_TTL_MS = 24 * HOUR_MS;
const GAME_TTL_MS = 7 * 24 * HOUR_MS;
// Shorter, since a game missing today may be added tomorrow
const NOT_FOUND_TTL_MS = HOUR_MS;

@Injectable()
export class GamesService {
	private readonly logger = new Logger(GamesService.name);

	constructor(
		private readonly rawgService: RawgService,
		@Inject(CACHE_MANAGER) private readonly cache: Cache,
		private readonly covers: CoversService,
		private readonly times: GameTimesService,
	) {}

	/**
	 * Returns the cached value for the key, or loads and caches it. Resolves to
	 * null when RAWG has no such thing, which is cached too, so crawlers asking
	 * for missing games don't spend our quota. Other failures are never cached.
	 */
	private cached<T>(
		key: string,
		ttl: number,
		load: () => Promise<T>,
	): Promise<T | null> {
		return this.cache.wrap<T | null>(
			key,
			async () => {
				try {
					return await load();
				} catch (error) {
					if (
						error instanceof HttpException &&
						error.getStatus() === HttpStatus.NOT_FOUND
					) {
						return null;
					}
					throw error;
				}
			},
			(value) => (value === null ? NOT_FOUND_TTL_MS : ttl),
		);
	}

	async search(query: string, page = 1): Promise<GameSearchResult[]> {
		try {
			this.logger.log(`Searching games (page ${page})`);

			const games = await this.cached(
				`search:${page}:${query.toLowerCase()}`,
				LIST_TTL_MS,
				async () =>
					this.cacheSummaries(
						this.toSearchResults(
							(await this.rawgService.searchGames(query, page)).results,
						),
					),
			);

			// RAWG answers 404 past the last page
			return await this.covers.addToList(games ?? []);
		} catch (error) {
			this.logger.error("Failed to search games", errorStack(error));
			throw error;
		}
	}

	async getPopularGames(page = 1): Promise<GameSearchResult[]> {
		try {
			this.logger.log(`Fetching popular games (page ${page})`);

			const games = await this.cached(
				`popular:${page}`,
				LIST_TTL_MS,
				async () =>
					this.cacheSummaries(
						this.toSearchResults(
							(await this.rawgService.getPopularGames(page)).results,
						),
					),
			);

			return await this.covers.addToList(games ?? []);
		} catch (error) {
			this.logger.error("Failed to fetch popular games", errorStack(error));
			throw error;
		}
	}

	private toSearchResults(games: RawgGame[]): FromRawg<GameSearchResult>[] {
		return games.map((game) => ({
			id: game.id,
			slug: game.slug,
			name: game.name,
			coverUrl: game.background_image || null,
			releaseDate: game.released ?? null,
			metacritic: game.metacritic ?? null,
		}));
	}

	/**
	 * People mostly add games they have just seen in a list, so keeping what the
	 * list said saves asking RAWG again, and works while RAWG is down.
	 */
	private async cacheSummaries(
		games: FromRawg<GameSearchResult>[],
	): Promise<FromRawg<GameSearchResult>[]> {
		await Promise.all(
			games.map(({ id, name, coverUrl }) =>
				this.cache.set(`summary:${id}`, { name, coverUrl }, LIST_TTL_MS),
			),
		);
		return games;
	}

	/** Throws a NotFoundException if there is no such game. */
	async getGameSummary(id: string): Promise<GameSummary> {
		const listed = await this.cache.get<GameSummary>(`summary:${id}`);
		if (listed) return listed;

		const game = await this.loadDetails(id);
		// Answering with another game, or none, means this one is gone
		if (String(game.id) !== id || !game.name) {
			throw new NotFoundException("Game not found");
		}
		return { name: game.name, coverUrl: game.coverUrl };
	}

	async getGameDetails(id: string): Promise<GameDetails> {
		const details = await this.loadDetails(id);
		const [[game], hours] = await Promise.all([
			this.covers.addToList([details]),
			this.times.getHours([String(details.id)]),
		]);
		return { ...game, hoursToBeat: hours.get(String(details.id)) ?? null };
	}

	private async loadDetails(id: string): Promise<FromRawg<GameDetails>> {
		try {
			this.logger.log(`Fetching game details for ID: "${id}"`);

			const game = await this.cached(`details:${id}`, GAME_TTL_MS, async () =>
				this.toGameDetails(await this.rawgService.getGameDetails(id)),
			);
			if (!game) throw new NotFoundException("Game not found");

			return game;
		} catch (error) {
			this.logger.error("Failed to fetch game details", errorStack(error));
			throw error;
		}
	}

	private toGameDetails(game: RawgGameDetails): FromRawg<GameDetails> {
		return {
			id: game.id,
			slug: game.slug,
			name: game.name,
			// RAWG sometimes omits these, and the response schema requires
			// a string / explicit null
			description: game.description ?? "",
			releaseDate: game.released ?? null,
			coverUrl: game.background_image || null,
			genres: game.genres?.map((g: { name: string }) => g.name) ?? [],
			platforms:
				game.platforms?.map(
					(p: { platform?: { name: string }; name?: string }) =>
						p.platform?.name ?? p.name ?? "Unknown",
				) ?? [],
		};
	}

	/**
	 * Supplementary detail-page content (screenshots, store links, similar
	 * games). Each RAWG sub-resource is fetched independently and degrades to
	 * an empty list on failure, so a flaky upstream never blanks the page.
	 */
	async getGameExtras(id: string): Promise<GameExtras> {
		this.logger.log(`Fetching game extras for ID: "${id}"`);

		const [screenshots, stores, similar] = await Promise.all([
			this.safe("screenshots", id, async () =>
				(await this.rawgService.getScreenshots(id)).results
					.filter((shot) => shot.image && !shot.is_deleted)
					.slice(0, MAX_SCREENSHOTS)
					.map((shot) => shot.image),
			),
			this.safe("stores", id, async () =>
				(await this.rawgService.getStores(id)).results
					.filter((link) => link.url)
					.map((link) => ({
						storeId: link.store_id,
						name: RAWG_STORE_NAMES[link.store_id] ?? "Store",
						url: link.url,
					})),
			),
			this.safe("similar", id, async () =>
				this.toSearchResults(
					(await this.rawgService.getSuggestedGames(id)).results,
				),
			),
		]);

		return {
			screenshots,
			stores,
			similar: await this.covers.addToList(similar),
		};
	}

	/**
	 * Loads one list through the cache, falling back to an empty one so a bad
	 * sub-resource does not take down the whole extras payload.
	 */
	private async safe<T>(
		context: string,
		id: string,
		load: () => Promise<T[]>,
	): Promise<T[]> {
		try {
			return (await this.cached(`${context}:${id}`, GAME_TTL_MS, load)) ?? [];
		} catch (error) {
			this.logger.warn(
				`Failed to fetch ${context} for ID "${id}": ${
					error instanceof Error ? error.message : String(error)
				}`,
			);
			return [];
		}
	}
}
