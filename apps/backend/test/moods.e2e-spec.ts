import {
	type ExecutionContext,
	type INestApplication,
	Logger,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq, inArray, like } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { ClerkAuthGuard } from "../src/auth";
import { DRIZZLE, gameTraits, userGames } from "../src/database";
import { RawgService } from "../src/rawg/rawg.service";
import {
	GameTraitsService,
	KNOWN_GAME,
} from "../src/traits/game-traits.service";

const USER = "e2e-moods";
const OTHER_USER = "e2e-moods-other";
const SCARY = "8800001";
const COSY = "8800002";
const GONE = "8800003";
const DAY_MS = 24 * 60 * 60 * 1000;

const tag = (slug: string, language = "eng") => ({ slug, language });
const known = { id: Number(KNOWN_GAME), genres: [], tags: [] };
const onRawg = [
	known,
	{
		id: Number(SCARY),
		genres: [{ slug: "action" }],
		tags: [tag("horror"), tag("co-op"), tag("khorror", "rus")],
	},
	// RAWG leaves these out or sends null for some games
	{ id: Number(COSY), genres: [{ slug: "family" }], tags: null },
];
const answer = async (ids: string[]) =>
	onRawg.filter(({ id }) => ids.includes(String(id)));
const rawg = { getTraits: vi.fn(answer) };

describe("Moods (e2e)", () => {
	let app: INestApplication;
	let db: NodePgDatabase;

	const clear = async () => {
		await db
			.delete(userGames)
			.where(inArray(userGames.userId, [USER, OTHER_USER]));
		await db
			.delete(gameTraits)
			.where(like(gameTraits.externalServiceId, "88%"));
	};
	const own = (
		ids: string[],
		status: "backlog" | "played" = "backlog",
		userId = USER,
	) =>
		db.insert(userGames).values(
			ids.map((externalServiceId) => ({
				userId,
				externalServiceId,
				name: "Game",
				status,
			})),
		);
	const getMoods = async () => {
		const { body, status } = await request(app.getHttpServer())
			.get("/user-games/moods")
			.set("x-api-key", "e2e-test-key");
		expect(status).toBe(200);
		return body;
	};
	const idle = () => app.get(GameTraitsService).whenIdle();

	beforeEach(async () => {
		vi.clearAllMocks();
		rawg.getTraits.mockImplementation(answer);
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
			.compile();
		app = module.createNestApplication();
		await app.init();
		db = app.get(DRIZZLE);
		await clear();
	});

	afterEach(async () => {
		vi.restoreAllMocks();
		await idle();
		await clear();
		await app.close();
	});

	it("sorts the backlog in the background, and asks RAWG once", async () => {
		await own([SCARY, COSY, GONE]);
		expect(await getMoods()).toEqual({ games: {}, pending: 3, sorting: true });

		await idle();
		const sorted = {
			games: {
				[SCARY]: { scary: ["horror"], friends: ["co-op"] },
				[COSY]: { relaxing: ["family"] },
				[GONE]: {},
			},
			pending: 0,
			sorting: false,
		};
		expect(await getMoods()).toEqual(sorted);
		await idle();
		expect(rawg.getTraits).toHaveBeenCalledTimes(1);

		const [row] = await db
			.select()
			.from(gameTraits)
			.where(eq(gameTraits.externalServiceId, SCARY));
		expect(row).toMatchObject({
			genres: ["action"],
			tags: ["horror", "co-op"],
		});
	});

	it("only covers the user's own backlog", async () => {
		await own([SCARY], "played");
		await own([COSY], "backlog", OTHER_USER);
		expect(await getMoods()).toEqual({ games: {}, pending: 0, sorting: false });
		await idle();
		expect(rawg.getTraits).not.toHaveBeenCalled();
	});

	it("sorts 500 games with 13 requests", async () => {
		await own(Array.from({ length: 500 }, (_, i) => String(8810000 + i)));
		await getMoods();
		await idle();
		expect(rawg.getTraits).toHaveBeenCalledTimes(13);
		for (const [ids] of rawg.getTraits.mock.calls) {
			expect(ids.length).toBeLessThanOrEqual(40);
		}
		expect(await getMoods()).toMatchObject({ pending: 0, sorting: false });
	});

	it("saves nothing if RAWG answers about other games", async () => {
		rawg.getTraits.mockResolvedValue([{ id: 1, genres: [], tags: [] }]);
		await own([SCARY]);
		await getMoods();
		await idle();
		expect(await getMoods()).toEqual({ games: {}, pending: 1, sorting: false });
	});

	it("tries again after one failure, and pauses after three", async () => {
		const warn = vi
			.spyOn(Logger.prototype, "warn")
			.mockImplementation(() => {});
		rawg.getTraits.mockRejectedValueOnce(new Error("timed out"));
		await own([SCARY]);
		await getMoods();
		await idle();
		expect(await getMoods()).toMatchObject({ pending: 0 });

		rawg.getTraits.mockClear();
		rawg.getTraits.mockRejectedValue(new Error("timed out"));
		await own([COSY]);
		await getMoods();
		await idle();
		expect(await getMoods()).toMatchObject({ pending: 1, sorting: false });
		await idle();
		expect(rawg.getTraits).toHaveBeenCalledTimes(3);
		// Which games someone has is nobody's business
		expect(JSON.stringify(warn.mock.calls)).not.toContain(COSY);

		rawg.getTraits.mockImplementation(answer);
		const now = Date.now();
		vi.spyOn(Date, "now").mockReturnValue(now + 6 * 60_000);
		await getMoods();
		await idle();
		expect(await getMoods()).toMatchObject({ pending: 0 });
	});

	it("stops at 100 requests a day", async () => {
		await own(Array.from({ length: 4000 }, (_, i) => String(8820000 + i)));
		await getMoods();
		await idle();
		expect(rawg.getTraits).toHaveBeenCalledTimes(100);
		expect(await getMoods()).toMatchObject({ pending: 100, sorting: false });
	});

	it("checks old answers again, using them until then", async () => {
		await own([SCARY]);
		await db.insert(gameTraits).values({
			externalServiceId: SCARY,
			genres: [],
			tags: ["funny"],
			checkedAt: new Date(Date.now() - 181 * DAY_MS),
		});
		expect(await getMoods()).toEqual({
			games: { [SCARY]: { funny: ["funny"] } },
			pending: 0,
			sorting: false,
		});
		await idle();
		expect((await getMoods()).games[SCARY]).toHaveProperty("scary");
	});
});
