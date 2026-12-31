import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { GameStatus } from "@backlogify/types";
import { like } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { DRIZZLE, userGames } from "../src/database";

const TEST_API_KEY = "e2e-test-key";
const USER_PREFIX = "e2e-community-";

const POPULAR = 990001;
const QUIET = 990002;
const DUPLICATED = 990003;
const MOVED_ON = 990004;

const entry = (
	person: number,
	game: number | string,
	status: GameStatus,
	addedAt = new Date("2026-01-01"),
) => ({
	userId: `${USER_PREFIX}${person}`,
	externalServiceId: String(game),
	name: "Community Game",
	status,
	addedAt,
});
const people = (count: number) => Array.from({ length: count }, (_, i) => i);

describe("Community counts (e2e)", () => {
	let app: INestApplication;
	let db: NodePgDatabase;

	const get = (path: string, apiKey = TEST_API_KEY) =>
		request(app.getHttpServer()).get(path).set("x-api-key", apiKey);
	const removeEntries = () =>
		db.delete(userGames).where(like(userGames.userId, `${USER_PREFIX}%`));

	beforeAll(async () => {
		const module = await Test.createTestingModule({
			imports: [AppModule],
		}).compile();
		app = module.createNestApplication();
		await app.init();
		db = app.get(DRIZZLE);

		await removeEntries();
		await db.insert(userGames).values([
			...people(6).map((i) => entry(i, POPULAR, "played")),
			entry(6, POPULAR, "abandoned"),
			...people(4).map((i) => entry(i, QUIET, "backlog")),
			// 4 people, 6 entries
			...people(4).map((i) => entry(i, DUPLICATED, "backlog")),
			entry(0, DUPLICATED, "backlog"),
			entry(1, DUPLICATED, "playing"),
			// Everyone's newer entry says they finished it
			...people(5).map((i) => entry(i, MOVED_ON, "backlog")),
			...people(5).map((i) =>
				entry(i, MOVED_ON, "played", new Date("2026-02-01")),
			),
			// Not a RAWG ID, so there is no page for it
			...people(5).map((i) => entry(i, "not-a-game", "backlog")),
		]);
	});

	afterAll(async () => {
		await removeEntries();
		await app.close();
	});

	it("shows rounded counts and hides small statuses", async () => {
		const { status, body } = await get(`/games/${POPULAR}/community`);

		expect(status).toBe(200);
		expect(body).toEqual({
			people: 5,
			statuses: { backlog: 0, playing: 0, played: 5, abandoned: 0 },
		});
	});

	it.each([
		["4 people", QUIET],
		["4 people with duplicate entries", DUPLICATED],
		["nobody", 990099],
	])("shows nothing for a game with %s", async (_, id) => {
		const { status, body } = await get(`/games/${id}/community`);

		expect(status).toBe(200);
		expect(body).toEqual({
			people: 0,
			statuses: { backlog: 0, playing: 0, played: 0, abandoned: 0 },
		});
	});

	it("counts each person once, by their newest entry", async () => {
		const { body } = await get(`/games/${MOVED_ON}/community`);

		expect(body.people).toBe(5);
		expect(body.statuses).toMatchObject({ backlog: 0, played: 5 });
	});

	it("lists the games with enough people", async () => {
		const { status, body } = await get("/games/community");

		expect(status).toBe(200);
		expect(body.ids).toEqual(expect.arrayContaining([POPULAR, MOVED_ON]));
		expect(body.ids).not.toContain(QUIET);
		expect(body.ids).not.toContain(DUPLICATED);
		expect(body.ids.every(Number.isInteger)).toBe(true);
	});

	// A live count would show when one more person adds the game
	it("keeps the day's counts when someone adds the game", async () => {
		await get(`/games/${QUIET}/community`);
		await db.insert(userGames).values(entry(4, QUIET, "backlog"));

		const { body } = await get(`/games/${QUIET}/community`);

		expect(body.people).toBe(0);
	});

	it("needs an API key", async () => {
		expect((await get("/games/community", "wrong")).status).toBe(401);
	});
});
