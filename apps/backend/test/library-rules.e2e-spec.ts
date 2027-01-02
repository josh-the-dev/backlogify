import type { ExecutionContext, INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { UserGame } from "@backlogify/types";
import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { ClerkAuthGuard } from "../src/auth";
import { DRIZZLE, userGames } from "../src/database";
import { RawgService } from "../src/rawg/rawg.service";
import { fakeRawg } from "./fake-rawg";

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
			.send({ externalServiceId, status: "backlog" });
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
			.overrideProvider(RawgService)
			.useValue(fakeRawg)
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

	describe("replays", () => {
		const finished = async (finishedAt: string | null) => {
			const { body } = await add("1");
			await update(body.id, { status: "played", finishedAt });
			return body.id as string;
		};

		it("keeps every finish, known date or not", async () => {
			const id = await finished(null);
			await update(id, { replay: true });
			await update(id, { status: "played", finishedAt: "2026-06-12" });
			const { body: playing } = await update(id, { replay: true });
			await update(id, { status: "played", finishedAt: "2026-12-31" });

			expect(playing).toMatchObject({
				status: "playing",
				finishedAt: null,
				earlierFinishes: [null, "2026-06-12"],
			});
			expect((await library())[0]).toMatchObject({
				status: "played",
				finishedAt: "2026-12-31T00:00:00.000Z",
				earlierFinishes: [null, "2026-06-12"],
			});
		});

		it("files a finish away once when asked twice at once", async () => {
			const id = await finished("2026-06-12");

			const responses = await Promise.all([
				update(id, { replay: true }),
				update(id, { replay: true }),
			]);

			expect(responses.map(({ status }) => status).sort()).toEqual([200, 400]);
			expect((await library())[0].earlierFinishes).toEqual(["2026-06-12"]);
		});

		it("can be taken back", async () => {
			const id = await finished("2026-06-12");
			const [before] = await library();
			await update(id, { replay: true });

			expect((await update(id, { replay: false })).body).toEqual(before);
		});

		it.each([
			["a day that doesn't exist", { earlierFinishes: ["2026-02-30"] }],
			["too many", { earlierFinishes: Array<null>(51).fill(null) }],
			["a replay with a status", { replay: true, status: "backlog" }],
		])("refuses %s", async (_, changes) => {
			const id = await finished("2026-06-12");

			expect((await update(id, changes)).status).toBe(400);
			expect((await library())[0].earlierFinishes).toEqual([]);
		});
	});

	describe("status rules", () => {
		const FINISHED = "2026-06-12T00:00:00.000Z";
		const finished = async () => {
			const { body } = await add("1");
			await update(body.id, { status: "played", finishedAt: "2026-06-12" });
			return body.id as string;
		};

		it.each(["paused", "played", "abandoned"])(
			"won't pin a %s game",
			async (status) => {
				const { body: game } = await add("1");
				await update(game.id, { status });

				const response = await update(game.id, { pinned: true });

				expect(response.status).toBe(400);
				expect(await pinnedIds()).toEqual([]);
			},
		);

		it("won't finish and pin a game in one request", async () => {
			const { body: game } = await add("1");

			const response = await update(game.id, {
				status: "played",
				pinned: true,
			});

			expect(response.status).toBe(400);
			expect(await library()).toEqual([game]);
		});

		it("keeps the old pin when a finished game can't take it", async () => {
			const id = await finished();
			const { body: pinned } = await add("2");
			await update(pinned.id, { pinned: true });

			await update(id, { pinned: true });

			expect(await pinnedIds()).toEqual([pinned.id]);
		});

		it.each(["backlog", "playing", "paused", "abandoned"])(
			"won't put a finish date on a %s game",
			async (status) => {
				const { body: game } = await add("1");
				await update(game.id, { status });

				const response = await update(game.id, { finishedAt: "2026-06-12" });

				expect(response.status).toBe(400);
				expect((await library())[0].finishedAt).toBeNull();
			},
		);

		it("keeps the finish date when a played game is set to played", async () => {
			const id = await finished();

			const { body } = await update(id, { status: "played" });

			expect(body.finishedAt).toBe(FINISHED);
		});

		it.each(["backlog", "playing", "paused", "abandoned"])(
			"brings the finish date back after a move to %s",
			async (status) => {
				const id = await finished();

				const { body: moved } = await update(id, { status });
				const { body: back } = await update(id, { status: "played" });

				expect(moved.finishedAt).toBeNull();
				expect(back.finishedAt).toBe(FINISHED);
			},
		);

		it("copes with a game being finished and pinned at once", async () => {
			const { body: game } = await add("1");

			const responses = await Promise.all(
				[1, 2, 3].flatMap(() => [
					update(game.id, { status: "played" }),
					update(game.id, { pinned: true }),
				]),
			);

			// Either order is fine, but the database must never have to step in
			for (const { status } of responses) expect([200, 400]).toContain(status);
			expect((await library())[0]).toMatchObject({
				status: "played",
				pinnedAt: null,
			});
		});

		it.each([
			["a pinned played game", { status: "played", pinnedAt: new Date() }],
			[
				"a pinned abandoned game",
				{ status: "abandoned", pinnedAt: new Date() },
			],
			["a finished backlog game", { finishedAt: new Date() }],
		] as const)("the database refuses %s", async (_, values) => {
			await expect(
				db.insert(userGames).values({
					userId: USER,
					externalServiceId: "1",
					name: "G",
					...values,
				}),
			).rejects.toMatchObject({ cause: { code: "23514" } });
		});
	});
});
