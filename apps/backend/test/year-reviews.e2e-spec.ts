import type { ExecutionContext, INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { inArray } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { ClerkAuthGuard } from "../src/auth";
import { DRIZZLE, sharedYears, userGames, userProfiles } from "../src/database";
import * as schema from "../src/database/schema";
import { RawgService } from "../src/rawg/rawg.service";
import { fakeRawg } from "./fake-rawg";

const KEY = { "x-api-key": "e2e-test-key" };
const ADA = "e2e-year-ada";
const BOB = "e2e-year-bob";
const USERS = [ADA, BOB];

describe("Years in review (e2e)", () => {
	let app: INestApplication;
	let db: NodePgDatabase<typeof schema>;

	const as = (userId: string, method: "get" | "put" | "delete", path: string) =>
		request(app.getHttpServer())
			[method](`/profiles/${path}`)
			.set({ ...KEY, "x-test-user": userId });
	const visit = (path: string) =>
		request(app.getHttpServer()).get(`/profiles/${path}`).set(KEY);
	const names = (games: { name: string }[]) => games.map(({ name }) => name);

	const clear = async () => {
		await db.delete(sharedYears).where(inArray(sharedYears.userId, USERS));
		await db.delete(userGames).where(inArray(userGames.userId, USERS));
		await db.delete(userProfiles).where(inArray(userProfiles.userId, USERS));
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

	beforeEach(async () => {
		await clear();
		// Their backlog stays private throughout
		await db
			.insert(userProfiles)
			.values({ userId: ADA, username: ADA, isPublic: false });
		const played = (id: string, name: string, day: string | null) => ({
			userId: ADA,
			externalServiceId: id,
			name,
			status: "played" as const,
			finishedAt: day ? new Date(`${day}T00:00:00.000Z`) : null,
			note: "Secret thoughts",
		});
		await db.insert(userGames).values([
			played("1", "Last day", "2026-12-31"),
			played("2", "First day", "2026-01-01"),
			played("3", "Year before", "2025-12-31"),
			played("4", "Year after", "2027-01-01"),
			played("5", "Undated", null),
			{
				userId: ADA,
				externalServiceId: "6",
				name: "Replaying",
				status: "playing",
				previousFinishedAt: new Date("2026-05-05T00:00:00.000Z"),
			},
		]);
	});

	afterAll(async () => {
		await clear();
		await app.close();
	});

	it("shares nothing until asked", async () => {
		expect((await as(ADA, "get", "me/years").expect(200)).body).toEqual({
			years: [],
		});
		await visit(`${ADA}/years/2026`).expect(404);
	});

	it("shares one year of a private backlog, and nothing private", async () => {
		const shared = await as(ADA, "put", "me/years/2026").expect(200);
		expect(shared.body).toEqual({ years: [2026] });

		const { body } = await visit(`${ADA.toUpperCase()}/years/2026`).expect(200);
		expect(body).toMatchObject({ username: ADA, year: 2026 });
		// The days at either end belong to the year, and their neighbours don't
		expect(names(body.games)).toEqual(["First day", "Last day"]);
		expect(Object.keys(body.games[0]).sort()).toEqual([
			"boxArtUrl",
			"coverUrl",
			"externalServiceId",
			"finishedAt",
			"name",
		]);
		expect(body.games[0].finishedAt).toBe("2026-01-01T00:00:00.000Z");

		await visit(`${ADA}/years/2025`).expect(404);
		await visit(`${ADA}/backlog`).expect(404);
	});

	it("stops at once, and both can be repeated", async () => {
		await as(ADA, "put", "me/years/2026").expect(200);
		await as(ADA, "put", "me/years/2026").expect(200);
		await as(ADA, "put", "me/years/2025").expect(200);

		for (let i = 0; i < 2; i++) {
			const left = await as(ADA, "delete", "me/years/2026").expect(200);
			expect(left.body).toEqual({ years: [2025] });
		}
		await visit(`${ADA}/years/2026`).expect(404);
		await visit(`${ADA}/years/2025`).expect(200);
	});

	it("looks the same when missing, unshared or empty", async () => {
		await as(ADA, "put", "me/years/2020").expect(200);
		const answers = await Promise.all(
			[
				"nobody-at-all/years/2026",
				`${ADA}/years/2026`,
				`${ADA}/years/2020`,
			].map(async (path) => (await visit(path).expect(404)).body.message),
		);
		expect(new Set(answers).size).toBe(1);
	});

	it("gives the owner their year, named only once shared", async () => {
		const before = await as(ADA, "get", "me/years/2026").expect(200);
		expect(before.body.username).toBeNull();
		expect(names(before.body.games)).toEqual(["First day", "Last day"]);

		await as(ADA, "put", "me/years/2026").expect(200);
		const after = await as(ADA, "get", "me/years/2026").expect(200);
		expect(after.body.username).toBe(ADA);

		await as(BOB, "get", "me/years/2026").expect(404);
		expect((await as(BOB, "get", "me/years")).body).toEqual({ years: [] });
	});

	it("has a game once for each finish that year, and hints at no others", async () => {
		const day = (text: string) => new Date(`${text}T00:00:00.000Z`);
		await db.insert(userGames).values([
			{
				userId: ADA,
				externalServiceId: "7",
				name: "Twice",
				status: "played",
				finishedAt: day("2026-11-01"),
				earlierFinishes: ["2019-01-01", null, "2026-02-01"],
			},
			{
				userId: ADA,
				externalServiceId: "8",
				name: "Playing again",
				status: "playing",
				earlierFinishes: ["2026-03-01"],
			},
			{
				userId: ADA,
				externalServiceId: "9",
				name: "Other years",
				status: "played",
				finishedAt: day("2027-05-05"),
				earlierFinishes: ["2025-12-31", null],
			},
		]);
		await as(ADA, "put", "me/years/2026").expect(200);

		const { body, text } = await visit(`${ADA}/years/2026`).expect(200);

		expect(names(body.games)).toEqual([
			"First day",
			"Twice",
			"Playing again",
			"Twice",
			"Last day",
		]);
		expect(text).not.toMatch(/2019|earlier/);
	});

	it("needs a username first", async () => {
		const { body } = await as(BOB, "put", "me/years/2026").expect(400);
		expect(body.message).toBe("Claim a username first");
	});

	it.each(["1969", "3000", "2026.5", "soon"])("refuses %s", async (year) => {
		await as(ADA, "put", `me/years/${year}`).expect(400);
		await visit(`${ADA}/years/${year}`).expect(400);
	});
});
