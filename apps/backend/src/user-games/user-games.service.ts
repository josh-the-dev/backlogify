import {
	BadRequestException,
	HttpException,
	Inject,
	Injectable,
	InternalServerErrorException,
	Logger,
	NotFoundException,
	ServiceUnavailableException,
} from "@nestjs/common";
import { NodePgDatabase } from "drizzle-orm/node-postgres";
import { eq, and, inArray, isNotNull, ne, sql } from "drizzle-orm";
import {
	applyGameUpdate,
	GameRuleError,
	NEW_GAME,
	PLATFORMS,
	userGameSchema,
	type AddUserGame,
	type BacklogMoods,
	type GameProgress,
	type Pagination,
	type SetPlatform,
	type SetPlatformResult,
	type UpdateUserGame,
} from "@backlogify/types";
import { assertAccountExists, userLockKey } from "../accounts/deleted-accounts";
import { CoversService } from "../covers/covers.service";
import { errorStack } from "../common/error-stack";
import { DRIZZLE, LIBRARY_ORDER, userGames } from "../database";
import * as schema from "../database/schema";
import { GamesService, type GameSummary } from "../games/games.service";
import { GameTimesService } from "../times/game-times.service";
import { GameTraitsService } from "../traits/game-traits.service";

type UserGameRow = typeof userGames.$inferSelect;
/** With what we know from IGDB */
type FullUserGame = UserGameRow & {
	boxArtUrl: string | null;
	hoursToBeat: number | null;
};

// The shared rules work on ISO dates, like the rest of the wire format, and
// Drizzle on Date objects. This converts between them.
const progressSchema = userGameSchema.pick({
	status: true,
	note: true,
	finishedAt: true,
	previousFinishedAt: true,
	earlierFinishes: true,
	pinnedAt: true,
	platforms: true,
} satisfies Record<keyof GameProgress, true>);

@Injectable()
export class UserGamesService {
	private readonly logger = new Logger(UserGamesService.name);

	constructor(
		@Inject(DRIZZLE) private db: NodePgDatabase<typeof schema>,
		private readonly gamesService: GamesService,
		private readonly covers: CoversService,
		private readonly times: GameTimesService,
		private readonly traits: GameTraitsService,
	) {}

	async getAll(
		userId: string,
		{ limit = 50, offset = 0 }: Partial<Pagination> = {},
	): Promise<FullUserGame[]> {
		try {
			const games = await this.db
				.select()
				.from(userGames)
				.where(eq(userGames.userId, userId))
				.orderBy(...LIBRARY_ORDER)
				.limit(limit)
				.offset(offset);
			return await this.withIgdb(games);
		} catch (error) {
			if (error instanceof NotFoundException) throw error;
			this.logger.error("Failed to fetch user games", errorStack(error));
			throw new InternalServerErrorException("Failed to fetch user games");
		}
	}

	/** Which moods each game in someone's backlog fits. */
	async getBacklogMoods(userId: string): Promise<BacklogMoods> {
		try {
			const games = await this.db
				.select({ id: userGames.externalServiceId })
				.from(userGames)
				.where(
					and(eq(userGames.userId, userId), eq(userGames.status, "backlog")),
				)
				.orderBy(...LIBRARY_ORDER);
			return await this.traits.getMoods(games.map(({ id }) => id));
		} catch (error) {
			this.logger.error("Failed to sort games by mood", errorStack(error));
			throw new InternalServerErrorException("Failed to sort games by mood");
		}
	}

	/** Adds box art and times to beat. */
	private async withIgdb(games: UserGameRow[]): Promise<FullUserGame[]> {
		const [withArt, hours] = await Promise.all([
			this.covers.addToLibrary(games),
			this.times.getHours(games.map((game) => game.externalServiceId)),
		]);
		return withArt.map((game) => ({
			...game,
			hoursToBeat: hours.get(game.externalServiceId) ?? null,
		}));
	}

	private async complete(game: UserGameRow): Promise<FullUserGame> {
		const [result] = await this.withIgdb([game]);
		return result;
	}

	private async find(
		userId: string,
		externalServiceId: string,
	): Promise<UserGameRow | undefined> {
		const [game] = await this.db
			.select()
			.from(userGames)
			.where(
				and(
					eq(userGames.userId, userId),
					eq(userGames.externalServiceId, externalServiceId),
				),
			);
		return game;
	}

	/**
	 * The name and cover to save. Never the browser's: they appear on public
	 * pages. Whatever is wrong with RAWG, the caller can only try again later.
	 */
	private async lookUp(externalServiceId: string): Promise<GameSummary> {
		try {
			return await this.gamesService.getGameSummary(externalServiceId);
		} catch (error) {
			if (error instanceof NotFoundException) throw error;
			throw new ServiceUnavailableException("Could not look up the game");
		}
	}

	/** Adding a game the user already has returns that entry, untouched. */
	async add(
		userId: string,
		dto: AddUserGame,
	): Promise<{ game: FullUserGame; created: boolean }> {
		try {
			const owned = await this.find(userId, dto.externalServiceId);
			if (owned) return { game: await this.complete(owned), created: false };

			const { name, coverUrl } = await this.lookUp(dto.externalServiceId);
			const [inserted] = await this.db.transaction(async (tx) => {
				await assertAccountExists(tx, userId);
				return tx
					.insert(userGames)
					.values({
						userId,
						externalServiceId: dto.externalServiceId,
						name,
						coverUrl,
						...progressSchema.encode(
							applyGameUpdate(NEW_GAME, { status: dto.status }, new Date()),
						),
					})
					.onConflictDoNothing({
						target: [userGames.userId, userGames.externalServiceId],
					})
					.returning();
			});
			if (inserted) {
				this.covers.requestForNewEntries([dto.externalServiceId]);
				return { game: await this.complete(inserted), created: true };
			}

			// Added from somewhere else during the lookup
			const existing = await this.find(userId, dto.externalServiceId);
			if (!existing) {
				throw new Error("Game was removed while it was being added");
			}
			return { game: await this.complete(existing), created: false };
		} catch (error) {
			if (error instanceof HttpException) throw error;
			this.logger.error("Failed to add user game", errorStack(error));
			throw new InternalServerErrorException("Failed to add game");
		}
	}

	/**
	 * Adds games whose name and cover we already have, all or none. Returns how
	 * many were new. Ones the user already has are left untouched.
	 */
	async addMany(
		userId: string,
		games: (AddUserGame & GameSummary & Pick<GameProgress, "platforms">)[],
	): Promise<number> {
		if (games.length === 0) return 0;
		const now = new Date();
		try {
			const inserted = await this.db.transaction(async (tx) => {
				await assertAccountExists(tx, userId);
				return tx
					.insert(userGames)
					.values(
						games.map(
							({ externalServiceId, status, name, coverUrl, platforms }) => ({
								userId,
								externalServiceId,
								name,
								coverUrl,
								...progressSchema.encode(
									applyGameUpdate(
										NEW_GAME,
										// Nobody knows when these were finished, and it wasn't today
										status === "played"
											? { status, platforms, finishedAt: null }
											: { status, platforms },
										now,
									),
								),
							}),
						),
					)
					.onConflictDoNothing({
						target: [userGames.userId, userGames.externalServiceId],
					})
					.returning({ id: userGames.externalServiceId });
			});
			this.covers.requestForNewEntries(inserted.map(({ id }) => id));
			return inserted.length;
		} catch (error) {
			if (error instanceof HttpException) throw error;
			this.logger.error("Failed to import games", errorStack(error));
			throw new InternalServerErrorException("Failed to import games");
		}
	}

	async update(
		userId: string,
		gameId: string,
		dto: UpdateUserGame,
	): Promise<FullUserGame> {
		try {
			// Throwing rolls everything back, so a pin that fails leaves the old
			// one in place
			const game = await this.db.transaction(async (tx) => {
				const isGame = and(
					eq(userGames.userId, userId),
					eq(userGames.id, gameId),
				);

				if (dto.pinned) {
					// One pin at a time per user: two at once would each miss the
					// other's, and the database allows only one
					await tx.execute(
						sql`SELECT pg_advisory_xact_lock(${userLockKey(userId)})`,
					);
					await tx
						.update(userGames)
						.set({ pinnedAt: null })
						.where(
							and(
								eq(userGames.userId, userId),
								ne(userGames.id, gameId),
								isNotNull(userGames.pinnedAt),
							),
						);
				}

				// What an update does depends on the game, so nothing else may
				// change it in the meantime
				const [game] = await tx
					.select()
					.from(userGames)
					.where(isGame)
					.for("update");
				if (!game) {
					throw new NotFoundException("Game not found for this user");
				}

				const progress = applyGameUpdate(
					progressSchema.decode(game),
					dto,
					new Date(),
				);
				const [updated] = await tx
					.update(userGames)
					.set(progressSchema.encode(progress))
					.where(isGame)
					.returning();

				return updated;
			});
			return await this.complete(game);
		} catch (error) {
			if (error instanceof NotFoundException) throw error;
			if (error instanceof GameRuleError) {
				throw new BadRequestException(error.message);
			}
			this.logger.error(`Failed to update game ${gameId}`, errorStack(error));
			throw new InternalServerErrorException("Failed to update game");
		}
	}

	/**
	 * Adds a platform to many games, or takes it off, all or none. Their other
	 * platforms stay, and so does the order applyGameUpdate saves them in.
	 */
	async setPlatform(
		userId: string,
		{ platform, owned, gameIds }: SetPlatform,
	): Promise<SetPlatformResult> {
		const has = sql`${platform} = ANY(${userGames.platforms})`;
		const inOrder = sql.join(
			PLATFORMS.map((name) => sql`${name}`),
			sql`, `,
		);
		const added = sql`ARRAY(
			SELECT name FROM unnest(array_append(${userGames.platforms}, ${platform}::text)) AS name
			ORDER BY array_position(ARRAY[${inOrder}]::text[], name)
		)`;
		const removed = sql`array_remove(${userGames.platforms}, ${platform}::text)`;
		try {
			const changed = await this.db.transaction(async (tx) => {
				// Two of these at once could each hold a game the other wants
				await tx.execute(
					sql`SELECT pg_advisory_xact_lock(${userLockKey(userId)})`,
				);
				return tx
					.update(userGames)
					.set({ platforms: owned ? added : removed })
					.where(
						and(
							eq(userGames.userId, userId),
							inArray(userGames.id, gameIds),
							owned ? sql`NOT ${has}` : has,
						),
					)
					.returning({ id: userGames.id });
			});
			return { gameIds: changed.map(({ id }) => id) };
		} catch (error) {
			this.logger.error("Failed to set a platform", errorStack(error));
			throw new InternalServerErrorException("Failed to set the platform");
		}
	}

	async remove(userId: string, gameId: string): Promise<void> {
		try {
			const result = await this.db
				.delete(userGames)
				.where(and(eq(userGames.userId, userId), eq(userGames.id, gameId)))
				.returning({ id: userGames.id });

			if (result.length === 0) {
				throw new NotFoundException("Game not found for this user");
			}
		} catch (error) {
			if (error instanceof NotFoundException) throw error;
			this.logger.error(`Failed to remove game ${gameId}`, errorStack(error));
			throw new InternalServerErrorException("Failed to remove game");
		}
	}
}
