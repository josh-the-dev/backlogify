import {
	type ExecutionContext,
	HttpException,
	type INestApplication,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { ClerkAuthGuard } from "../src/auth";
import { DRIZZLE, userGames } from "../src/database";
import { RawgService } from "../src/rawg/rawg.service";

const TEST_API_KEY = "e2e-test-key";
const USER = "e2e-add-game";
const COVER = "https://media.rawg.io/media/games/hades.jpg";

const mockClerkGuard = {
	canActivate: (ctx: ExecutionContext) => {
		ctx.switchToHttp().getRequest().userId = USER;
		return true;
	},
};

const HADES = 1;
const MISSING = 404;
const OUTAGE = 503;
const BAD_KEY = 401;
const MERGED = 7;

const rawg = {
	searchGames: vi.fn(async () => ({
		results: [{ id: OUTAGE, name: "Listed", background_image: COVER }],
	})),
	getGameDetails: vi.fn(async (id: string) => {
		if (![HADES, MERGED].includes(Number(id))) {
			throw new HttpException("RAWG says no", Number(id));
		}
		return { id: HADES, name: "Hades", background_image: COVER };
	}),
};

describe("Adding a game (e2e)", () => {
	let app: INestApplication;
	let db: NodePgDatabase;

	const clear = () => db.delete(userGames).where(eq(userGames.userId, USER));
	const saved = () =>
		db.select().from(userGames).where(eq(userGames.userId, USER));
	const add = (externalServiceId: string, extra: object = {}) =>
		request(app.getHttpServer())
			.post("/user-games")
			.set("x-api-key", TEST_API_KEY)
			.send({ externalServiceId, status: "backlog", ...extra });

	// A new app each time, for an empty cache
	beforeEach(async () => {
		vi.clearAllMocks();
		const module = await Test.createTestingModule({ imports: [AppModule] })
			.overrideGuard(ClerkAuthGuard)
			.useValue(mockClerkGuard)
			.overrideProvider(RawgService)
			.useValue(rawg)
			.compile();
		app = module.createNestApplication();
		await app.init();
		db = app.get(DRIZZLE);
		await clear();
	});

	afterEach(async () => {
		await clear();
		await app.close();
	});

	// Browsers still on the previous version send these
	it("saves RAWG's name and cover, not the browser's", async () => {
		const response = await add("1", {
			name: "Rude words",
			coverUrl: "https://evil.example/tracker.gif",
		});

		expect(response.status).toBe(201);
		expect(await saved()).toMatchObject([{ name: "Hades", coverUrl: COVER }]);
	});

	it("needs only the ID and a status", async () => {
		const response = await add("1");

		expect(response.status).toBe(201);
		expect(response.body).toMatchObject({ name: "Hades", coverUrl: COVER });
	});

	// RAWG would also answer to a slug, which would be a second entry for a game
	it.each(["rawg-12345", "hades", "0", "01", "-1", "1.5", "1/stores", " 1"])(
		"refuses %j as an ID without asking RAWG",
		async (id) => {
			const response = await add(id, { name: "Anything" });

			expect(response.status).toBe(400);
			expect(await saved()).toEqual([]);
			expect(rawg.getGameDetails).not.toHaveBeenCalled();
		},
	);

	it.each([
		["isn't a real game", MISSING],
		["RAWG answers with another game", MERGED],
	])("refuses an ID that %s", async (_, id) => {
		const response = await add(String(id), { name: "Anything" });

		expect(response.status).toBe(404);
		expect(await saved()).toEqual([]);
	});

	it.each([
		["is down", OUTAGE],
		["rejects our key", BAD_KEY],
	])("saves nothing and says so when RAWG %s", async (_, id) => {
		const response = await add(String(id), { name: "Anything" });

		expect(response.status).toBe(503);
		expect(await saved()).toEqual([]);
	});

	it("returns a game already in the library without asking RAWG", async () => {
		await db.insert(userGames).values({
			userId: USER,
			externalServiceId: String(OUTAGE),
			name: "Already here",
		});

		const response = await add(String(OUTAGE), { name: "Anything" });

		expect(response.status).toBe(200);
		expect(response.body.name).toBe("Already here");
		expect(rawg.getGameDetails).not.toHaveBeenCalled();
	});

	it("adds a game from search results even while RAWG is down", async () => {
		await request(app.getHttpServer())
			.get("/games/search?query=listed")
			.set("x-api-key", TEST_API_KEY)
			.expect(200);

		const response = await add(String(OUTAGE));

		expect(response.status).toBe(201);
		expect(response.body).toMatchObject({ name: "Listed", coverUrl: COVER });
		expect(rawg.getGameDetails).not.toHaveBeenCalled();
	});

	it("asks RAWG once however often a game is added", async () => {
		const [first] = await Promise.all([add("1"), add("1"), add("1")]);
		await request(app.getHttpServer())
			.delete(`/user-games/${first.body.id}`)
			.set("x-api-key", TEST_API_KEY)
			.expect(204);
		await add("1").expect(201);

		expect(rawg.getGameDetails).toHaveBeenCalledTimes(1);
	});
});
