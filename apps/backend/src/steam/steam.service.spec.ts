import { ConfigService } from "@nestjs/config";
import { SteamService } from "./steam.service";

const KEY = "STEAMKEYTHATMUSTNOTLEAK";
const ID = "76561197960287930";
const steam = new SteamService(new ConfigService({ STEAM_API_KEY: KEY }));
const fetchMock = vi.fn();
const answer = (body: object, status = 200) =>
	fetchMock.mockResolvedValue(Response.json(body, { status }));

describe("SteamService", () => {
	beforeEach(() => {
		fetchMock.mockReset();
		vi.stubGlobal("fetch", fetchMock);
	});
	afterEach(() => vi.unstubAllGlobals());

	it("is off without a key", () => {
		const off = new SteamService(new ConfigService({ STEAM_API_KEY: "" }));
		expect(off.enabled).toBe(false);
		expect(steam.enabled).toBe(true);
	});

	it("looks up custom names, and takes IDs as they are", async () => {
		expect(await steam.findSteamId({ steamId: ID })).toBe(ID);
		expect(fetchMock).not.toHaveBeenCalled();
		answer({ response: { success: 1, steamid: ID } });
		expect(await steam.findSteamId({ vanity: "gaben" })).toBe(ID);
		answer({ response: { success: 42, message: "No match" } });
		expect(await steam.findSteamId({ vanity: "nobody" })).toBeNull();
	});

	it("tells no games apart from games it may not see", async () => {
		answer({ response: { game_count: 0 } });
		expect(await steam.getOwnedGames(ID)).toEqual([]);
		answer({ response: {} });
		expect(await steam.getOwnedGames(ID)).toBeNull();
	});

	it.each([
		["refuses", () => answer({}, 403)],
		[
			"is down",
			() => fetchMock.mockRejectedValue(new TypeError("fetch failed")),
		],
		["sends a web page", () => fetchMock.mockResolvedValue(new Response("<"))],
	])(
		"keeps the key and the ID out of the error when Steam %s",
		async (_, set) => {
			set();
			const error = await steam.getOwnedGames(ID).catch((e: Error) => e);
			expect(error).toBeInstanceOf(Error);
			const text = `${(error as Error).stack} ${String((error as Error).cause)}`;
			expect(text).toContain("GetOwnedGames");
			expect(text).not.toContain(KEY);
			expect(text).not.toContain(ID);
		},
	);
});
