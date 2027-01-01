import type { Platform, UserGame } from "@backlogify/types";
import { searchLibrary, toLibraryView } from "./library-view";
import { getPlatforms } from "./platforms";

/** Which games to list: those without any platform, or all of them. */
export type Listed = "missing" | "all";

export const withoutPlatform = (games: UserGame[]) =>
	games.filter((game) => getPlatforms(game).length === 0);

/** By name, which is how people look for a game they know they have. */
export const listGames = (games: UserGame[], listed: Listed, q: string) =>
	searchLibrary(
		listed === "missing" ? withoutPlatform(games) : games,
		toLibraryView({ status: "all", sort: "name", q }),
	).games;

/** IDs of these games that aren't on the platform yet. */
export const idsToAdd = (games: UserGame[], platform: Platform) =>
	games
		.filter((game) => !getPlatforms(game).includes(platform))
		.map(({ id }) => id);

export function pick(
	picked: ReadonlySet<string>,
	ids: string[],
	isPicked: boolean,
): ReadonlySet<string> {
	const next = new Set(picked);
	for (const id of ids) {
		if (isPicked) next.add(id);
		else next.delete(id);
	}
	return next;
}
