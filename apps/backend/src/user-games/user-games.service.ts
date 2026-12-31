import {
	BadRequestException,
	Inject,
	Injectable,
	InternalServerErrorException,
	Logger,
	NotFoundException,
} from "@nestjs/common";
import { NodePgDatabase } from "drizzle-orm/node-postgres";
import { eq, and, isNotNull, ne, sql } from "drizzle-orm";
import {
	applyGameUpdate,
	GameRuleError,
	NEW_GAME,
	userGameSchema,
	type AddUserGame,
	type GameProgress,
	type Pagination,
	type UpdateUserGame,
} from "@backlogify/types";
import { DRIZZLE, LIBRARY_ORDER, userGames } from "../database";
import * as schema from "../database/schema";

type UserGameRow = typeof userGames.$inferSelect;

// The shared rules work on ISO dates, like the rest of the wire format, and
// Drizzle on Date objects. This converts between them.
const progressSchema = userGameSchema.pick({
	status: true,
	note: true,
	finishedAt: true,
	previousFinishedAt: true,
	pinnedAt: true,
} satisfies Record<keyof GameProgress, true>);

@Injectable()
export class UserGamesService {
	private readonly logger = new Logger(UserGamesService.name);

	constructor(@Inject(DRIZZLE) private db: NodePgDatabase<typeof schema>) {}

	async getAll(
		userId: string,
		{ limit = 50, offset = 0 }: Partial<Pagination> = {},
	): Promise<UserGameRow[]> {
		try {
			return await this.db
				.select()
				.from(userGames)
				.where(eq(userGames.userId, userId))
				.orderBy(...LIBRARY_ORDER)
				.limit(limit)
				.offset(offset);
		} catch (error) {
			if (error instanceof NotFoundException) throw error;
			this.logger.error(
				"Failed to fetch user games",
				error instanceof Error ? error.stack : String(error),
			);
			throw new InternalServerErrorException("Failed to fetch user games");
		}
	}

	/** Adding a game the user already has returns that entry, untouched. */
	async add(
		userId: string,
		dto: AddUserGame,
	): Promise<{ game: UserGameRow; created: boolean }> {
		try {
			const [inserted] = await this.db
				.insert(userGames)
				.values({
					userId,
					externalServiceId: dto.externalServiceId,
					name: dto.name,
					coverUrl: dto.coverUrl || null,
					...progressSchema.encode(
						applyGameUpdate(NEW_GAME, { status: dto.status }, new Date()),
					),
				})
				.onConflictDoNothing({
					target: [userGames.userId, userGames.externalServiceId],
				})
				.returning();
			if (inserted) return { game: inserted, created: true };

			const [existing] = await this.db
				.select()
				.from(userGames)
				.where(
					and(
						eq(userGames.userId, userId),
						eq(userGames.externalServiceId, dto.externalServiceId),
					),
				);
			if (!existing) {
				throw new Error("Game was removed while it was being added");
			}
			return { game: existing, created: false };
		} catch (error) {
			this.logger.error(
				"Failed to add user game",
				error instanceof Error ? error.stack : String(error),
			);
			throw new InternalServerErrorException("Failed to add game");
		}
	}

	async update(
		userId: string,
		gameId: string,
		dto: UpdateUserGame,
	): Promise<UserGameRow> {
		try {
			// Throwing rolls everything back, so a pin that fails leaves the old
			// one in place
			return await this.db.transaction(async (tx) => {
				const isGame = and(
					eq(userGames.userId, userId),
					eq(userGames.id, gameId),
				);

				if (dto.pinned) {
					// One pin at a time per user: two at once would each miss the
					// other's, and the database allows only one
					await tx.execute(
						sql`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`,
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
		} catch (error) {
			if (error instanceof NotFoundException) throw error;
			if (error instanceof GameRuleError) {
				throw new BadRequestException(error.message);
			}
			this.logger.error(
				`Failed to update game ${gameId}`,
				error instanceof Error ? error.stack : String(error),
			);
			throw new InternalServerErrorException("Failed to update game");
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
			this.logger.error(
				`Failed to remove game ${gameId}`,
				error instanceof Error ? error.stack : String(error),
			);
			throw new InternalServerErrorException("Failed to remove game");
		}
	}
}
