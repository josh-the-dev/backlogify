import type { GameCommunity } from "@backlogify/types";
import { Cache, CACHE_MANAGER } from "@nestjs/cache-manager";
import { Inject, Injectable } from "@nestjs/common";
import { count, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DRIZZLE, userGames } from "../database";
import * as schema from "../database/schema";
import {
	type CommunitySnapshot,
	noCommunity,
	summarize,
} from "./community-counts";

const DAY_MS = 24 * 60 * 60 * 1000;

/** How many people have each game, in numbers too coarse to identify anyone. */
@Injectable()
export class CommunityService {
	constructor(
		@Inject(DRIZZLE) private readonly db: NodePgDatabase<typeof schema>,
		@Inject(CACHE_MANAGER) private readonly cache: Cache,
	) {}

	async getCounts(id: string): Promise<GameCommunity> {
		return (await this.snapshot())[id] ?? noCommunity();
	}

	/** RAWG IDs of the games that have counts to show. */
	async getGameIds(): Promise<number[]> {
		return Object.keys(await this.snapshot()).map(Number);
	}

	/**
	 * Every game's counts, taken once a day. Live ones would change the moment
	 * someone adds a game, which can be enough to tell who did.
	 */
	private snapshot(): Promise<CommunitySnapshot> {
		return this.cache.wrap(
			"community",
			async () => summarize(await this.countPeople()),
			DAY_MS,
		);
	}

	private countPeople() {
		// A unique index allows one entry per person and game, so counting
		// entries counts people
		return (
			this.db
				.select({
					id: userGames.externalServiceId,
					status: userGames.status,
					people: count(),
				})
				.from(userGames)
				// Only numbers have a game page. The API accepts nothing else, but the
				// database would.
				.where(sql`${userGames.externalServiceId} ~ '^[1-9][0-9]{0,8}$'`)
				.groupBy(userGames.externalServiceId, userGames.status)
		);
	}
}
