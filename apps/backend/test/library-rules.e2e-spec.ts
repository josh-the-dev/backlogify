import type { ExecutionContext, INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { UserGame } from "@backlogify/types";
import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { ClerkAuthGuard } from "../src/auth";
import { DRIZZLE, userGames } from "../src/database";

const TEST_API_KEY = "e2e-test-key";
const USER = "e2e-library-rules";
const MISSING_ID = "00000000-0000-0000-0000-000000000000";

const mockClerkGuard = {
	canActivate: (ctx: ExecutionContext) => {
		ctx.switchToHttp().getRequest().userId = USER;
		return true;
	},
};

describe("Library rules (e2e)", () => {
	let app: INestApplication;
	let db: NodePgDatabase;

	const add = (externalServiceId: string) =>
		request(app.getHttpServer())
			.post("/user-games")
			.set("x-api-key", TEST_API_KEY)
			.send({ externalServiceId, name: "Rules Game", status: "backlog" });
	const update = (id: string, changes: object) =>
		request(app.getHttpServer())
			.patch(`/user-games/${id}`)
			.set("x-api-key", TEST_API_KEY)
			.send(changes);
	const library = async (): Promise<UserGame[]> => {
		const { body } = await request(app.getHttpServer())
			.get("/user-games")
			.set("x-api-key", TEST_API_KEY);
		return body;
	};
	const pinnedIds = async () =>
		(await library()).filter((game) => game.pinnedAt).map((game) => game.id);
	const clear = () => db.delete(userGames).where(eq(userGames.userId, USER));

	beforeAll(async () => {
		const module = await Test.createTestingModule({ imports: [AppModule] })
			.overrideGuard(ClerkAuthGuard)
			.useValue(mockClerkGuard)
			.compile();
		app = module.createNestApplication();
		await app.init();
		db = app.get(DRIZZLE);
	});

	beforeEach(clear);

	afterAll(async () => {
		await clear();
		await app.close();
	});

	describe("one entry per game", () => {
		it.each([
			["a finished game with a note", { status: "played", note: "Loved it" }],
			["the pinned game", { status: "playing", pinned: true }],
		])("adding %s again changes nothing", async (_, changes) => {
			const { body: created } = await add("1");
			const { body: before } = await update(created.id, changes);

			const again = await add("1");

			expect(again.status).toBe(200);
			expect(again.body).toEqual(before);
			expect(await library()).toEqual([before]);
		});

		it("keeps one entry when the same game is added at once", async () => {
			const responses = await Promise.all([add("1"), add("1"), add("1")]);

			expect(await library()).toHaveLength(1);
			expect(responses.map((r) => r.status).sort()).toEqual([200, 200, 201]);
			expect(new Set(responses.map((r) => r.body.id)).size).toBe(1);
		});

		it("is enforced by the database", async () => {
			const row = { userId: USER, externalServiceId: "1", name: "Game" };
			await db.insert(userGames).values(row);

			await expect(db.insert(userGames).values(row)).rejects.toMatchObject({
				cause: { code: "23505" },
			});
		});
	});

	describe("one pinned game", () => {
		it("keeps the old pin when the new one fails", async () => {
			const { body: game } = await add("1");
			await update(game.id, { pinned: true });

			const failed = await update(MISSING_ID, { pinned: true });

			expect(failed.status).toBe(404);
			expect(await pinnedIds()).toEqual([game.id]);
		});

		it("pins one game when several are pinned at once", async () => {
			const ids: string[] = [];
			for (const game of ["1", "2", "3", "4"]) {
				ids.push((await add(game)).body.id);
			}
			await update(ids[0], { pinned: true });

			const responses = await Promise.all(
				ids.slice(1).map((id) => update(id, { pinned: true })),
			);

			expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
			expect(await pinnedIds()).toHaveLength(1);
		});

		it("is enforced by the database", async () => {
			const pinned = (externalServiceId: string) => ({
				userId: USER,
				externalServiceId,
				name: "Game",
				pinnedAt: new Date(),
			});
			await db.insert(userGames).values(pinned("1"));

			await expect(
				db.insert(userGames).values(pinned("2")),
			).rejects.toMatchObject({ cause: { code: "23505" } });
		});
	});
});
