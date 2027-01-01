import { type ExecutionContext, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq, inArray } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { ClerkAuthGuard } from "../src/auth";
import { CoversService } from "../src/covers/covers.service";
import { IgdbService } from "../src/covers/igdb.service";
import { WikidataService } from "../src/covers/wikidata.service";
import { DRIZZLE, gameCovers, userGames, userProfiles } from "../src/database";
import { RawgService } from "../src/rawg/rawg.service";

const USER = "e2e-box-art";
const HADES = "7001";
const OBSCURE = "7002";
const IDS = [HADES, OBSCURE];
const RAWG_COVER = "https://media.rawg.io/media/games/hades.jpg";
const ART = "https://images.igdb.com/igdb/image/upload/t_cover_big/hades1.jpg";
const DAY_MS = 24 * 60 * 60 * 1000;

const games = [
	{ id: 7001, slug: "hades", name: "Hades", released: "2020-09-17" },
	{ id: 7002, slug: "obscure", name: "Obscure", released: "2001-01-01" },
].map((game) => ({ ...game, background_image: RAWG_COVER }));

const rawg = {
	getPopularGames: vi.fn(async () => ({ results: games })),
	getGameDetails: vi.fn(async (id: string) =>
		games.find((game) => String(game.id) === id),
	),
	getStores: vi.fn(async () => ({ results: [] })),
};
const onIgdb = {
	id: 1,
	slug: "hades",
	name: "Hades",
	first_release_date: Date.UTC(2020, 8, 17) / 1000,
	cover: { image_id: "hades1" },
};
const igdb = {
	enabled: true,
	close: () => {},
	findBySlugs: vi.fn(async (slugs: string[]) =>
		slugs.includes("hades") ? [onIgdb] : [],
	),
	findByIds: vi.fn(async (ids: number[]) => (ids.includes(1) ? [onIgdb] : [])),
	findBySteamApp: vi.fn(async () => []),
	searchByName: vi.fn(async () => []),
};
const wikidata = {
	findIgdbSlugs: vi.fn(async () => new Map([["hades", ["hades"]]])),
};

describe("Box art (e2e)", () => {
	let app: INestApplication;
	let db: NodePgDatabase;

	const clear = async () => {
		await db.delete(userGames).where(eq(userGames.userId, USER));
		await db.delete(userProfiles).where(eq(userProfiles.userId, USER));
		await db
			.delete(gameCovers)
			.where(inArray(gameCovers.externalServiceId, IDS));
	};
	const get = async (path: string) => {
		const { body, status } = await request(app.getHttpServer())
			.get(path)
			.set("x-api-key", "e2e-test-key");
		expect(status).toBe(200);
		return body;
	};
	const add = (externalServiceId: string) =>
		request(app.getHttpServer())
			.post("/user-games")
			.set("x-api-key", "e2e-test-key")
			.send({ externalServiceId, status: "backlog" });
	const idle = () => app.get(CoversService).whenIdle();
	const saved = async (id: string) => {
		const [row] = await db
			.select()
			.from(gameCovers)
			.where(eq(gameCovers.externalServiceId, id));
		return row;
	};

	beforeEach(async () => {
		vi.clearAllMocks();
		igdb.enabled = true;
		const module = await Test.createTestingModule({ imports: [AppModule] })
			.overrideGuard(ClerkAuthGuard)
			.useValue({
				canActivate: (ctx: ExecutionContext) => {
					ctx.switchToHttp().getRequest().userId = USER;
					return true;
				},
			})
			.overrideProvider(RawgService)
			.useValue(rawg)
			.overrideProvider(IgdbService)
			.useValue(igdb)
			.overrideProvider(WikidataService)
			.useValue(wikidata)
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

	it("shows up in lists once looked up, beside RAWG's cover", async () => {
		const [before] = await get("/games/popular");
		expect(before).toMatchObject({ coverUrl: RAWG_COVER, boxArtUrl: null });
		expect(before).not.toHaveProperty("slug");

		await idle();
		const [hades, obscure] = await get("/games/popular");
		expect(hades).toMatchObject({ coverUrl: RAWG_COVER, boxArtUrl: ART });
		expect(obscure).toMatchObject({ coverUrl: RAWG_COVER, boxArtUrl: null });
		expect(await get(`/games/${HADES}`)).toMatchObject({ boxArtUrl: ART });

		// Lists don't spend RAWG requests on it, and nothing is asked twice
		await idle();
		expect(rawg.getStores).not.toHaveBeenCalled();
		expect(wikidata.findIgdbSlugs).toHaveBeenCalledTimes(1);
	});

	it("shows up in the library and the public backlog after adding a game", async () => {
		await add(HADES).expect(201);
		await vi.waitFor(async () =>
			expect((await saved(HADES))?.imageId).toBe("hades1"),
		);
		await db
			.insert(userProfiles)
			.values({ userId: USER, username: "e2e-box-art", isPublic: true });

		expect(await get("/user-games")).toMatchObject([
			{ coverUrl: RAWG_COVER, boxArtUrl: ART },
		]);
		const { games: shared } = await get("/profiles/e2e-box-art/backlog");
		expect(shared).toMatchObject([{ coverUrl: RAWG_COVER, boxArtUrl: ART }]);
	});

	it("adds a game while IGDB hangs, and tries again after it fails", async () => {
		let fail = (_: Error) => {};
		igdb.findBySlugs.mockImplementationOnce(
			() => new Promise((_, reject) => (fail = reject)),
		);

		await add(HADES).expect(201);
		await vi.waitFor(() => expect(igdb.findBySlugs).toHaveBeenCalled());
		expect(await get("/user-games")).toMatchObject([{ boxArtUrl: null }]);
		fail(new Error("timed out"));
		await idle();
		expect(await saved(HADES)).toMatchObject({ imageId: null });

		// The failure also pauses lookups for five minutes
		await get("/user-games");
		await idle();
		expect(igdb.findBySlugs).toHaveBeenCalledTimes(1);
		const now = Date.now();
		const clock = vi.spyOn(Date, "now").mockReturnValue(now + 6 * 60_000);
		await get("/user-games");
		await idle();
		clock.mockRestore();
		expect(await saved(HADES)).toMatchObject({ imageId: "hades1" });
	});

	it("leaves games from before box art to the script", async () => {
		await db
			.insert(userGames)
			.values({ userId: USER, externalServiceId: HADES, name: "Hades" });
		await get("/user-games");
		await idle();
		expect(await saved(HADES)).toBeUndefined();
	});

	it("checks Steam once for a game without a match that joins a library", async () => {
		await get("/games/popular");
		await idle();
		expect(await saved(OBSCURE)).toMatchObject({ steamChecked: false });

		await add(OBSCURE).expect(201);
		await vi.waitFor(async () =>
			expect(await saved(OBSCURE)).toMatchObject({ steamChecked: true }),
		);
		await get("/user-games");
		await idle();
		expect(rawg.getStores).toHaveBeenCalledTimes(1);
	});

	it("replaces an image that changed on IGDB, showing the old one until then", async () => {
		await db.insert(gameCovers).values({
			externalServiceId: HADES,
			igdbId: 1,
			imageId: "old",
			matchedBy: "steam",
			checkedAt: new Date(Date.now() - 15 * DAY_MS),
		});
		const [before] = await get("/games/popular");
		expect(before.boxArtUrl).toContain("/old.jpg");
		await idle();
		expect(await saved(HADES)).toMatchObject({
			imageId: "hades1",
			matchedBy: "steam",
		});
	});

	it("does nothing without the keys, even with matches saved", async () => {
		await db
			.insert(gameCovers)
			.values({ externalServiceId: HADES, igdbId: 1, imageId: "hades1" });
		igdb.enabled = false;
		await add(HADES).expect(201);
		await add(OBSCURE).expect(201);
		for (const path of ["/games/popular", "/user-games"]) {
			for (const game of await get(path)) {
				expect(game).toMatchObject({ coverUrl: RAWG_COVER, boxArtUrl: null });
			}
		}
		await idle();
		expect(await saved(OBSCURE)).toBeUndefined();
		expect(wikidata.findIgdbSlugs).not.toHaveBeenCalled();
	});
});
