import { WikidataService } from "./wikidata.service";

const fetchMock = vi.fn();
const answer = (bindings: Record<string, string>[]) =>
	fetchMock.mockResolvedValue(
		Response.json({
			results: {
				bindings: bindings.map((row) =>
					Object.fromEntries(
						Object.entries(row).map(([key, value]) => [key, { value }]),
					),
				),
			},
		}),
	);
const wikidata = new WikidataService();

describe("WikidataService.findRawgLinks", () => {
	beforeEach(() => {
		fetchMock.mockReset();
		vi.stubGlobal("fetch", fetchMock);
	});
	afterEach(() => vi.unstubAllGlobals());

	it("reads links, with or without release years", async () => {
		answer([
			{ app: "620", rawg: "portal-2", years: "2011,2014" },
			{ app: "630", rawg: "watch_dogs-2" },
			{ app: "640", rawg: "no-date", years: "" },
		]);
		expect(await wikidata.findRawgLinks([620, 630, 640])).toEqual([
			{ steamAppId: 620, rawgSlug: "portal-2", years: [2011, 2014] },
			{ steamAppId: 630, rawgSlug: "watch_dogs-2", years: [] },
			{ steamAppId: 640, rawgSlug: "no-date", years: [] },
		]);
	});

	// Anyone can edit Wikidata
	it("drops links that can't be real", async () => {
		answer([
			{ app: "620", rawg: "../../users/current" },
			{ app: "99999999999", rawg: "too-big" },
			{ app: "abc", rawg: "no-number" },
			{ app: "630", rawg: "2048" },
		]);
		expect(await wikidata.findRawgLinks([620])).toEqual([]);
	});

	it("asks nothing for no games, and fails when Wikidata does", async () => {
		expect(await wikidata.findRawgLinks([])).toEqual([]);
		expect(fetchMock).not.toHaveBeenCalled();
		fetchMock.mockResolvedValue(new Response("busy", { status: 429 }));
		await expect(wikidata.findRawgLinks([1])).rejects.toThrow("429");
	});
});
