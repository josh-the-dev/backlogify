import type { PublicGame } from "@backlogify/types";
import { finishDay } from "./finish-date";

export interface LibraryStats {
	total: number;
	played: number;
	/** Whole percent, 0-100 */
	completionRate: number;
	finishedThisYear: number;
	oldestBacklog: { name: string; addedAt: Date } | null;
}

/**
 * Aggregates the library for the stats strip on My Games. Dates arrive as
 * ISO strings, and the year is the visitor's (useCurrentYear). A finish date
 * is a calendar day, so its year is read as written instead of being converted
 * to local time.
 */
export function computeLibraryStats(
	games: PublicGame[],
	year: number,
): LibraryStats {
	const total = games.length;
	const played = games.filter((g) => g.status === "played").length;

	const finishedThisYear = games.filter(
		(g) =>
			g.status === "played" &&
			g.finishedAt &&
			finishDay(g.finishedAt).startsWith(`${year}-`),
	).length;

	let oldestBacklog: LibraryStats["oldestBacklog"] = null;
	for (const game of games) {
		if (game.status !== "backlog") continue;
		const addedAt = new Date(game.addedAt);
		if (!oldestBacklog || addedAt < oldestBacklog.addedAt) {
			oldestBacklog = { name: game.name, addedAt };
		}
	}

	return {
		total,
		played,
		completionRate: total === 0 ? 0 : Math.round((played / total) * 100),
		finishedThisYear,
		oldestBacklog,
	};
}
