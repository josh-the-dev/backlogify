import { chooseRawgGame, type RawgLink } from "./steam-matching";

const link = (
	name: string,
	released: string | null,
	years: number[],
	rawgId: string | null = name,
	checkedAt: Date | null = new Date(),
): RawgLink => ({ rawgId, name, released, years, checkedAt });

// From a trial with a real library
describe("chooseRawgGame", () => {
	it.each([
		["same name and year", "Portal 2", "Portal 2", "2011-04-18", [2011]],
		["trademarks", "Gauntlet™", "Gauntlet", "2014-09-23", [2014]],
		["another name", "Mafia", "The City of Lost Heaven", "2002-08-28", [2002]],
		["early access", "Hades", "Hades", "2020-09-17", [2018]],
		["no year on Wikidata", "Burnout", "Burnout", "2009-02-05", []],
		["no year on RAWG", "MicroWorks", "MicroWorks", null, [2022]],
	])("accepts %s", (_, steamName, name, released, years) => {
		const game = link(name, released, years);
		expect(chooseRawgGame(steamName, [game])).toBe(game);
	});

	it.each([
		["a later game's name", "Trackmania", "TrackMania", "2010-09-24", [2020]],
		["neither", "Wayfinder", "Wayfinder (iOS)", "2021-12-08", [2024]],
		["another name without a year", "Deadlock", "Deadlock 2", null, [2024]],
	])("refuses %s", (_, steamName, name, released, years) => {
		expect(chooseRawgGame(steamName, [link(name, released, years)])).toBeNull();
	});

	it("needs both to choose between several games", () => {
		const right = link("Dragon's Dogma: Dark Arisen", "2013-04-23", [2013]);
		const other = link("Dragon's Dogma", "2013-05-22", [2013]);
		const name = "Dragon's Dogma: Dark Arisen";
		expect(chooseRawgGame(name, [other, right])).toBe(right);
		expect(chooseRawgGame("Dragons", [other, right])).toBeNull();
	});

	it("refuses two games that both agree on both", () => {
		const twins = ["1", "2"].map((id) =>
			link("Helldivers 2", "2024-02-08", [2024], id),
		);
		expect(chooseRawgGame("HELLDIVERS™ 2", twins)).toBeNull();
	});

	it("ignores a game RAWG doesn't have, but stays strict", () => {
		const gone = link("", null, [2020], null);
		const right = link("Hades", "2020-09-17", [2020]);
		const sameYear = link("Hades Demo", "2020-09-17", [2020]);
		expect(chooseRawgGame("Hades", [gone, right])).toBe(right);
		expect(chooseRawgGame("Hades", [gone, sameYear])).toBeNull();
		expect(chooseRawgGame("Hades", [gone])).toBeNull();
	});

	it("has nothing to choose before RAWG has answered", () => {
		const unknown = link("", null, [2020], null, null);
		const right = link("Hades", "2020-09-17", [2020]);
		expect(chooseRawgGame("Hades", [unknown])).toBeNull();
		expect(chooseRawgGame("Hades", [unknown, right])).toBeNull();
		expect(chooseRawgGame("Hades", [])).toBeNull();
	});
});
