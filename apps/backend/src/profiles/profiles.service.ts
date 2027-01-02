import {
	BadRequestException,
	ConflictException,
	HttpException,
	Inject,
	Injectable,
	InternalServerErrorException,
	Logger,
	NotFoundException,
} from "@nestjs/common";
import {
	RESERVED_USERNAMES,
	type Pagination,
	type UpdateProfile,
} from "@backlogify/types";
import { DrizzleQueryError, eq, getTableColumns } from "drizzle-orm";
import { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DatabaseError } from "pg";
import { assertAccountExists } from "../accounts/deleted-accounts";
import { CoversService } from "../covers/covers.service";
import { errorStack } from "../common/error-stack";
import { DRIZZLE, LIBRARY_ORDER, userGames, userProfiles } from "../database";
import * as schema from "../database/schema";

type ProfileRow = typeof userProfiles.$inferSelect;
type PublicGameRow = Omit<
	typeof userGames.$inferSelect,
	"userId" | "note" | "previousFinishedAt" | "earlierFinishes" | "platforms"
> & { boxArtUrl: string | null };

// Every user_games column except the private ones, so the Clerk subject id,
// notes, platforms and other finish dates never leave the database on the public
// surface (the response schema strips them too, this keeps them out even if
// that decorator were dropped)
const {
	userId: _userId,
	note: _note,
	previousFinishedAt: _previousFinishedAt,
	earlierFinishes: _earlierFinishes,
	platforms: _platforms,
	...publicGameColumns
} = getTableColumns(userGames);

// Postgres unique-violation error code.
const PG_UNIQUE_VIOLATION = "23505";

@Injectable()
export class ProfilesService {
	private readonly logger = new Logger(ProfilesService.name);

	constructor(
		@Inject(DRIZZLE) private db: NodePgDatabase<typeof schema>,
		private readonly covers: CoversService,
	) {}

	async getMine(userId: string): Promise<ProfileRow | null> {
		try {
			const [profile] = await this.db
				.select()
				.from(userProfiles)
				.where(eq(userProfiles.userId, userId))
				.limit(1);

			return profile ?? null;
		} catch (error) {
			this.logger.error("Failed to fetch profile", errorStack(error));
			throw new InternalServerErrorException("Failed to fetch profile");
		}
	}

	async upsert(userId: string, dto: UpdateProfile): Promise<ProfileRow> {
		const username = dto.username.toLowerCase();

		if (RESERVED_USERNAMES.has(username)) {
			throw new BadRequestException("That username isn't available");
		}

		try {
			const [profile] = await this.db.transaction(async (tx) => {
				await assertAccountExists(tx, userId);
				return tx
					.insert(userProfiles)
					.values({ userId, username, isPublic: dto.isPublic })
					.onConflictDoUpdate({
						target: userProfiles.userId,
						set: { username, isPublic: dto.isPublic, updatedAt: new Date() },
					})
					.returning();
			});

			return profile;
		} catch (error) {
			if (error instanceof HttpException) throw error;
			// Another user already owns this username (unique constraint on the
			// username column, separate from the userId primary key). Drizzle
			// wraps driver errors, so the Postgres code is on the cause.
			if (
				error instanceof DrizzleQueryError &&
				error.cause instanceof DatabaseError &&
				error.cause.code === PG_UNIQUE_VIOLATION
			) {
				throw new ConflictException("That username is taken");
			}
			this.logger.error("Failed to save profile", errorStack(error));
			throw new InternalServerErrorException("Failed to save profile");
		}
	}

	async getPublicBacklog(
		username: string,
		{ limit = 50, offset = 0 }: Partial<Pagination> = {},
	): Promise<{ username: string; games: PublicGameRow[] }> {
		try {
			const [profile] = await this.db
				.select()
				.from(userProfiles)
				.where(eq(userProfiles.username, username.toLowerCase()))
				.limit(1);

			// A missing profile and a private one are indistinguishable to the
			// caller - both 404 - so visitors can't probe who has an account.
			if (!profile || !profile.isPublic) {
				throw new NotFoundException("No public backlog found");
			}

			const games = await this.db
				.select(publicGameColumns)
				.from(userGames)
				.where(eq(userGames.userId, profile.userId))
				.orderBy(...LIBRARY_ORDER)
				.limit(limit)
				.offset(offset);

			return {
				username: profile.username,
				games: await this.covers.addToLibrary(games),
			};
		} catch (error) {
			if (error instanceof NotFoundException) throw error;
			this.logger.error("Failed to fetch public backlog", errorStack(error));
			throw new InternalServerErrorException("Failed to fetch public backlog");
		}
	}
}
