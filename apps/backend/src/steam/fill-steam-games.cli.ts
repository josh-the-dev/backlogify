// Saves the most popular games on Steam, with their RAWG IDs, names and
// covers, so Steam imports don't have to ask RAWG about each one. Reports what
// it would save from the first few pages, and saves nothing. Run where the
// backend's environment is set, after a build:
//   node dist/steam/fill-steam-games.cli.js
// Add --save to fetch and save everything, for about 205 of the 20,000
// requests RAWG allows a month, or --pages=10 for fewer of each. Safe to
// repeat: it brings games up to date.
import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { WikidataService } from "../covers/wikidata.service";
import * as schema from "../database/schema";
import type { RawgGame } from "../rawg/interfaces/rawg.interface";
import { RawgService } from "../rawg/rawg.service";
import { toRawgFacts } from "./steam-links.service";

const PAGES = 205;
const TRIAL_PAGES = 5;
const AT_ONCE = 4;
const ATTEMPTS = 3;
const BATCH = 1000;

async function main() {
	Logger.overrideLogger(false);
	const { DATABASE_URL } = process.env;
	if (!DATABASE_URL) throw new Error("DATABASE_URL is required");
	const save = process.argv.includes("--save");
	const pages = getPageCount(save);

	const links = await new WikidataService().findAllRawgLinks();
	console.log(`${links.length} links on Wikidata`);
	const games = await getGames(
		new RawgService(new ConfigService(process.env)),
		pages,
	);
	console.log(`${games.size} games from ${pages} pages on RAWG`);

	const rows = links.flatMap((link) => {
		const game = games.get(link.rawgSlug);
		return game ? { ...link, ...toRawgFacts(game) } : [];
	});
	console.log(`${rows.length} Steam games with a RAWG game`);
	// A Steam game's other links are saved too, to be looked up when someone
	// has it. Without them, a wrong link would pass for its only one.
	const saved = new Set(rows.map(({ steamAppId }) => steamAppId));
	const others = links.filter(
		({ steamAppId, rawgSlug }) => saved.has(steamAppId) && !games.has(rawgSlug),
	);
	console.log(`${others.length} other links for the same Steam games`);
	for (const { steamAppId, name } of rows.slice(0, 5)) {
		console.log(`  ${steamAppId} ${name}`);
	}
	if (!save) {
		console.log("Nothing saved. Add --save to fetch and save everything.");
		return;
	}

	const pool = new Pool({ connectionString: DATABASE_URL });
	try {
		const db = drizzle(pool, { schema });
		const { steamGames } = schema;
		// First, so nobody's import sees a game without its other links
		if (others.length > 0) {
			await db.insert(steamGames).values(others).onConflictDoNothing();
		}
		for (let i = 0; i < rows.length; i += BATCH) {
			await db
				.insert(steamGames)
				.values(rows.slice(i, i + BATCH))
				.onConflictDoUpdate({
					target: [steamGames.steamAppId, steamGames.rawgSlug],
					set: {
						years: sql`excluded.years`,
						rawgId: sql`excluded.rawg_id`,
						name: sql`excluded.name`,
						coverUrl: sql`excluded.cover_url`,
						released: sql`excluded.released`,
						checkedAt: sql`excluded.checked_at`,
					},
				});
		}
		console.log(`Saved ${rows.length}.`);
	} finally {
		await pool.end();
	}
}

/** --pages=N, or as many as the job needs. */
function getPageCount(save: boolean): number {
	const option = process.argv.find((arg) => arg.startsWith("--pages="));
	if (!option) return save ? PAGES : TRIAL_PAGES;
	const pages = Number(option.slice("--pages=".length));
	if (!Number.isInteger(pages) || pages < 1) {
		throw new Error("--pages needs a whole number, such as --pages=10");
	}
	return pages;
}

/** Games by slug, a few pages at a time. */
async function getGames(rawg: RawgService, pages: number) {
	const games = new Map<string, RawgGame>();
	for (let first = 1; first <= pages; first += AT_ONCE) {
		const count = Math.min(AT_ONCE, pages - first + 1);
		const batch = await Promise.all(
			Array.from({ length: count }, (_, i) => getPage(rawg, first + i)),
		);
		for (const game of batch.flat()) {
			if (game.slug) games.set(game.slug, game);
		}
	}
	return games;
}

/** One page, or nothing if it keeps failing, which is reported. */
async function getPage(rawg: RawgService, page: number): Promise<RawgGame[]> {
	for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
		try {
			return (await rawg.getSteamGames(page)).results;
		} catch {
			// RAWG often answers the second time
		}
	}
	console.error(`Page ${page} failed. Run this again for it.`);
	process.exitCode = 1;
	return [];
}

main().catch((error: unknown) => {
	// Only the message: a failed query's stack lists its values
	console.error(error instanceof Error ? error.message.split("\n")[0] : error);
	process.exitCode = 1;
});
