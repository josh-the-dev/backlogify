import type { BacklogMoods, Mood, Platform, UserGame } from "@backlogify/types";
import { getPlatforms } from "./platforms";

export type MoodChoice = Mood | "any";

/** In the order they are offered */
export const MOOD_OPTIONS: { value: Mood; label: string }[] = [
	{ value: "story", label: "A good story" },
	{ value: "relaxing", label: "Something relaxing" },
	{ value: "intense", label: "Fast and intense" },
	{ value: "explore", label: "A world to explore" },
	{ value: "think", label: "Make me think" },
	{ value: "scary", label: "Something scary" },
	{ value: "funny", label: "Make me laugh" },
	{ value: "friends", label: "Play with friends" },
];

/** The most hours a game may take, or null for any length */
export type TimeLimit = number | null;

/** In the order they are offered */
export const TIME_OPTIONS: { value: TimeLimit; label: string }[] = [
	{ value: null, label: "Any length" },
	{ value: 10, label: "Up to 10h" },
	{ value: 25, label: "Up to 25h" },
	{ value: 50, label: "Up to 50h" },
];

type Moods = BacklogMoods["games"];

/** The backlog, without the game that is already up next. */
export function getCandidates(games: UserGame[]): UserGame[] {
	return games.filter((game) => game.status === "backlog" && !game.pinnedAt);
}

/** With a limit, a game whose time nobody knows doesn't fit. */
export function fitsTime(
	game: Pick<UserGame, "hoursToBeat">,
	limit: TimeLimit,
): boolean {
	if (limit === null) return true;
	return game.hoursToBeat !== null && game.hoursToBeat <= limit;
}

/** With a platform, a game nobody said they have on it doesn't fit. */
export function fitsPlatform(game: UserGame, platform: Platform | null) {
	return platform === null || getPlatforms(game).includes(platform);
}

/** What to try when nothing fits. */
export function suggestChange(
	platform: Platform | null,
	limit: TimeLimit,
): string {
	if (platform && limit !== null) {
		return "Try another mood, any length, or playing on anything.";
	}
	if (platform) return "Try another mood, or playing on anything.";
	if (limit !== null) return "Try another mood, or any length.";
	return "Try another mood, or let us surprise you.";
}

/** The tags that put a game in a mood, or none if it doesn't fit. */
export function getReasons(
	game: UserGame,
	choice: MoodChoice,
	moods: Moods = {},
): string[] {
	if (choice === "any") return [];
	return moods[game.externalServiceId]?.[choice] ?? [];
}

export function getMatches(
	candidates: UserGame[],
	choice: MoodChoice,
	moods?: Moods,
): UserGame[] {
	if (choice === "any") return candidates;
	return candidates.filter(
		(game) => getReasons(game, choice, moods).length > 0,
	);
}

/**
 * A random match that hasn't been shown. Once all have been, any but the last
 * one shown, unless there is no other.
 */
export function pickGame<T extends { id: string }>(
	matches: T[],
	shown: string[],
	random: () => number = Math.random,
): T | null {
	const unseen = matches.filter(({ id }) => !shown.includes(id));
	const others = matches.filter(({ id }) => id !== shown.at(-1));
	const pool = [unseen, others, matches].find((games) => games.length > 0);
	return pool?.[Math.floor(random() * pool.length)] ?? null;
}
