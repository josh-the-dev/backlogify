import type { UserGame } from "@backlogify/types";
import { describe, expect, it } from "vitest";
import {
	librarySearchSchema,
	searchLibrary,
	toLibrarySearch,
	toLibraryView,
	whatNow,
} from "./library-view";

function game(name: string, overrides: Partial<UserGame> = {}): UserGame {
	return {
		id: name,
		userId: "user-1",
		externalServiceId: "1",
		name,
		coverUrl: null,
		boxArtUrl: null,
		hoursToBeat: null,
		status: "backlog",
		addedAt: "2026-01-01T00:00:00.000Z",
		finishedAt: null,
		previousFinishedAt: null,
		note: null,
		pinnedAt: null,
		...overrides,
	};
}

const DEFAULTS = toLibraryView({});
const names = (games: UserGame[]) => games.map(({ name }) => name);

describe("the URL", () => {
	it("opens on the backlog, newest first, as a grid", () => {
		expect(DEFAULTS).toEqual({
			status: "backlog",
			sort: "added",
			view: "grid",
			q: "",
		});
	});

	it("leaves out defaults", () => {
		expect(JSON.stringify(toLibrarySearch(DEFAULTS))).toBe("{}");
	});

	it("round-trips every setting", () => {
		const view = {
			status: "played",
			sort: "finished",
			view: "list",
			q: "portal 2",
		} as const;
		expect(toLibraryView(toLibrarySearch(view))).toEqual(view);
	});

	it("ignores values nobody could have picked", () => {
		const search = librarySearchSchema.parse({
			status: "wishlist",
			sort: ["name"],
			view: 3,
			q: { a: 1 },
			utm_source: "x",
		});
		expect(toLibraryView(search)).toEqual(DEFAULTS);
	});

	it.each([
		[2048, "2048"],
		[true, "true"],
		["  portal ", "portal"],
		["   ", ""],
	])("reads the search %j as %j", (q, wanted) => {
		expect(toLibraryView(librarySearchSchema.parse({ q })).q).toBe(wanted);
	});

	it("drops the finish date sort where nothing is finished", () => {
		expect(toLibraryView({ status: "backlog", sort: "finished" }).sort).toBe(
			"added",
		);
		expect(
			toLibrarySearch({ ...DEFAULTS, status: "playing", sort: "finished" })
				.sort,
		).toBeUndefined();
	});
});

describe("searchLibrary", () => {
	it("counts matches in every status, and lists only the chosen one", () => {
		const { games, counts } = searchLibrary(
			[
				game("Portal"),
				game("Portal 2", { status: "played" }),
				game("Doom", { status: "played" }),
			],
			{ ...DEFAULTS, q: "PORTAL" },
		);
		expect(names(games)).toEqual(["Portal"]);
		expect(counts).toEqual({
			all: 2,
			backlog: 1,
			playing: 0,
			played: 1,
			abandoned: 0,
		});
	});

	it("ignores accents, and treats symbols as plain text", () => {
		const library = [game("Pokémon Red"), game("What? (Remastered)")];
		const find = (q: string) =>
			names(searchLibrary(library, { ...DEFAULTS, q }).games);
		expect(find("pokemon")).toEqual(["Pokémon Red"]);
		expect(find("? (")).toEqual(["What? (Remastered)"]);
	});

	it("sorts", () => {
		const library = [
			game("Final Fantasy X", {
				status: "played",
				addedAt: "2026-02-01T00:00:00.000Z",
				finishedAt: "2026-03-01T00:00:00.000Z",
			}),
			game("doom 10", { addedAt: "2026-03-01T00:00:00.000Z" }),
			game("Doom 2", {
				status: "played",
				addedAt: "2026-01-01T00:00:00.000Z",
				finishedAt: "2026-04-01T00:00:00.000Z",
			}),
		];
		const before = [...library];
		const sorted = (sort: "added" | "oldest" | "name" | "finished") =>
			names(searchLibrary(library, { ...DEFAULTS, status: "all", sort }).games);

		expect(sorted("added")).toEqual(["doom 10", "Final Fantasy X", "Doom 2"]);
		expect(sorted("oldest")).toEqual(["Doom 2", "Final Fantasy X", "doom 10"]);
		expect(sorted("name")).toEqual(["Doom 2", "doom 10", "Final Fantasy X"]);
		expect(sorted("finished")).toEqual([
			"Doom 2",
			"Final Fantasy X",
			"doom 10",
		]);
		// It is the cached library, so sorting must not reorder it
		expect(library).toEqual(before);
	});
});

describe("whatNow", () => {
	const old = game("Old", { addedAt: "2024-01-01T00:00:00.000Z" });
	const recent = game("Recent");
	const playing = game("Playing", { status: "playing" });

	it("suggests the longest wait when nothing is picked", () => {
		expect(whatNow([recent, old, playing])).toEqual({
			upNext: null,
			playing: [playing],
			suggestion: old,
		});
	});

	it("lists a picked game once, even while it's being played", () => {
		const picked = { ...playing, pinnedAt: "2026-02-01T00:00:00.000Z" };
		expect(whatNow([old, picked])).toEqual({
			upNext: picked,
			playing: [],
			suggestion: null,
		});
	});

	it("has nothing to say about an empty library", () => {
		expect(whatNow([])).toEqual({
			upNext: null,
			playing: [],
			suggestion: null,
		});
	});
});
