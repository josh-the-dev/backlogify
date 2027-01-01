// Finds box art for games added to libraries before there was any. Reports
// what it found and saves nothing. Run where the backend's environment is set,
// including the IGDB keys, after a build:
//   node dist/covers/match-covers.cli.js
// Add --save to save the matches. Safe to repeat: games already looked up are
// skipped. It reads game IDs only, never who has them.
import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { and, eq, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../database/schema";
import { RawgService } from "../rawg/rawg.service";
import { CoverMatcher, type CoverResult } from "./cover-matcher";
import { saveCovers } from "./covers.service";
import { IgdbService } from "./igdb.service";
import { WikidataService } from "./wikidata.service";

const BATCH = 40;

async function main() {
	Logger.overrideLogger(false);
	const { DATABASE_URL } = process.env;
	const config = new ConfigService(process.env);
	const igdb = new IgdbService(config);
	if (!DATABASE_URL || !igdb.enabled) {
		throw new Error("DATABASE_URL and the IGDB keys are required");
	}
	const save = process.argv.includes("--save");
	const matcher = new CoverMatcher(
		new RawgService(config),
		igdb,
		new WikidataService(),
	);
	const pool = new Pool({ connectionString: DATABASE_URL });
	const db = drizzle(pool, { schema });
	const { gameCovers, userGames } = schema;

	try {
		const games = await db
			.selectDistinct({ id: userGames.externalServiceId })
			.from(userGames)
			.leftJoin(
				gameCovers,
				eq(gameCovers.externalServiceId, userGames.externalServiceId),
			)
			.where(
				and(
					isNull(gameCovers.externalServiceId),
					// The only IDs RAWG has. The database would take others.
					sql`${userGames.externalServiceId} ~ '^[1-9][0-9]{0,8}$'`,
				),
			);

		const results: CoverResult[] = [];
		for (let i = 0; i < games.length; i += BATCH) {
			try {
				const batch = await matcher.match(
					games.slice(i, i + BATCH).map(({ id }) => ({ id, inLibrary: true })),
				);
				// As it goes, so stopping halfway loses little
				if (save) await saveCovers(db, batch);
				results.push(...batch);
			} catch (error) {
				console.error(`Stopped early: ${reason(error)}`);
				process.exitCode = 1;
				break;
			}
			console.log(`${Math.min(i + BATCH, games.length)} of ${games.length}`);
		}
		report(results);
		const skipped = games.length - results.length;
		if (skipped > 0) {
			console.log(`\n${skipped} not looked up. Run this again for those.`);
		}
		console.log(save ? "Saved." : "Nothing saved. Add --save to save these.");
	} finally {
		await pool.end();
	}
}

function report(results: CoverResult[]) {
	const by = (way: string) =>
		results.filter(({ match }) => match?.matchedBy === way).length;
	console.log({
		games: results.length,
		wikidata: by("wikidata"),
		steam: by("steam"),
		nameAndYear: by("name"),
		unmatched: results.filter(({ match }) => !match).length,
	});
	console.log("\nWorth a look, as the name or year differs:");
	for (const { id, name, match } of results) {
		if (match && !match.certain) {
			console.log(
				`  ${id} ${name} -> ${match.name} (${match.matchedBy}) https://images.igdb.com/igdb/image/upload/t_cover_big/${match.imageId}.jpg`,
			);
		}
	}
	console.log("\nKeeping RAWG's picture:");
	for (const { id, name, match } of results) {
		if (!match) console.log(`  ${id} ${name ?? "(no longer on RAWG)"}`);
	}
}

/** Only the message: a failed query's stack lists its values. */
function reason(error: unknown) {
	return error instanceof Error ? error.message.split("\n")[0] : error;
}

main().catch((error: unknown) => {
	console.error(reason(error));
	process.exitCode = 1;
});
