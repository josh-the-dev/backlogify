import type { ExecutionContext, INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { PublicGame } from "@backlogify/types";
import { and, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { ClerkAuthGuard } from "../src/auth";
import { DRIZZLE, userGames, userProfiles } from "../src/database";

const TEST_API_KEY = "e2e-test-key";
const USER = "e2e-library-order";
const USERNAME = "e2e-library-order";

const mockClerkGuard = {
	canActivate: (ctx: ExecutionContext) => {
		ctx.switchToHttp().getRequest().userId = USER;
		return true;
	},
};

// Added in the reverse of the order they are stored in, and the last four at
// the same moment, as an import would
const ADDED = [5, 4, 3, 2, 1, 1, 1, 1].map(
	(day) => new Date(Date.UTC(2026, 0, day)),
);

describe("Library order (e2e)", () => {
	let app: INestApplication;
	let db: NodePgDatabase;

	const clear = async () => {
		await db.delete(userGames).where(eq(userGames.userId, USER));
		await db.delete(userProfiles).where(eq(userProfiles.userId, USER));
	};

	beforeAll(async () => {
		const module = await Test.createTestingModule({ imports: [AppModule] })
			.overrideGuard(ClerkAuthGuard)
			.useValue(mockClerkGuard)
			.compile();
		app = module.createNestApplication();
		await app.init();
		db = app.get(DRIZZLE);
	});

	beforeEach(async () => {
		await clear();
		await db
			.insert(userProfiles)
			.values({ userId: USER, username: USERNAME, isPublic: true });
		await db.insert(userGames).values(
			ADDED.map((addedAt, i) => ({
				userId: USER,
				externalServiceId: String(i + 1),
				name: `Game ${i + 1}`,
				addedAt,
			})),
		);
		// Postgres does this by itself on a live table. Without it, it guesses
		// at a plan that happens to hide the problem.
		await db.execute(sql`ANALYZE ${userGames}`);
	});

	afterAll(async () => {
		await clear();
		await app.close();
	});

	const page = async (
		path: string,
		offset: number,
		limit: number,
	): Promise<PublicGame[]> => {
		const { body } = await request(app.getHttpServer())
			.get(path)
			.query({ limit, offset })
			.set("x-api-key", TEST_API_KEY)
			.expect(200);
		return Array.isArray(body) ? body : body.games;
	};
	const byAddedThenId = (a: PublicGame, b: PublicGame) =>
		a.addedAt.localeCompare(b.addedAt) || (a.id < b.id ? -1 : 1);

	describe.each([
		["My Games", "/user-games"],
		["the public backlog", `/profiles/${USERNAME}/backlog`],
	])("%s", (_, path) => {
		it("lists games in the order they were added", async () => {
			const games = await page(path, 0, 100);

			expect(games).toHaveLength(ADDED.length);
			expect(games).toEqual([...games].sort(byAddedThenId));
		});

		// Pinning moves the row inside Postgres, so without an order pages shift
		it("neither skips nor repeats a game that is pinned between pages", async () => {
			const first = await page(path, 0, 4);
			await db
				.update(userGames)
				.set({ pinnedAt: new Date() })
				.where(and(eq(userGames.userId, USER), eq(userGames.id, first[0].id)));
			const second = await page(path, 4, 4);

			const ids = [...first, ...second].map((game) => game.externalServiceId);
			expect(ids.sort()).toEqual(["1", "2", "3", "4", "5", "6", "7", "8"]);
		});
	});
});
