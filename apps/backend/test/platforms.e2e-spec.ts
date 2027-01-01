import type { ExecutionContext, INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { UserGame } from "@backlogify/types";
import { eq, inArray } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { ClerkAuthGuard } from "../src/auth";
import { DRIZZLE, sharedYears, userGames, userProfiles } from "../src/database";
import { RawgService } from "../src/rawg/rawg.service";
import { fakeRawg } from "./fake-rawg";

const KEY = { "x-api-key": "e2e-test-key" };
const ADA = "e2e-devices-ada";
const BOB = "e2e-devices-bob";
const USERS = [ADA, BOB];

describe("Platforms (e2e)", () => {
	let app: INestApplication;
	let db: NodePgDatabase;

	const as = (userId: string, method: "get" | "post" | "patch", path: string) =>
		request(app.getHttpServer())
			[method](path)
			.set({ ...KEY, "x-test-user": userId });
	const add = async (id: string): Promise<UserGame> =>
		(
			await as(ADA, "post", "/user-games").send({
				externalServiceId: id,
				status: "backlog",
			})
		).body;
	const update = (id: string, changes: object) =>
		as(ADA, "patch", `/user-games/${id}`).send(changes);
	const setMany = (userId: string, body: object) =>
		as(userId, "post", "/user-games/platforms").send(body);
	const platforms = async (): Promise<Record<string, string[]>> => {
		const { body } = await as(ADA, "get", "/user-games").expect(200);
		return Object.fromEntries(
			body.map((game: UserGame) => [game.externalServiceId, game.platforms]),
		);
	};
	const clear = async () => {
		await db.delete(userGames).where(inArray(userGames.userId, USERS));
		await db.delete(userProfiles).where(inArray(userProfiles.userId, USERS));
		await db.delete(sharedYears).where(inArray(sharedYears.userId, USERS));
	};

	beforeAll(async () => {
		const module = await Test.createTestingModule({ imports: [AppModule] })
			.overrideGuard(ClerkAuthGuard)
			.useValue({
				canActivate: (ctx: ExecutionContext) => {
					const req = ctx.switchToHttp().getRequest();
					req.userId = req.headers["x-test-user"];
					return Boolean(req.userId);
				},
			})
			.overrideProvider(RawgService)
			.useValue(fakeRawg)
			.compile();
		app = module.createNestApplication({ logger: false });
		await app.init();
		db = app.get(DRIZZLE);
	});

	beforeEach(clear);

	afterAll(async () => {
		await clear();
		await app.close();
	});

	describe("one game", () => {
		it("has none until its owner says so", async () => {
			expect((await add("1")).platforms).toEqual([]);
		});

		it("saves each platform once, in order, and clears them", async () => {
			const { id } = await add("1");

			const saved = await update(id, { platforms: ["switch", "pc", "switch"] });
			expect(saved.status).toBe(200);
			expect(saved.body.platforms).toEqual(["pc", "switch"]);

			expect((await update(id, { platforms: [] })).body.platforms).toEqual([]);
		});

		it("keeps them through updates from a frontend that doesn't know them", async () => {
			const { id } = await add("1");
			await update(id, { platforms: ["ps5"] });

			await update(id, { status: "played", finishedAt: "2026-06-12" });
			await update(id, { note: "Loved it" });

			expect(await platforms()).toEqual({ "1": ["ps5"] });
		});

		it("refuses platforms that aren't on the list", async () => {
			const { id } = await add("1");
			await update(id, { platforms: ["steam"] }).expect(400);
			expect(await platforms()).toEqual({ "1": [] });
		});
	});

	describe("many games", () => {
		it("adds a platform in order, and says which games changed", async () => {
			const [one, two, three] = [
				await add("1"),
				await add("2"),
				await add("3"),
			];
			await update(one.id, { platforms: ["pc"] });
			await update(two.id, { platforms: ["switch", "other"] });

			const { body } = await setMany(ADA, {
				platform: "pc",
				owned: true,
				gameIds: [one.id, two.id],
			}).expect(200);

			expect(body).toEqual({ gameIds: [two.id] });
			expect(await platforms()).toEqual({
				"1": ["pc"],
				"2": ["pc", "switch", "other"],
				"3": [],
			});

			const undone = await setMany(ADA, {
				platform: "pc",
				owned: false,
				gameIds: [...body.gameIds, three.id],
			}).expect(200);
			expect(undone.body).toEqual({ gameIds: [two.id] });
			expect(await platforms()).toEqual({
				"1": ["pc"],
				"2": ["switch", "other"],
				"3": [],
			});
		});

		it("never touches someone else's games", async () => {
			const { id } = await add("1");

			const { body } = await setMany(BOB, {
				platform: "pc",
				owned: true,
				gameIds: [id],
			}).expect(200);

			expect(body).toEqual({ gameIds: [] });
			expect(await platforms()).toEqual({ "1": [] });
		});

		it("takes the most games allowed, and keeps every platform when several are added at once", async () => {
			const rows = await db
				.insert(userGames)
				.values(
					Array.from({ length: 1000 }, (_, i) => ({
						userId: ADA,
						externalServiceId: String(i + 1),
						name: `Game ${i}`,
					})),
				)
				.returning({ id: userGames.id });
			const gameIds = rows.map(({ id }) => id);

			const responses = await Promise.all([
				setMany(ADA, { platform: "switch", owned: true, gameIds }),
				setMany(ADA, {
					platform: "pc",
					owned: true,
					gameIds: [...gameIds].reverse(),
				}),
			]);

			for (const { status, body } of responses) {
				expect(status).toBe(200);
				expect(body.gameIds).toHaveLength(1000);
			}
			const saved = await db
				.select({ platforms: userGames.platforms })
				.from(userGames)
				.where(eq(userGames.userId, ADA));
			expect(new Set(saved.map((game) => game.platforms.join()))).toEqual(
				new Set(["pc,switch"]),
			);
		});

		it.each([
			["no games", { platform: "pc", owned: true, gameIds: [] }],
			["an unknown platform", { platform: "epic", owned: true }],
			["an ID that isn't one", { platform: "pc", owned: true, gameIds: ["1"] }],
		])("refuses %s", async (_, body) => {
			const gameIds = [(await add("1")).id];
			await setMany(ADA, { gameIds, ...body }).expect(400);
		});

		it("needs a session", async () => {
			await request(app.getHttpServer())
				.post("/user-games/platforms")
				.set(KEY)
				.expect(403);
		});
	});

	it("never shows up on a public backlog or a shared year", async () => {
		await db
			.insert(userProfiles)
			.values({ userId: ADA, username: ADA, isPublic: true });
		await db.insert(sharedYears).values({ userId: ADA, year: 2026 });
		await db.insert(userGames).values({
			userId: ADA,
			externalServiceId: "1",
			name: "Hades",
			status: "played",
			finishedAt: new Date("2026-06-12T00:00:00.000Z"),
			platforms: ["ps5"],
		});

		for (const path of ["backlog", "years/2026"]) {
			const { body } = await as(BOB, "get", `/profiles/${ADA}/${path}`).expect(
				200,
			);
			expect(body.games).toHaveLength(1);
			expect(JSON.stringify(body)).not.toMatch(/platform|ps5/);
		}
	});

	it("has none for games saved by a backend that doesn't know the column", async () => {
		await db.execute(
			`INSERT INTO user_games (user_id, external_service_id, name) VALUES ('${ADA}', '1', 'Hades')`,
		);
		expect(await platforms()).toEqual({ "1": [] });
	});
});
