import { NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { RawgService } from "../rawg/rawg.service";
import { CoverMatcher } from "./cover-matcher";
import type { IgdbGame } from "./cover-matching";
import type { IgdbService } from "./igdb.service";
import type { WikidataService } from "./wikidata.service";

const igdbGame = (
	id: number,
	name: string,
	year: number,
	extra: Partial<IgdbGame> = {},
): IgdbGame => ({
	id,
	name,
	slug: `slug-${id}`,
	release_dates: [{ y: year }],
	cover: { image_id: `image${id}` },
	...extra,
});
const main = igdbGame(1, "Portal", 2007);
const edition = igdbGame(2, "Portal: Gold Edition", 2007, {
	version_parent: 1,
});

const rawg = { getGameDetails: vi.fn(), getStores: vi.fn() };
const igdb = {
	findBySlugs: vi.fn(),
	findByIds: vi.fn(),
	findBySteamApp: vi.fn(),
	searchByName: vi.fn(),
};
const wikidata = { findIgdbSlugs: vi.fn() };
const matcher = new CoverMatcher(
	rawg as unknown as RawgService,
	igdb as unknown as IgdbService,
	wikidata as unknown as WikidataService,
);
const facts = { slug: "portal", name: "Portal", released: "2007-10-09" };
const matchOne = async (
	inLibrary = false,
	known: typeof facts | null = facts,
) =>
	(await matcher.match([{ id: "9", inLibrary, facts: known ?? undefined }]))[0];

describe("CoverMatcher", () => {
	beforeEach(() => {
		vi.resetAllMocks();
		wikidata.findIgdbSlugs.mockResolvedValue(new Map());
		igdb.findBySlugs.mockResolvedValue([]);
		igdb.findByIds.mockImplementation(async (ids: number[]) =>
			[main].filter(({ id }) => ids.includes(id)),
		);
		igdb.findBySteamApp.mockResolvedValue([]);
		igdb.searchByName.mockResolvedValue([]);
		rawg.getStores.mockResolvedValue({ results: [] });
	});

	const onWikidata = (...games: IgdbGame[]) => {
		wikidata.findIgdbSlugs.mockResolvedValue(
			new Map([["portal", games.map(({ slug }) => slug)]]),
		);
		igdb.findBySlugs.mockResolvedValue(games);
	};
	const onSteam = (...games: IgdbGame[]) => {
		rawg.getStores.mockResolvedValue({
			results: [
				{ url: "https://www.gog.com/game/portal" },
				{ url: "https://store.steampowered.com/app/400/Portal/" },
			],
		});
		igdb.findBySteamApp.mockResolvedValue(games);
	};

	it("follows Wikidata, and asks nobody else", async () => {
		onWikidata(main);
		expect(await matchOne(true)).toMatchObject({
			match: { igdbId: 1, matchedBy: "wikidata" },
		});
		expect(rawg.getStores).not.toHaveBeenCalled();
		expect(igdb.searchByName).not.toHaveBeenCalled();
	});

	it("swaps an edition for the main game", async () => {
		onWikidata(edition);
		expect(await matchOne()).toMatchObject({ match: { igdbId: 1 } });
		onWikidata(main, edition);
		expect(await matchOne()).toMatchObject({ match: { igdbId: 1 } });
	});

	it("keeps the edition if that is what RAWG lists", async () => {
		onWikidata(main, edition);
		const gold = { ...facts, name: "Portal Gold Edition" };
		expect(await matchOne(false, gold)).toMatchObject({ match: { igdbId: 2 } });
	});

	it("tries Steam next, for library games only", async () => {
		onSteam(main);
		expect(await matchOne(false)).toMatchObject({
			match: null,
			steamChecked: false,
		});
		expect(rawg.getStores).not.toHaveBeenCalled();
		expect(await matchOne(true)).toMatchObject({
			match: { igdbId: 1, matchedBy: "steam" },
			steamChecked: true,
		});
		expect(igdb.findBySteamApp).toHaveBeenCalledWith("400");
	});

	it("asks RAWG nothing when it knows the facts and the Steam app", async () => {
		igdb.findBySteamApp.mockResolvedValue([main]);
		const request = { id: "9", inLibrary: true, facts, steamAppId: "400" };
		expect(await matcher.match([request])).toMatchObject([
			{ match: { igdbId: 1, matchedBy: "steam" }, steamChecked: true },
		]);
		expect(igdb.findBySteamApp).toHaveBeenCalledWith("400");
		expect(rawg.getStores).not.toHaveBeenCalled();
		expect(rawg.getGameDetails).not.toHaveBeenCalled();
	});

	it("tries the exact name and year last", async () => {
		onWikidata(igdbGame(5, "Something else", 1999));
		igdb.searchByName.mockResolvedValue([
			igdbGame(6, "Portal 2", 2011),
			main,
			igdbGame(7, "Portal", 1986),
		]);
		expect(await matchOne()).toMatchObject({
			match: { igdbId: 1, matchedBy: "name" },
		});
	});

	it("asks RAWG about games it only has an ID for", async () => {
		rawg.getGameDetails.mockResolvedValue(facts);
		onWikidata(main);
		expect(await matchOne(true, null)).toMatchObject({
			name: "Portal",
			match: { igdbId: 1 },
		});
	});

	it("has no match for a game that left RAWG", async () => {
		rawg.getGameDetails.mockRejectedValue(new NotFoundException());
		expect(await matchOne(true, null)).toMatchObject({
			name: null,
			match: null,
		});
	});

	it("fails, rather than finding nothing, when it can't look", async () => {
		wikidata.findIgdbSlugs.mockRejectedValue(new Error("down"));
		await expect(matchOne()).rejects.toThrow("down");
	});

	it("leaves out only the games RAWG doesn't answer about", async () => {
		const down = new ServiceUnavailableException();
		rawg.getGameDetails.mockRejectedValueOnce(down).mockResolvedValue(facts);
		rawg.getStores.mockRejectedValueOnce(down);
		const requests = ["1", "2", "3"].map((id) => ({ id, inLibrary: true }));
		const results = await matcher.match(requests);
		expect(results.map(({ id }) => id)).toEqual(["3"]);
	});
});
