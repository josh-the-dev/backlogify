import type { PublicGame, UserGame } from "@backlogify/types";
import { finishDay } from "./finish-date";
import { getEarlierFinishes } from "./replays";

export interface LibraryStats {
	total: number;
	/** Games finished at least once, even if they are being played again */
	played: number;
	/** Whole percent, 0-100 */
	completionRate: number;
	/** Counts a game once for each time it was finished */
	finishedThisYear: number;
	/** Whether that counts a game more than once */
	hasRepeats: boolean;
	oldestBacklog: { name: string; addedAt: Date } | null;
}

/**
 * Aggregates the library for the stats strip on My Games. Dates arrive as
 * ISO strings, and the year is the visitor's (useCurrentYear). A finish date
 * is a calendar day, so its year is read as written instead of being converted
 * to local time. Visitors aren't told about earlier finishes, so their numbers
 * can be lower than the owner's.
 */
export function computeLibraryStats(
	games: (PublicGame & Partial<Pick<UserGame, "earlierFinishes">>)[],
	year: number,
): LibraryStats {
	const total = games.length;
	const played = games.filter(
		(g) => g.status === "played" || getEarlierFinishes(g).length > 0,
	).length;

	const finishes = games.map((g) => {
		const latest =
			g.status === "played" && g.finishedAt ? finishDay(g.finishedAt) : null;
		return [...getEarlierFinishes(g), latest].filter((day) =>
			day?.startsWith(`${year}-`),
		).length;
	});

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
		finishedThisYear: finishes.reduce((sum, count) => sum + count, 0),
		hasRepeats: finishes.some((count) => count > 1),
		oldestBacklog,
	};
}
