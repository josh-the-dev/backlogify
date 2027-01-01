import type { GameStatus } from "@backlogify/types";
import { readFileSync } from "node:fs";
import { Client } from "pg";

export const USER_ID_FILE = "e2e/.auth/user-id.txt";

export interface TestGame {
	name: string;
	status?: GameStatus;
	/** How long ago it was added */
	days?: number;
	finishedAt?: string;
	pinned?: boolean;
	coverUrl?: string;
	/** Its box art's image ID on IGDB */
	art?: string;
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
		pinned_at: game.pinned ? new Date() : null,
	}));

	const client = new Client({ connectionString });
	await client.connect();
	try {
		await client.query("DELETE FROM user_games WHERE user_id = $1", [userId]);
		// Only these games: others belong to tests running alongside
		await client.query(
			"DELETE FROM game_covers WHERE external_service_id ~ '^5[0-9]{3}$'",
		);
		await client.query(
			`INSERT INTO game_covers (external_service_id, igdb_id, image_id)
			SELECT * FROM json_to_recordset($1) AS art (id text, igdb int, image text)`,
			[
				JSON.stringify(
					games.flatMap(({ art }, i) =>
						art ? { id: String(5000 + i), igdb: i + 1, image: art } : [],
					),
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
			`INSERT INTO user_games (user_id, external_service_id, name, cover_url, status, added_at, finished_at, pinned_at)
			SELECT $1, external_service_id, name, cover_url, status, added_at, finished_at, pinned_at
			FROM json_populate_recordset(NULL::user_games, $2)`,
			[userId, JSON.stringify(rows)],
		);
	} finally {
		await client.end();
	}
}
