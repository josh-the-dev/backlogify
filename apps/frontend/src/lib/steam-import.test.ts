import type { SteamGame } from "@backlogify/types";
import { describe, expect, it } from "vitest";
import {
	hasOtherName,
	NO_CHOICES,
	pick,
	searchSteamGames,
	setStatus,
	toImport,
} from "./steam-import";

const game = (
	id: number,
	name: string,
	{ steamName = name, playedRecently = false } = {},
): SteamGame => ({
	steamName,
	playedRecently,
	game: { id, name, coverUrl: null, boxArtUrl: null, releaseDate: null },
});
const hades = game(1, "Hades", { playedRecently: true });
const pokemon = game(2, "Pokémon");
const pubg = game(3, "PlayerUnknown's Battlegrounds", { steamName: "PUBG" });
const games = [hades, pokemon, pubg];
const nothing = new Set<string>();

describe("toImport", () => {
	it("sends nothing until something is picked", () => {
		expect(toImport(games, NO_CHOICES, nothing)).toEqual([]);
	});

	it("suggests Playing for recent games and Backlog for the rest", () => {
		expect(toImport(games, pick(NO_CHOICES, [1, 2], true), nothing)).toEqual([
			{ externalServiceId: "1", status: "playing" },
			{ externalServiceId: "2", status: "backlog" },
		]);
	});

	it("keeps a chosen status when the game is unpicked and picked again", () => {
		let choices = setStatus(pick(NO_CHOICES, [1], true), 1, "abandoned");
		choices = pick(pick(choices, [1], false), [1], true);
		expect(toImport(games, choices, nothing)).toEqual([
			{ externalServiceId: "1", status: "abandoned" },
		]);
	});

	it("leaves out games already in the library", () => {
		const all = pick(NO_CHOICES, [1, 2, 3], true);
		const sent = toImport(games, all, new Set(["1", "3"]));
		expect(sent).toEqual([{ externalServiceId: "2", status: "backlog" }]);
	});
});

describe("names", () => {
	it("searches both names, ignoring accents and punctuation", () => {
		expect(searchSteamGames(games, "pokemon")).toEqual([pokemon]);
		expect(searchSteamGames(games, "pubg")).toEqual([pubg]);
		expect(searchSteamGames(games, "unknowns")).toEqual([pubg]);
		expect(searchSteamGames(games, "")).toEqual(games);
	});

	it("only calls names different if more than symbols differ", () => {
		const trademark = game(4, "Gauntlet", { steamName: "GAUNTLET™" });
		expect(hasOtherName(trademark)).toBe(false);
		expect(hasOtherName(pubg)).toBe(true);
	});
});
