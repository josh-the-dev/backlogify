import {
	type ExecutionContext,
	type INestApplication,
	Logger,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq, inArray } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { ClerkAuthGuard } from "../src/auth";
import { IgdbService, type IgdbTimes } from "../src/covers/igdb.service";
import {
	DRIZZLE,
	gameCovers,
	gameTimes,
	userGames,
	userProfiles,
} from "../src/database";
import { RawgService } from "../src/rawg/rawg.service";
import { GameTimesService } from "../src/times/game-times.service";

const USER = "e2e-times";
// On RAWG, and 900,000 more on IGDB
const HADES = 7101;
const GUESSED = 7102;
const UNTIMED = 7103;
const UNMATCHED = 7104;
const IDS = [HADES, GUESSED, UNTIMED, UNMATCHED];
const toIgdb = (id: number) => id + 900_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR = 3600;

const onIgdb: IgdbTimes[] = [
	{ game_id: toIgdb(HADES), normally: 37 * HOUR, count: 12 },
	{ game_id: toIgdb(GUESSED), normally: 5 * HOUR, count: 1 },
];
const igdb = {
	enabled: true,
	close: () => {},
	findTimes: vi.fn(async (ids: number[]) =>
		onIgdb.filter(({ game_id }) => ids.includes(game_id)),
	),
};
const rawg = {
	getGameDetails: async (id: string) => ({ id: Number(id), name: "Hades" }),
};

describe("Times to beat (e2e)", () => {
	let app: INestApplication;
	let db: NodePgDatabase;

	const clear = async () => {
		await db.delete(userGames).where(eq(userGames.userId, USER));
		await db.delete(userProfiles).where(eq(userProfiles.userId, USER));
		await db
			.delete(gameCovers)
			.where(inArray(gameCovers.externalServiceId, IDS.map(String)));
		await db
			.delete(gameTimes)
			.where(inArray(gameTimes.igdbId, IDS.map(toIgdb)));
	};
	const get = async (path: string) => {
		const { body, status } = await request(app.getHttpServer())
			.get(path)
			.set("x-api-key", "e2e-test-key");
		expect(status).toBe(200);
		return body;
	};
	const idle = () => app.get(GameTimesService).whenIdle();
	const libraryHours = async () =>
		Object.fromEntries(
			(await get("/user-games")).map(
				(game: { externalServiceId: string; hoursToBeat: number | null }) => [
					game.externalServiceId,
					game.hoursToBeat,
				],
			),
		);
	const nothing = Object.fromEntries(IDS.map((id) => [id, null]));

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
			.compile();
		app = module.createNestApplication();
		await app.init();
		db = app.get(DRIZZLE);
		await clear();
		await db.insert(userGames).values(
			IDS.map((id) => ({
				userId: USER,
				externalServiceId: String(id),
				name: `Game ${id}`,
			})),
		);
		await db.insert(gameCovers).values(
			IDS.map((id) => ({
				externalServiceId: String(id),
				igdbId: id === UNMATCHED ? null : toIgdb(id),
				imageId: id === UNMATCHED ? null : "art",
				steamChecked: true,
			})),
		);
	});

	afterEach(async () => {
		await idle();
		await clear();
		await app.close();
	});

	it("shows times once looked up, asking about each game once", async () => {
		expect(await libraryHours()).toEqual(nothing);
		await idle();
		// One person's guess isn't shown
		expect(await libraryHours()).toEqual({ ...nothing, [HADES]: 37 });
		expect(await get(`/games/${HADES}`)).toMatchObject({ hoursToBeat: 37 });
		expect(await get(`/games/${UNTIMED}`)).toMatchObject({ hoursToBeat: null });
		await idle();
		expect(igdb.findTimes.mock.calls).toEqual([
			[expect.toSatisfy((ids: number[]) => ids.length === 3)],
		]);
	});

	it("keeps them off public backlogs", async () => {
		await db
			.insert(userProfiles)
			.values({ userId: USER, username: "e2e-times", isPublic: true });
		const { games } = await get("/profiles/e2e-times/backlog");
		expect(games).toHaveLength(IDS.length);
		for (const game of games) expect(game).not.toHaveProperty("hoursToBeat");
	});

	it("never waits for IGDB, and tries again after it fails", async () => {
		const warn = vi.spyOn(Logger.prototype, "warn").mockReturnValue();
		let fail = (_: Error) => {};
		igdb.findTimes.mockImplementationOnce(
			() => new Promise((_, reject) => (fail = reject)),
		);
		expect(await libraryHours()).toEqual(nothing);
		await vi.waitFor(() => expect(igdb.findTimes).toHaveBeenCalled());
		expect(await libraryHours()).toEqual(nothing);
		fail(new Error("timed out"));
		await idle();

		// Not for five minutes
		await libraryHours();
		await idle();
		expect(igdb.findTimes).toHaveBeenCalledTimes(1);
		const clock = vi
			.spyOn(Date, "now")
			.mockReturnValue(Date.now() + 6 * 60_000);
		await libraryHours();
		await idle();
		clock.mockRestore();
		warn.mockRestore();
		expect(await libraryHours()).toMatchObject({ [HADES]: 37 });
	});

	it("checks again after 30 days, showing the old time until then", async () => {
		const save = (id: number, days: number) =>
			db.insert(gameTimes).values({
				igdbId: toIgdb(id),
				normally: 20 * HOUR,
				count: 5,
				checkedAt: new Date(Date.now() - days * DAY_MS),
			});
		await save(HADES, 31);
		await save(UNTIMED, 31);
		await save(GUESSED, 29);

		const before = { ...nothing, [HADES]: 20, [UNTIMED]: 20, [GUESSED]: 20 };
		expect(await libraryHours()).toEqual(before);
		await idle();
		// IGDB no longer has a time for one of them
		const after = { ...before, [HADES]: 37, [UNTIMED]: null };
		expect(await libraryHours()).toEqual(after);
	});

	it("copes with absurd submissions", async () => {
		igdb.findTimes.mockResolvedValueOnce([
			{ game_id: toIgdb(HADES), normally: 9e15, count: 50 },
		]);
		await libraryHours();
		await idle();
		expect(await libraryHours()).toEqual(nothing);
		await idle();
		expect(igdb.findTimes).toHaveBeenCalledTimes(1);
	});

	it("does nothing without the keys, even with times saved", async () => {
		await db
			.insert(gameTimes)
			.values({ igdbId: toIgdb(HADES), normally: 37 * HOUR, count: 12 });
		igdb.enabled = false;
		expect(await libraryHours()).toEqual(nothing);
		expect(await get(`/games/${HADES}`)).toMatchObject({ hoursToBeat: null });
		await idle();
		expect(igdb.findTimes).not.toHaveBeenCalled();
	});
});
