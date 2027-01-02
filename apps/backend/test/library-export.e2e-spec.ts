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
const ADA = "e2e-export-ada";
const BOB = "e2e-export-bob";
const EVE = "e2e-export-eve";
const USERS = [ADA, BOB, EVE];

describe("Library export (e2e)", () => {
	let app: INestApplication;
	let db: NodePgDatabase<typeof schema>;

	const exportAs = (userId: string) =>
		request(app.getHttpServer())
			.get("/user-games/export")
			.set({ ...KEY, "x-test-user": userId });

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

	beforeEach(clear);

	afterAll(async () => {
		await clear();
		await app.close();
	});

	it("gives someone everything of theirs, and nobody else's", async () => {
		await db.insert(userProfiles).values([
			{ userId: ADA, username: ADA, isPublic: true },
			{ userId: BOB, username: BOB, isPublic: false },
		]);
		await db.insert(sharedYears).values([
			{ userId: ADA, year: 2026 },
			{ userId: ADA, year: 2024 },
			{ userId: BOB, year: 2025 },
		]);
		await db.insert(userGames).values([
			{
				userId: ADA,
				externalServiceId: "2",
				name: "大神",
				status: "playing",
				addedAt: new Date("2026-02-03T04:05:06.789Z"),
				previousFinishedAt: new Date("2025-05-06T00:00:00.000Z"),
				pinnedAt: new Date("2026-03-04T05:06:07.000Z"),
				note: 'Said "wow"\ntwice',
				platforms: ["pc", "switch"],
			},
			{
				userId: ADA,
				externalServiceId: "1",
				name: "Hades",
				coverUrl: "https://media.rawg.io/media/games/hades.jpg",
				status: "played",
				addedAt: new Date("2026-01-01T00:00:00.000Z"),
				finishedAt: new Date("2026-06-12T00:00:00.000Z"),
				earlierFinishes: ["2019-08-03", null],
			},
			{ userId: BOB, externalServiceId: "3", name: "Doom", note: "Secret" },
		]);

		const response = await exportAs(ADA).expect(200);

		expect(response.headers["cache-control"]).toBe("no-store");
		// Exactly these fields: no covers, times to beat or internal IDs
		expect(response.body).toEqual({
			profile: { username: ADA, isPublic: true },
			sharedYears: [2024, 2026],
			games: [
				{
					externalServiceId: "1",
					name: "Hades",
					status: "played",
					addedAt: "2026-01-01T00:00:00.000Z",
					finishedAt: "2026-06-12T00:00:00.000Z",
					previousFinishedAt: null,
					earlierFinishes: ["2019-08-03", null],
					note: null,
					pinnedAt: null,
					platforms: [],
				},
				{
					externalServiceId: "2",
					name: "大神",
					status: "playing",
					addedAt: "2026-02-03T04:05:06.789Z",
					finishedAt: null,
					previousFinishedAt: "2025-05-06T00:00:00.000Z",
					earlierFinishes: [],
					note: 'Said "wow"\ntwice',
					pinnedAt: "2026-03-04T05:06:07.000Z",
					platforms: ["pc", "switch"],
				},
			],
		});
	});

	it("answers for someone who has saved nothing", async () => {
		const { body } = await exportAs(EVE).expect(200);
		expect(body).toEqual({ profile: null, sharedYears: [], games: [] });
	});

	it("has every game of a library too big for My Games", async () => {
		const rows = Array.from({ length: 6000 }, (_, i) => ({
			userId: ADA,
			externalServiceId: String(i + 1),
			name: `Game ${i}`,
			note: "x".repeat(500),
		}));
		for (let i = 0; i < rows.length; i += 1000) {
			await db.insert(userGames).values(rows.slice(i, i + 1000));
		}

		const { body } = await exportAs(ADA).expect(200);

		const ids = body.games.map(
			(game: { externalServiceId: string }) => game.externalServiceId,
		);
		expect(new Set(ids).size).toBe(6000);
	});

	it("needs an API key and a session", async () => {
		await request(app.getHttpServer()).get("/user-games/export").expect(401);
		await request(app.getHttpServer())
			.get("/user-games/export")
			.set(KEY)
			.expect(403);
	});
});
