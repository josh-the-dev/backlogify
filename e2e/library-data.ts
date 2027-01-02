import type { GameStatus, Platform } from "@backlogify/types";
import { readFileSync } from "node:fs";
import { Client } from "pg";

export const USER_ID_FILE = "e2e/.auth/user-id.txt";

export interface TestGame {
	name: string;
	status?: GameStatus;
	/** How long ago it was added */
	days?: number;
	finishedAt?: string;
	earlierFinishes?: (string | null)[];
	pinned?: boolean;
	note?: string;
	platforms?: Platform[];
	coverUrl?: string;
	/** Its box art's image ID on IGDB */
	art?: string;
	/** Its time to beat on IGDB */
	hours?: number;
	/** Its tags on RAWG. Without any, nobody has looked it up. */
	tags?: string[];
}

/** Replaces the signed-in user's library, in the throwaway test database. */
export async function fillLibrary(games: TestGame[]) {
	const connectionString = process.env.E2E_DATABASE_URL;
	if (!connectionString) throw new Error("Run these with `npm run test:e2e`");
	const { hostname, pathname } = new URL(connectionString);
	if (hostname !== "localhost" || pathname !== "/backlogify_test") {
		throw new Error("Browser tests only write to a local test database");
	}

	const userId = readFileSync(USER_ID_FILE, "utf8");
	const rows = games.map((game, i) => ({
		external_service_id: String(5000 + i),
		name: game.name,
		cover_url: game.coverUrl ?? null,
		status: game.status ?? "backlog",
		added_at: new Date(Date.now() - (game.days ?? i) * 86_400_000),
		finished_at: game.finishedAt ?? null,
		earlier_finishes: game.earlierFinishes ?? [],
		pinned_at: game.pinned ? new Date() : null,
		note: game.note ?? null,
		platforms: game.platforms ?? [],
	}));

	const client = new Client({ connectionString });
	await client.connect();
	try {
		for (const table of ["user_games", "user_profiles", "shared_years"]) {
			await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [userId]);
		}
		// Only these games: others belong to tests running alongside
		await client.query(
			"DELETE FROM game_covers WHERE external_service_id ~ '^5[0-9]{3}$'",
		);
		await client.query(
			`INSERT INTO game_covers (external_service_id, igdb_id, image_id, steam_checked)
			SELECT id, igdb, image, true FROM json_to_recordset($1) AS art (id text, igdb int, image text)`,
			[
				JSON.stringify(
					games.flatMap(({ art, hours }, i) =>
						art || hours !== undefined
							? { id: String(5000 + i), igdb: 5000 + i, image: art ?? null }
							: [],
					),
				),
			],
		);
		// Every game on IGDB gets a row, or the backend would look it up, and
		// could still be at it when the next test fills this in
		await client.query(
			"DELETE FROM game_times WHERE igdb_id BETWEEN 5000 AND 5999",
		);
		await client.query(
			`INSERT INTO game_times (igdb_id, normally, count)
			SELECT igdb_id, hours * 3600, 10 FROM game_covers
			LEFT JOIN json_to_recordset($1) AS times (id text, hours int) ON id = external_service_id
			WHERE igdb_id BETWEEN 5000 AND 5999`,
			[
				JSON.stringify(
					games.map(({ hours }, i) => ({ id: String(5000 + i), hours })),
				),
			],
		);
		await client.query(
			"DELETE FROM game_traits WHERE external_service_id ~ '^5[0-9]{3}$'",
		);
		await client.query(
			`INSERT INTO game_traits (external_service_id, genres, tags)
			SELECT id, '{}', tags FROM json_to_recordset($1) AS traits (id text, tags text[])`,
			[
				JSON.stringify(
					games.flatMap(({ tags }, i) =>
						tags ? { id: String(5000 + i), tags } : [],
					),
				),
			],
		);
		await client.query(
			`INSERT INTO user_games (user_id, external_service_id, name, cover_url, status, added_at, finished_at, earlier_finishes, pinned_at, note, platforms)
			SELECT $1, external_service_id, name, cover_url, status, added_at, finished_at, earlier_finishes, pinned_at, note, platforms
			FROM json_populate_recordset(NULL::user_games, $2)`,
			[userId, JSON.stringify(rows)],
		);
	} finally {
		await client.end();
	}
}
