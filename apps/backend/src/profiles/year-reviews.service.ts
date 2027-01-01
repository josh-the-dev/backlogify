import {
	BadRequestException,
	HttpException,
	Inject,
	Injectable,
	InternalServerErrorException,
	Logger,
	NotFoundException,
} from "@nestjs/common";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { NodePgDatabase } from "drizzle-orm/node-postgres";
import { assertAccountExists } from "../accounts/deleted-accounts";
import { errorStack } from "../common/error-stack";
import { CoversService } from "../covers/covers.service";
import {
	DRIZZLE,
	LIBRARY_ORDER,
	sharedYears,
	userGames,
	userProfiles,
} from "../database";
import * as schema from "../database/schema";

// Named one by one, so nothing private can slip into a shared page
const yearGameColumns = {
	externalServiceId: userGames.externalServiceId,
	name: userGames.name,
	coverUrl: userGames.coverUrl,
};

/** The games someone finished in a year, for themselves or for anyone. */
@Injectable()
export class YearReviewsService {
	private readonly logger = new Logger(YearReviewsService.name);

	constructor(
		@Inject(DRIZZLE) private db: NodePgDatabase<typeof schema>,
		private readonly covers: CoversService,
	) {}

	async getShared(userId: string): Promise<{ years: number[] }> {
		return this.attempt("list shared years", () => this.listShared(userId));
	}

	/** Safe to repeat. */
	async share(userId: string, year: number): Promise<{ years: number[] }> {
		return this.attempt("share a year", async () => {
			await this.db.transaction(async (tx) => {
				await assertAccountExists(tx, userId);
				const [profile] = await tx
					.select({ userId: userProfiles.userId })
					.from(userProfiles)
					.where(eq(userProfiles.userId, userId));
				if (!profile) {
					throw new BadRequestException("Claim a username first");
				}
				await tx
					.insert(sharedYears)
					.values({ userId, year })
					.onConflictDoNothing();
			});
			return this.listShared(userId);
		});
	}

	/** Safe to repeat. */
	async unshare(userId: string, year: number): Promise<{ years: number[] }> {
		return this.attempt("stop sharing a year", async () => {
			await this.db
				.delete(sharedYears)
				.where(and(eq(sharedYears.userId, userId), eq(sharedYears.year, year)));
			return this.listShared(userId);
		});
	}

	/** Their own, with the username only if visitors can see it too. */
	async getMine(userId: string, year: number) {
		return this.attempt("fetch a year", async () => {
			const [shared] = await this.db
				.select({ username: userProfiles.username })
				.from(sharedYears)
				.innerJoin(userProfiles, eq(userProfiles.userId, sharedYears.userId))
				.where(and(eq(sharedYears.userId, userId), eq(sharedYears.year, year)));
			const games = await this.finishedIn(userId, year);
			return { username: shared?.username ?? null, year, games };
		});
	}

	// An unknown name, a year that isn't shared and one without finishes all
	// answer the same, so visitors can't tell them apart
	async getPublic(username: string, year: number) {
		return this.attempt("fetch a shared year", async () => {
			const [shared] = await this.db
				.select({
					userId: userProfiles.userId,
					username: userProfiles.username,
				})
				.from(userProfiles)
				.innerJoin(sharedYears, eq(sharedYears.userId, userProfiles.userId))
				.where(
					and(
						eq(userProfiles.username, username.toLowerCase()),
						eq(sharedYears.year, year),
					),
				);
			if (!shared) throw new NotFoundException("No year in review found");
			const games = await this.finishedIn(shared.userId, year);
			return { username: shared.username, year, games };
		});
	}

	private async listShared(userId: string) {
		const rows = await this.db
			.select({ year: sharedYears.year })
			.from(sharedYears)
			.where(eq(sharedYears.userId, userId))
			.orderBy(asc(sharedYears.year));
		return { years: rows.map(({ year }) => year) };
	}

	private async finishedIn(userId: string, year: number) {
		const games = await this.db
			.select({ ...yearGameColumns, finishedAt: userGames.finishedAt })
			.from(userGames)
			.where(
				and(
					eq(userGames.userId, userId),
					eq(userGames.status, "played"),
					// Finish dates are calendar days, as midnight UTC
					gte(userGames.finishedAt, new Date(Date.UTC(year, 0, 1))),
					lt(userGames.finishedAt, new Date(Date.UTC(year + 1, 0, 1))),
				),
			)
			.orderBy(asc(userGames.finishedAt), ...LIBRARY_ORDER);
		if (games.length === 0) {
			throw new NotFoundException("No year in review found");
		}
		return this.covers.addToLibrary(games);
	}

	private async attempt<T>(what: string, run: () => Promise<T>): Promise<T> {
		try {
			return await run();
		} catch (error) {
			if (error instanceof HttpException) throw error;
			this.logger.error(`Failed to ${what}`, errorStack(error));
			throw new InternalServerErrorException(`Failed to ${what}`);
		}
	}
}
