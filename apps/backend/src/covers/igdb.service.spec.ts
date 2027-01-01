import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { IgdbService } from "./igdb.service";

const SECRET = "very-secret";
const TOKEN = "token-value";
const config = new ConfigService({
	IGDB_CLIENT_ID: "client",
	IGDB_CLIENT_SECRET: SECRET,
});

describe("IgdbService", () => {
	const fetchMock = vi.fn();
	const logged: unknown[] = [];
	let statuses: number[];

	const calls = (host: string) =>
		fetchMock.mock.calls.filter(([url]) => String(url).includes(host));

	beforeEach(() => {
		fetchMock.mockReset();
		logged.length = 0;
		statuses = [];
		vi.stubGlobal("fetch", fetchMock);
		vi.spyOn(Logger.prototype, "log").mockImplementation((...args) => {
			logged.push(...args);
		});
		fetchMock.mockImplementation(async (url: string) =>
			url.includes("id.twitch.tv")
				? Response.json({ access_token: TOKEN, expires_in: 60 * 86_400 })
				: Response.json([{ id: 1 }], { status: statuses.shift() ?? 200 }),
		);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("is off unless it has both keys", () => {
		expect(new IgdbService(config).enabled).toBe(true);
		for (const env of [
			{},
			{ IGDB_CLIENT_ID: "client", IGDB_CLIENT_SECRET: "" },
			{ IGDB_CLIENT_SECRET: SECRET },
		]) {
			expect(new IgdbService(new ConfigService(env)).enabled).toBe(
				"IGDB_CLIENT_ID" in env && Boolean(env.IGDB_CLIENT_SECRET),
			);
		}
	});

	it("reuses its token until a day before it expires", async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		const igdb = new IgdbService(config);
		await igdb.findByIds([1]);
		await igdb.findByIds([1]);
		expect(calls("id.twitch.tv")).toHaveLength(1);
		vi.setSystemTime(Date.now() + 59.5 * 86_400_000);
		await igdb.findByIds([1]);
		expect(calls("id.twitch.tv")).toHaveLength(2);
	});

	it("gets a new token once when the old one is refused", async () => {
		const igdb = new IgdbService(config);
		statuses = [401];
		await expect(igdb.findByIds([1])).resolves.toEqual([{ id: 1 }]);
		expect(calls("id.twitch.tv")).toHaveLength(2);
		statuses = [401, 401];
		await expect(igdb.findByIds([1])).rejects.toThrow("401");
	});

	it("asks for 500 times to beat in one request", async () => {
		const ids = Array.from({ length: 500 }, (_, i) => i + 1);
		await new IgdbService(config).findTimes(ids);
		const [[url, { body }], ...others] = calls("api.igdb.com");
		expect(others).toEqual([]);
		expect(url).toBe("https://api.igdb.com/v4/game_time_to_beats");
		expect(body).toContain(`game_id = (${ids.join(",")}); limit 500;`);
	});

	it("sends one request at a time, at most 4 a second", async () => {
		const igdb = new IgdbService(config);
		const at: number[] = [];
		let open = 0;
		fetchMock.mockImplementation(async (url: string) => {
			if (url.includes("id.twitch.tv")) {
				return Response.json({ access_token: TOKEN, expires_in: 9e6 });
			}
			expect(++open).toBe(1);
			at.push(performance.now());
			await new Promise((resolve) => setTimeout(resolve, 5));
			open--;
			return Response.json([]);
		});
		await Promise.all([1, 2, 3, 4, 5].map((id) => igdb.findByIds([id])));
		expect(at[4] - at[0]).toBeGreaterThanOrEqual(1000);
	});

	it("carries on after a failure, which never names a key or token", async () => {
		const igdb = new IgdbService(config);
		statuses = [429];
		const error = await igdb.findByIds([1]).catch((e: Error) => e);
		expect(String(error)).toContain("429");
		fetchMock.mockImplementationOnce(async () => Response.json([{ id: 2 }]));
		await expect(igdb.findByIds([2])).resolves.toEqual([{ id: 2 }]);

		fetchMock.mockImplementation(async () =>
			Response.json({ message: SECRET }, { status: 403 }),
		);
		const refused = await new IgdbService(config)
			.findByIds([1])
			.catch((e: Error) => e);
		for (const text of [error, refused, ...logged].map(String)) {
			expect(text).not.toContain(SECRET);
			expect(text).not.toContain(TOKEN);
		}
	});

	it("keeps quotes in names out of the query", async () => {
		await new IgdbService(config).searchByName('A "B" \\ C (2020)');
		const [, { body }] = calls("api.igdb.com")[0];
		expect(body).toMatch(/^search "A +B +C"; /);
	});

	it("asks nothing for an empty list, or once closed", async () => {
		const igdb = new IgdbService(config);
		await expect(igdb.findBySlugs([])).resolves.toEqual([]);
		igdb.close();
		await expect(igdb.findByIds([1])).rejects.toThrow("Shutting down");
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
