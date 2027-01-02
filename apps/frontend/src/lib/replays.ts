import {
	MAX_EARLIER_FINISHES,
	toFinishDate,
	type UpdateUserGame,
	type UserGame,
} from "@backlogify/types";
import { finishDay } from "./finish-date";

// A game keeps its latest finish in finishedAt and the ones before it in
// earlierFinishes. Here they are one list, oldest first. A finish is a day
// (YYYY-MM-DD), or null if nobody knows when it was.

export type Finish = string | null;

/** The most finishes a game can have: the earlier ones and the latest. */
export const MAX_FINISHES = MAX_EARLIER_FINISHES + 1;

/**
 * Whether the backend can save replays. For about a minute after a deploy it
 * may not, and would refuse an update that mentions them.
 */
export const canReplay = (game: Pick<UserGame, "earlierFinishes">): boolean =>
	game.earlierFinishes != null;

/** None, too, from a backend that doesn't know replays. */
export const getEarlierFinishes = (
	game: Partial<Pick<UserGame, "earlierFinishes">>,
): Finish[] => game.earlierFinishes ?? [];

/**
 * Every time a game was finished. Leaves out a date kept aside when a game left
 * played, as it isn't finished until it goes back.
 */
export function getFinishes(
	game: Pick<UserGame, "status" | "finishedAt" | "earlierFinishes">,
): Finish[] {
	const earlier = getEarlierFinishes(game);
	if (game.status !== "played") return earlier;
	return [...earlier, game.finishedAt && finishDay(game.finishedAt)];
}

/**
 * One entry for each finish with a date, so a game finished twice is there
 * twice, with the whole game for changing it.
 */
export function toDatedFinishes(games: UserGame[]) {
	return games.flatMap((game) =>
		getFinishes(game).flatMap((day) =>
			day
				? {
						externalServiceId: game.externalServiceId,
						name: game.name,
						coverUrl: game.coverUrl,
						boxArtUrl: game.boxArtUrl,
						finishedAt: toFinishDate(day),
						game,
					}
				: [],
		),
	);
}

/** The update that saves an edited list of finishes, in whatever order. */
export function toFinishUpdate(
	game: UserGame,
	finishes: Finish[],
): Pick<UpdateUserGame, "finishedAt" | "earlierFinishes"> {
	// Unknown ones first, so the latest is one we can show
	const sorted = [...finishes].sort((a, b) => (a ?? "").localeCompare(b ?? ""));
	if (game.status !== "played") return { earlierFinishes: sorted };

	const finishedAt = sorted.pop() ?? null;
	const hasEarlier = sorted.length > 0 || getEarlierFinishes(game).length > 0;
	return hasEarlier ? { finishedAt, earlierFinishes: sorted } : { finishedAt };
}
