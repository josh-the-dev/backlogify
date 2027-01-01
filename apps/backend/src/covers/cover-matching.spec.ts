import {
	chooseGame,
	comparableName,
	type IgdbGame,
	type RawgFacts,
	toMatch,
} from "./cover-matching";

const game = (name: string, year: number | null): RawgFacts => ({
	id: "1",
	name,
	released: year ? `${year}-05-01` : null,
});
const candidate = (
	id: number,
	name: string,
	year?: number,
	cover: string | null = `image${id}`,
): IgdbGame => ({
	id,
	name,
	slug: `slug-${id}`,
	release_dates: year ? [{ y: year }] : [],
	cover: cover ? { image_id: cover } : undefined,
});

describe("comparableName", () => {
	it.each([
		["Slay the Spire 2", "Slay the Spire II"],
		["God of War (2018)", "God of War"],
		["Ghost of Yotei", "Ghost of Yōtei"],
		["Mount & Blade", "Mount and Blade"],
		["Death Stranding Director's Cut", "Death Stranding: Director’s Cut"],
		["PAYDAY 2", "Payday 2"],
	])("treats %s and %s alike", (a, b) => {
		expect(comparableName(a)).toBe(comparableName(b));
	});

	it.each([
		["Portal", "Portal 2"],
		["Hades", "Hades II"],
		["龍が如く", "女神異聞録"],
	])("tells %s and %s apart", (a, b) => {
		expect(comparableName(a)).not.toBe(comparableName(b));
	});
});

describe("chooseGame", () => {
	it("prefers the candidate with the same name and year", () => {
		const doom = game("DOOM (2016)", 2016);
		const candidates = [candidate(1, "Doom", 2017), candidate(2, "Doom", 2016)];
		expect(chooseGame(doom, candidates, "wikidata")?.id).toBe(2);
		expect(chooseGame(doom, candidates, "name")?.id).toBe(2);
	});

	it("needs only one of them when something links the two", () => {
		const renamed = [candidate(1, "Crimson Desert Enhanced", 2026)];
		expect(
			chooseGame(game("Crimson Desert", 2026), renamed, "wikidata")?.id,
		).toBe(1);
		expect(
			chooseGame(game("Crimson Desert", 2026), renamed, "name"),
		).toBeNull();
		const undated = [candidate(1, "Valheim")];
		expect(chooseGame(game("Valheim", 2026), undated, "wikidata")?.id).toBe(1);
		expect(chooseGame(game("Valheim", 2026), undated, "name")).toBeNull();
	});

	it("needs the year from a Steam link, which can lead to a later game", () => {
		const later = [candidate(1, "Warhawk", 2024)];
		expect(chooseGame(game("Warhawk", 2007), later, "steam")).toBeNull();
		expect(chooseGame(game("Warhawk", null), later, "steam")).toBeNull();
		const renamed = [candidate(1, "Epic Mickey: Rebrushed", 2024)];
		expect(
			chooseGame(game("Disney Epic Mickey: Rebrushed", 2024), renamed, "steam")
				?.id,
		).toBe(1);
	});

	it("gives up when it could be either, or neither", () => {
		const doom = game("Doom", 2016);
		const twins = [candidate(1, "Doom", 2016), candidate(2, "DOOM", 2016)];
		expect(chooseGame(doom, twins, "wikidata")).toBeNull();
		const halves = [candidate(1, "Doom", 1993), candidate(2, "Quake", 2016)];
		expect(chooseGame(doom, halves, "wikidata")).toBeNull();
		expect(
			chooseGame(doom, [candidate(1, "Quake", 1996)], "wikidata"),
		).toBeNull();
	});

	it("never matches nameless or undated games on that alone", () => {
		expect(
			chooseGame(game("!!!", null), [candidate(1, "???")], "wikidata"),
		).toBeNull();
	});

	it("ignores games without a cover, or with an odd image ID", () => {
		const hades = game("Hades", 2020);
		for (const cover of [null, "", "../evil", "a.jpg?x"]) {
			const candidates = [candidate(1, "Hades", 2020, cover)];
			expect(chooseGame(hades, candidates, "wikidata")).toBeNull();
		}
	});

	it("says whether the match is certain", () => {
		const hades = game("Hades", 2020);
		expect(toMatch(hades, candidate(1, "Hades", 2020), "steam")).toMatchObject({
			certain: true,
		});
		expect(toMatch(hades, candidate(1, "Hades"), "steam")).toMatchObject({
			certain: false,
		});
	});
});
