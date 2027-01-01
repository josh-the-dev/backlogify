import {
	type ExecutionContext,
	type INestApplication,
	NotFoundException,
	ServiceUnavailableException,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { asc, eq, inArray } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import request from "supertest";
import { deleteAccount } from "../src/accounts/deleted-accounts";
import { AppModule } from "../src/app.module";
import { ClerkAuthGuard } from "../src/auth";
import { CoversService } from "../src/covers/covers.service";
import { IgdbService } from "../src/covers/igdb.service";
import { WikidataService } from "../src/covers/wikidata.service";
import {
	deletedUsers,
	DRIZZLE,
	gameCovers,
	steamGames,
	userGames,
} from "../src/database";
import * as schema from "../src/database/schema";
import { RawgService } from "../src/rawg/rawg.service";
import { SteamLinksService } from "../src/steam/steam-links.service";
import { SteamService } from "../src/steam/steam.service";

const USER = "e2e-steam";
const STEAM_ID = "76561197960287930";
const APPS = Array.from({ length: 400 }, (_, i) => 900_000 + i);
const [HADES, TRACKMANIA, NEW_GAME, GONE, UNLINKED, TWIN] = APPS;
const COVER = "https://media.rawg.io/media/games/hades.jpg";
const MANY = APPS.slice(50, 350);

/** A saved link, as the script leaves it. IDs on RAWG are the app's + 1000. */
const savedGame = (steamAppId: number, name: string, year = 2020) => ({
	steamAppId,
	rawgSlug: `e2e-steam-${steamAppId}`,
	years: [year],
	rawgId: String(steamAppId + 1000),
	name,
	coverUrl: COVER,
	released: `${year}-09-17`,
	checkedAt: new Date(),
});
const link = (steamAppId: number) => ({
	steamAppId,
	rawgSlug: `e2e-steam-${steamAppId}`,
	years: [2021],
});
const owned = (appid: number, name: string, playtime_2weeks?: number) => ({
	appid,
	name,
	playtime_2weeks,
});

const steam = {
	enabled: true,
	findSteamId: vi.fn(),
	getOwnedGames: vi.fn(),
};
const wikidata = { findRawgLinks: vi.fn(), findIgdbSlugs: vi.fn() };
const rawg = {
	getGameBySlug: vi.fn(),
	getGameDetails: vi.fn(),
	getStores: vi.fn(),
};
const igdb = {
	enabled: true,
	close: () => {},
	findBySlugs: vi.fn(),
	findByIds: vi.fn(),
	findBySteamApp: vi.fn(),
	searchByName: vi.fn(),
};

describe("Steam import (e2e)", () => {
	let app: INestApplication;
	let db: NodePgDatabase<typeof schema>;

	const clear = async () => {
		const ids = APPS.map((id) => String(id + 1000));
		await db.delete(userGames).where(eq(userGames.userId, USER));
		await db.delete(deletedUsers).where(eq(deletedUsers.userId, USER));
		await db.delete(steamGames).where(inArray(steamGames.steamAppId, APPS));
		await db
			.delete(gameCovers)
			.where(inArray(gameCovers.externalServiceId, ids));
	};
	const post = (path: string, body: object) =>
		request(app.getHttpServer())
			.post(path)
			.set("x-api-key", "e2e-test-key")
			.send(body);
	const preview = async () => {
		const response = await post("/steam/library", { profile: STEAM_ID });
		expect(response.status).toBe(200);
		return response.body;
	};
	const add = (...games: [number, string][]) =>
		post("/steam/import", {
			games: games.map(([id, status]) => ({
				externalServiceId: String(id + 1000),
				status,
			})),
		});
	const library = () =>
		db
			.select()
			.from(userGames)
			.where(eq(userGames.userId, USER))
			.orderBy(asc(userGames.externalServiceId));
	const idle = async () => {
		await app.get(SteamLinksService).whenIdle();
		await app.get(CoversService).whenIdle();
	};

	beforeEach(async () => {
		vi.resetAllMocks();
		steam.enabled = true;
		steam.findSteamId.mockResolvedValue(STEAM_ID);
		steam.getOwnedGames.mockResolvedValue([]);
		wikidata.findRawgLinks.mockResolvedValue([]);
		wikidata.findIgdbSlugs.mockResolvedValue(new Map());
		rawg.getGameBySlug.mockRejectedValue(new NotFoundException());
		rawg.getStores.mockResolvedValue({ results: [] });
		for (const find of [
			"findBySlugs",
			"findByIds",
			"findBySteamApp",
			"searchByName",
		] as const) {
			igdb[find].mockResolvedValue([]);
		}
		const module = await Test.createTestingModule({ imports: [AppModule] })
			.overrideGuard(ClerkAuthGuard)
			.useValue({
				canActivate: (ctx: ExecutionContext) => {
					ctx.switchToHttp().getRequest().userId = USER;
					return true;
				},
			})
			.overrideProvider(SteamService)
			.useValue(steam)
			.overrideProvider(WikidataService)
			.useValue(wikidata)
			.overrideProvider(RawgService)
			.useValue(rawg)
			.overrideProvider(IgdbService)
			.useValue(igdb)
			.compile();
		app = module.createNestApplication();
		await app.init();
		db = app.get(DRIZZLE);
		await clear();
	});

	afterEach(async () => {
		await idle();
		await clear();
		await app.close();
	});

	describe("the list", () => {
		it("matches saved games without asking RAWG or Wikidata", async () => {
			await db
				.insert(steamGames)
				.values([
					savedGame(HADES, "Hades"),
					{ ...savedGame(TRACKMANIA, "TrackMania", 2010), years: [2020] },
				]);
			steam.getOwnedGames.mockResolvedValue([
				owned(TRACKMANIA, "Trackmania"),
				owned(HADES, "Hades™", 30),
			]);

			expect(await preview()).toEqual({
				status: "found",
				games: [
					{
						steamName: "Hades™",
						playedRecently: true,
						game: {
							id: HADES + 1000,
							name: "Hades",
							coverUrl: COVER,
							boxArtUrl: null,
							releaseDate: "2020-09-17",
						},
					},
				],
				pending: [],
				unmatched: ["Trackmania"],
			});
			await idle();
			expect(wikidata.findRawgLinks).not.toHaveBeenCalled();
			expect(rawg.getGameBySlug).not.toHaveBeenCalled();
			// Only looking must not fill the box art queue
			expect(wikidata.findIgdbSlugs).not.toHaveBeenCalled();
		});

		it("lists one game for two Steam entries of it", async () => {
			await db
				.insert(steamGames)
				.values([
					savedGame(HADES, "Hades"),
					{ ...savedGame(TWIN, "Hades"), rawgId: String(HADES + 1000) },
				]);
			steam.getOwnedGames.mockResolvedValue([
				owned(HADES, "Hades"),
				owned(TWIN, "Hades - Legacy Edition", 5),
			]);
			const { games } = await preview();
			expect(games).toHaveLength(1);
			expect(games[0]).toMatchObject({
				steamName: "Hades",
				playedRecently: true,
			});
		});

		it("looks new games up in the background, once", async () => {
			steam.getOwnedGames.mockResolvedValue([
				owned(NEW_GAME, "New Game"),
				owned(GONE, "Gone"),
				owned(UNLINKED, "Unlinked"),
			]);
			wikidata.findRawgLinks.mockResolvedValue([link(NEW_GAME), link(GONE)]);
			rawg.getGameBySlug.mockImplementation(async (slug: string) => {
				if (slug !== `e2e-steam-${NEW_GAME}`) throw new NotFoundException();
				return {
					id: NEW_GAME + 1000,
					name: "New Game",
					released: "2021-01-01",
				};
			});

			expect(await preview()).toMatchObject({
				games: [],
				pending: ["Gone", "New Game"],
				unmatched: ["Unlinked"],
			});
			await idle();
			for (let i = 0; i < 2; i++) {
				expect(await preview()).toMatchObject({
					games: [{ steamName: "New Game" }],
					pending: [],
					unmatched: ["Gone", "Unlinked"],
				});
				await idle();
			}
			expect(rawg.getGameBySlug).toHaveBeenCalledTimes(2);
			expect(wikidata.findRawgLinks).toHaveBeenCalledTimes(1);
		});

		it("stops asking RAWG after 3 failures, and after 250 games in a day", async () => {
			steam.getOwnedGames.mockResolvedValue(
				MANY.map((id) => owned(id, `Game ${id}`)),
			);
			wikidata.findRawgLinks.mockResolvedValue(MANY.map(link));
			for (let i = 0; i < 3; i++) {
				rawg.getGameBySlug.mockRejectedValueOnce(
					new ServiceUnavailableException(),
				);
			}
			await preview();
			await idle();
			await preview();
			await idle();
			expect(rawg.getGameBySlug).toHaveBeenCalledTimes(3);

			const now = Date.now();
			const clock = vi.spyOn(Date, "now").mockReturnValue(now + 6 * 60_000);
			expect((await preview()).pending).toHaveLength(300);
			await idle();
			expect(rawg.getGameBySlug).toHaveBeenCalledTimes(250);
			clock.mockRestore();
		});

		it("looks up the rest when RAWG keeps failing on some games", async () => {
			const broken = MANY.slice(0, 4);
			const apps = [...broken, NEW_GAME];
			steam.getOwnedGames.mockResolvedValue(
				apps.map((id) => owned(id, `Game ${id}`)),
			);
			wikidata.findRawgLinks.mockResolvedValue(apps.map(link));
			rawg.getGameBySlug.mockImplementation(async (slug: string) => {
				if (slug !== `e2e-steam-${NEW_GAME}`) {
					throw new ServiceUnavailableException();
				}
				return {
					id: NEW_GAME + 1000,
					name: `Game ${NEW_GAME}`,
					released: "2021-01-01",
				};
			});
			const now = Date.now();
			const clock = vi.spyOn(Date, "now").mockReturnValue(now);
			await preview();
			await idle();
			clock.mockReturnValue(now + 6 * 60_000);
			await preview();
			await idle();
			expect((await preview()).games).toHaveLength(1);
			clock.mockRestore();
		});

		it("still lists known games when Wikidata is down", async () => {
			await db.insert(steamGames).values(savedGame(HADES, "Hades"));
			steam.getOwnedGames.mockResolvedValue([
				owned(HADES, "Hades"),
				owned(NEW_GAME, "New Game"),
			]);
			wikidata.findRawgLinks.mockRejectedValue(new Error("down"));
			expect(await preview()).toMatchObject({
				games: [{ steamName: "Hades" }],
				pending: ["New Game"],
				unmatched: [],
			});
		});

		it("says why there is nothing to list", async () => {
			expect(await preview()).toMatchObject({ status: "found", games: [] });
			steam.getOwnedGames.mockResolvedValue(null);
			expect(await preview()).toMatchObject({ status: "private" });
			steam.findSteamId.mockResolvedValue(null);
			expect(await preview()).toMatchObject({ status: "no-profile" });
			await post("/steam/library", { profile: "not a link" }).expect(400);
			steam.findSteamId.mockRejectedValue(new Error("down"));
			await post("/steam/library", { profile: STEAM_ID }).expect(503);
		});

		it("is limited to 10 a minute", async () => {
			const statuses: number[] = [];
			for (let i = 0; i < 11; i++) {
				const { status } = await post("/steam/library", { profile: STEAM_ID });
				statuses.push(status);
			}
			expect(statuses).toEqual([...Array(10).fill(200), 429]);
		});
	});

	describe("adding", () => {
		beforeEach(async () => {
			await db
				.insert(steamGames)
				.values([
					savedGame(HADES, "Hades"),
					savedGame(NEW_GAME, "New Game"),
					savedGame(GONE, "Third Game"),
				]);
		});

		it("adds games with the chosen status and our names and covers", async () => {
			const { body } = await add(
				[HADES, "playing"],
				[NEW_GAME, "backlog"],
				[GONE, "played"],
				[UNLINKED, "backlog"],
			).expect(200);
			expect(body).toEqual({ added: 3, alreadyOwned: 0, unknown: 1 });
			expect(await library()).toMatchObject([
				{
					name: "Hades",
					coverUrl: COVER,
					status: "playing",
					platforms: ["pc"],
				},
				{
					name: "New Game",
					coverUrl: COVER,
					status: "backlog",
					platforms: ["pc"],
				},
				// Finished some day, but certainly not today
				{
					name: "Third Game",
					status: "played",
					finishedAt: null,
					platforms: ["pc"],
				},
			]);
		});

		it("changes nothing the second time, or about games already there", async () => {
			const kept = {
				userId: USER,
				name: "My Hades",
				addedAt: new Date("2025-01-01"),
			};
			await db.insert(userGames).values([
				{
					...kept,
					externalServiceId: String(HADES + 1000),
					status: "played",
					note: "Loved it",
					platforms: ["switch"],
					finishedAt: new Date("2025-02-03"),
				},
				{
					...kept,
					externalServiceId: String(NEW_GAME + 1000),
					pinnedAt: new Date("2025-03-03"),
				},
			]);
			const before = await library();
			const games: [number, string][] = [
				[HADES, "backlog"],
				[NEW_GAME, "playing"],
				[GONE, "backlog"],
			];

			const first = await add(...games);
			expect(first.body).toEqual({ added: 1, alreadyOwned: 2, unknown: 0 });
			const after = await library();
			expect(after.filter(({ name }) => name === "My Hades")).toEqual(before);

			const again = await add(...games);
			expect(again.body).toEqual({ added: 0, alreadyOwned: 3, unknown: 0 });
			expect(await library()).toEqual(after);
		});

		it("adds each game once when two imports run together", async () => {
			const results = await Promise.all(
				[1, 2, 3].map(() => add([HADES, "backlog"], [NEW_GAME, "backlog"])),
			);
			const added = results.map(({ body }) => body.added as number);
			expect(added.reduce((sum, n) => sum + n)).toBe(2);
			expect(await library()).toHaveLength(2);
		});

		it("adds nothing for a deleted account", async () => {
			await deleteAccount(db, USER);
			await add([HADES, "backlog"]).expect(401);
			expect(await library()).toEqual([]);
		});

		it("adds 300 games at once, and finds box art without asking RAWG", async () => {
			await db
				.insert(steamGames)
				.values(MANY.map((id) => savedGame(id, `Game ${id}`)));
			igdb.findBySteamApp.mockImplementation(async (id: string) => [
				{
					id: Number(id),
					slug: id,
					name: `Game ${id}`,
					first_release_date: Date.UTC(2020, 5, 1) / 1000,
					cover: { image_id: `art${id}` },
				},
			]);

			const games = MANY.map((id): [number, string] => [id, "backlog"]);
			const { body } = await add(...games).expect(200);
			expect(body.added).toBe(300);
			await vi.waitFor(
				async () => {
					const covers = await db
						.select()
						.from(gameCovers)
						.where(eq(gameCovers.matchedBy, "steam"));
					expect(covers).toHaveLength(300);
				},
				{ timeout: 10_000 },
			);
			expect(rawg.getGameDetails).not.toHaveBeenCalled();
			expect(rawg.getStores).not.toHaveBeenCalled();
		}, 20_000);

		it("finds box art for everyone when imports overlap", async () => {
			const covers = app.get(CoversService);
			const ids = MANY.map((id) => String(id + 1000));
			const only = [HADES, NEW_GAME, GONE].map((id) => String(id + 1000));
			// Opposite orders, which can deadlock if they are saved as they come
			for (const id of only) {
				covers.requestForNewEntries([...ids, id]);
				covers.requestForNewEntries([id, ...ids].reverse());
			}
			await vi.waitFor(async () => {
				const rows = await db
					.select()
					.from(gameCovers)
					.where(inArray(gameCovers.externalServiceId, [...ids, ...only]));
				expect(rows).toHaveLength(ids.length + only.length);
			});
		});

		it.each([
			["no games", []],
			["an unknown status", [{ externalServiceId: "1", status: "owned" }]],
			["a bad ID", [{ externalServiceId: "1 OR 1", status: "backlog" }]],
			[
				"over 1,000 games",
				Array(1001).fill({ externalServiceId: "1", status: "backlog" }),
			],
		])("refuses %s", async (_, games) => {
			await post("/steam/import", { games }).expect(400);
		});
	});

	it("is off without a key", async () => {
		const status = () =>
			request(app.getHttpServer())
				.get("/steam")
				.set("x-api-key", "e2e-test-key");
		expect((await status()).body).toEqual({ enabled: true });
		steam.enabled = false;
		expect((await status()).body).toEqual({ enabled: false });
		await post("/steam/library", { profile: STEAM_ID }).expect(404);
		await add([HADES, "backlog"]).expect(404);
		expect(steam.findSteamId).not.toHaveBeenCalled();
	});
});
