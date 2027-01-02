import {
	Inject,
	Injectable,
	InternalServerErrorException,
	Logger,
} from "@nestjs/common";
import { asc, eq } from "drizzle-orm";
import { NodePgDatabase } from "drizzle-orm/node-postgres";
import { errorStack } from "../common/error-stack";
import {
	DRIZZLE,
	LIBRARY_ORDER,
	sharedYears,
	userGames,
	userProfiles,
} from "../database";
import * as schema from "../database/schema";

/** Everything someone has put in, read for their own export. */
@Injectable()
export class LibraryExportService {
	private readonly logger = new Logger(LibraryExportService.name);

	constructor(@Inject(DRIZZLE) private db: NodePgDatabase<typeof schema>) {}

	/**
	 * The whole library at one moment, however big it is. Reading it page by
	 * page could skip a game if another was removed in between.
	 */
	async getAll(userId: string) {
		try {
			return await this.db.transaction(
				async (tx) => {
					const games = await tx
						.select({
							externalServiceId: userGames.externalServiceId,
							name: userGames.name,
							status: userGames.status,
							addedAt: userGames.addedAt,
							finishedAt: userGames.finishedAt,
							previousFinishedAt: userGames.previousFinishedAt,
							earlierFinishes: userGames.earlierFinishes,
							note: userGames.note,
							pinnedAt: userGames.pinnedAt,
							platforms: userGames.platforms,
						})
						.from(userGames)
						.where(eq(userGames.userId, userId))
						.orderBy(...LIBRARY_ORDER);
					const [profile] = await tx
						.select({
							username: userProfiles.username,
							isPublic: userProfiles.isPublic,
						})
						.from(userProfiles)
						.where(eq(userProfiles.userId, userId));
					const years = await tx
						.select({ year: sharedYears.year })
						.from(sharedYears)
						.where(eq(sharedYears.userId, userId))
						.orderBy(asc(sharedYears.year));
					return {
						profile: profile ?? null,
						sharedYears: years.map(({ year }) => year),
						games,
					};
				},
				{ isolationLevel: "repeatable read", accessMode: "read only" },
			);
		} catch (error) {
			this.logger.error("Failed to export a library", errorStack(error));
			throw new InternalServerErrorException("Failed to export the library");
		}
	}
}
