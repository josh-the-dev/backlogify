import {
	GAME_STATUSES,
	PLATFORMS,
	type GameStatus,
	type Platform,
	type UserGame,
} from "@backlogify/types";
import { z } from "zod";
import {
	canSetPlatforms,
	getPlatforms,
	inSentence,
	platformsIn,
} from "./platforms";

export type StatusFilterOption = GameStatus | "all";
export type LibrarySort = "added" | "oldest" | "name" | "finished";
export type LibraryLayout = "grid" | "list";
/** "none" is for games whose owner hasn't said */
export type PlatformFilter = Platform | "any" | "none";

/**
 * What the URL says about My Games. A setting left at its default is left out,
 * and a value nobody could have picked counts as left out, so an old or
 * mistyped link still opens the page.
 */
export const librarySearchSchema = z.object({
	status: z
		.enum([...GAME_STATUSES, "all"])
		.optional()
		.catch(undefined),
	sort: z
		.enum(["added", "oldest", "name", "finished"])
		.optional()
		.catch(undefined),
	view: z.enum(["grid", "list"]).optional().catch(undefined),
	platform: z
		.enum([...PLATFORMS, "none"])
		.optional()
		.catch(undefined),
	q: z
		// The router parses ?q=2048 as a number, and ?q=true as a boolean
		.union([z.string(), z.number(), z.boolean()])
		.transform((value) => String(value).trim() || undefined)
		.optional()
		.catch(undefined),
});
export type LibrarySearch = z.output<typeof librarySearchSchema>;

export interface LibraryView {
	status: StatusFilterOption;
	sort: LibrarySort;
	view: LibraryLayout;
	platform: PlatformFilter;
	q: string;
}

const DEFAULT_VIEW: LibraryView = {
	status: "backlog",
	sort: "added",
	view: "grid",
	platform: "any",
	q: "",
};

/** Only lists with finished games in them can be sorted by finish date. */
export function canSortBy(sort: LibrarySort, status: StatusFilterOption) {
	return sort !== "finished" || status === "played" || status === "all";
}

export function toLibraryView(search: LibrarySearch): LibraryView {
	const status = search.status ?? DEFAULT_VIEW.status;
	const sort = search.sort ?? DEFAULT_VIEW.sort;
	return {
		status,
		sort: canSortBy(sort, status) ? sort : DEFAULT_VIEW.sort,
		view: search.view ?? DEFAULT_VIEW.view,
		platform: search.platform ?? DEFAULT_VIEW.platform,
		q: search.q ?? DEFAULT_VIEW.q,
	};
}

/** The reverse of toLibraryView, keeping the URL as short as it can be. */
export function toLibrarySearch(view: LibraryView): LibrarySearch {
	const unlessDefault = <K extends "status" | "sort" | "view" | "q">(key: K) =>
		view[key] === DEFAULT_VIEW[key] ? undefined : view[key];
	return {
		status: unlessDefault("status"),
		sort: canSortBy(view.sort, view.status) ? unlessDefault("sort") : undefined,
		view: unlessDefault("view"),
		platform: view.platform === "any" ? undefined : view.platform,
		q: unlessDefault("q"),
	};
}

/** Ignores case and accents, so "pokemon" finds "Pokémon". */
function searchable(text: string): string {
	return text
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase();
}

const byNewest = (a: UserGame, b: UserGame) =>
	b.addedAt.localeCompare(a.addedAt);

const COMPARE: Record<LibrarySort, (a: UserGame, b: UserGame) => number> = {
	added: byNewest,
	oldest: (a, b) => a.addedAt.localeCompare(b.addedAt),
	name: (a, b) =>
		a.name.localeCompare(b.name, undefined, {
			numeric: true,
			sensitivity: "base",
		}),
	// Games without a finish date go last
	finished: (a, b) =>
		(b.finishedAt ?? "").localeCompare(a.finishedAt ?? "") || byNewest(a, b),
};

/**
 * What the platform menu offers, or nothing to leave it out: there is nothing
 * to choose between until a game has a platform.
 */
export function platformFilters(
	games: UserGame[],
	selected: PlatformFilter,
): PlatformFilter[] {
	if (!canSetPlatforms(games)) return [];
	const used = platformsIn(games);
	// A link can ask for one that no game is on
	const asked = selected === "any" || selected === "none" ? [] : [selected];
	if (used.length === 0 && selected === "any") return [];
	return ["any", ...new Set([...used, ...asked]), "none"];
}

function isOn(game: UserGame, platform: PlatformFilter): boolean {
	if (platform === "any") return true;
	const platforms = getPlatforms(game);
	return platform === "none"
		? platforms.length === 0
		: platforms.includes(platform);
}

/** " on PC", to finish a sentence about the games that are listed. */
export function describePlatform(platform: PlatformFilter): string {
	if (platform === "any") return "";
	if (platform === "none") return " without a platform";
	return ` on ${inSentence([platform])}`;
}

export interface LibraryResults {
	games: UserGame[];
	/** How many games match the search and platform under each status */
	counts: Record<StatusFilterOption, number>;
}

/**
 * The games to list. The search and platform cover every status, so counts show
 * where. A backend that doesn't know platforms yet can't filter by them.
 */
export function searchLibrary(
	games: UserGame[],
	{ status, sort, q, platform }: LibraryView,
): LibraryResults {
	const wanted = searchable(q);
	const wantedOn = canSetPlatforms(games) ? platform : "any";
	const matches = games.filter(
		(game) => isOn(game, wantedOn) && searchable(game.name).includes(wanted),
	);
	const withStatus = (option: StatusFilterOption) =>
		option === "all" ? matches : matches.filter((g) => g.status === option);

	return {
		games: [...withStatus(status)].sort(COMPARE[sort]),
		counts: {
			all: matches.length,
			backlog: withStatus("backlog").length,
			playing: withStatus("playing").length,
			paused: withStatus("paused").length,
			played: withStatus("played").length,
			abandoned: withStatus("abandoned").length,
		},
	};
}

export interface WhatNow {
	upNext: UserGame | null;
	/** Without the Up next game, which would otherwise be listed twice */
	playing: UserGame[];
	/** The game that has waited longest, when nothing is picked */
	suggestion: UserGame | null;
}

export function whatNow(games: UserGame[]): WhatNow {
	const upNext = games.find((game) => game.pinnedAt) ?? null;
	const backlog = games.filter((game) => game.status === "backlog");
	return {
		upNext,
		playing: games
			.filter((game) => game.status === "playing" && game !== upNext)
			.sort(byNewest),
		suggestion: upNext ? null : (backlog.sort(COMPARE.oldest)[0] ?? null),
	};
}
