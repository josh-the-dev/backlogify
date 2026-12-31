import {
	GAME_STATUSES,
	type GameStatus,
	type UserGame,
} from "@backlogify/types";
import { z } from "zod";

export type StatusFilterOption = GameStatus | "all";
export type LibrarySort = "added" | "oldest" | "name" | "finished";
export type LibraryLayout = "grid" | "list";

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
	q: string;
}

const DEFAULT_VIEW: LibraryView = {
	status: "backlog",
	sort: "added",
	view: "grid",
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
		q: search.q ?? DEFAULT_VIEW.q,
	};
}

/** The reverse of toLibraryView, keeping the URL as short as it can be. */
export function toLibrarySearch(view: LibraryView): LibrarySearch {
	const unlessDefault = <K extends keyof LibraryView>(key: K) =>
		view[key] === DEFAULT_VIEW[key] ? undefined : view[key];
	return {
		status: unlessDefault("status"),
		sort: canSortBy(view.sort, view.status) ? unlessDefault("sort") : undefined,
		view: unlessDefault("view"),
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

export interface LibraryResults {
	games: UserGame[];
	/** How many games match the search under each status */
	counts: Record<StatusFilterOption, number>;
}

/** The games to list. The search covers every status, so counts show where. */
export function searchLibrary(
	games: UserGame[],
	{ status, sort, q }: LibraryView,
): LibraryResults {
	const wanted = searchable(q);
	const matches = games.filter(({ name }) => searchable(name).includes(wanted));
	const withStatus = (option: StatusFilterOption) =>
		option === "all" ? matches : matches.filter((g) => g.status === option);

	return {
		games: [...withStatus(status)].sort(COMPARE[sort]),
		counts: {
			all: matches.length,
			backlog: withStatus("backlog").length,
			playing: withStatus("playing").length,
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
