import { type INestApplication, Logger } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { ClerkAuthGuard } from "../src/auth";
import { useRequestLog } from "../src/common/request-log";
import { DRIZZLE } from "../src/database";
import { RawgService } from "../src/rawg/rawg.service";
import { fakeRawg } from "./fake-rawg";

const KEY = { "x-api-key": "e2e-test-key" };
const ID = "log-test-1";
const NOTE = "a very private note";
const USER = "e2e-log-user";

describe("Request log (e2e)", () => {
	let app: INestApplication;
	let lines: string[];

	const start = async (signedIn: boolean) => {
		const builder = Test.createTestingModule({ imports: [AppModule] })
			.overrideProvider(RawgService)
			.useValue(fakeRawg);
		if (signedIn) {
			builder.overrideGuard(ClerkAuthGuard).useValue({
				canActivate: (ctx: {
					switchToHttp(): { getRequest(): { userId?: string } };
				}) => {
					ctx.switchToHttp().getRequest().userId = USER;
					return true;
				},
			});
		}
		app = (await builder.compile()).createNestApplication({ logger: false });
		useRequestLog(app);
		await app.init();
	};
	const http = () => request(app.getHttpServer());
	const requestLines = () => lines.filter((line) => /- \d+ms/.test(line));

	beforeEach(() => {
		lines = [];
		for (const level of ["log", "warn", "error"] as const) {
			vi.spyOn(Logger.prototype, level).mockImplementation(
				(...parts: unknown[]) => void lines.push(parts.join(" ")),
			);
		}
	});

	afterEach(async () => {
		await app.close();
		vi.restoreAllMocks();
	});

	it("logs a request that worked", async () => {
		await start(false);
		await http().get("/health").set("X-Request-ID", ID).expect(200);
		expect(requestLines()).toEqual([
			expect.stringMatching(/^\[log-test-1\] GET \/health 200 - \d+ms$/),
		]);
	});

	it("replaces a correlation ID that could be anything", async () => {
		await start(false);
		const response = await http()
			.get("/health")
			.set("X-Request-ID", "ada@example.com said hi");

		expect(response.headers["x-request-id"]).toMatch(/^[\da-f-]{36}$/);
		expect(lines.join("\n")).not.toContain("ada@example.com");
	});

	it.each([
		["refused by the API key guard", 401, () => http().get("/games/popular")],
		[
			"refused by the Clerk guard",
			401,
			() => http().get("/user-games").set(KEY),
		],
		["to no route", 404, () => http().get("/nope").set(KEY)],
		[
			"with a bad body",
			400,
			() =>
				http()
					.post("/user-games")
					.set(KEY)
					.set("content-type", "application/json")
					.send("{oops"),
		],
	])("logs a request %s", async (_, status, send) => {
		await start(false);
		await send().set("X-Request-ID", ID).expect(status);

		expect(requestLines()).toHaveLength(1);
		expect(requestLines()[0]).toContain(`[${ID}]`);
		expect(requestLines()[0]).toContain(` ${status} `);
	});

	it("logs a request refused by the rate limit", async () => {
		await start(false);
		for (let i = 0; i < 101; i++) await http().get("/games/popular");
		expect(requestLines()).toHaveLength(101);
		expect(requestLines()[100]).toContain(" 429 ");
	});

	it("keeps usernames and searches out of the log", async () => {
		await start(false);
		await http().get("/profiles/ada-lovelace/backlog").set(KEY).expect(404);
		await http().get("/profiles/ada-lovelace/backlog?limit=x").set(KEY);
		await http().get("/health?token=hunter2").expect(200);
		await http().get("/nope/hunter2").set(KEY).expect(404);
		await http().get("/games/search?query=hunter2").set(KEY);

		expect(lines.join("\n")).not.toMatch(/ada-lovelace|hunter2/);
	});

	it("keeps notes and user IDs out of the log when the database fails", async () => {
		await start(true);
		const added = await http()
			.post("/user-games")
			.set(KEY)
			.send({ externalServiceId: "1", status: "backlog" });
		const db = app.get<NodePgDatabase>(DRIZZLE);
		await db.execute(
			"ALTER TABLE user_games ADD CONSTRAINT e2e_fail CHECK (note IS NULL)",
		);
		try {
			await http()
				.patch(`/user-games/${added.body.id}`)
				.set(KEY)
				.send({ note: NOTE })
				.expect(500);
		} finally {
			await db.execute("ALTER TABLE user_games DROP CONSTRAINT e2e_fail");
			await db.execute(`DELETE FROM user_games WHERE user_id = '${USER}'`);
		}

		expect.soft(lines.join("\n")).not.toContain(NOTE);
		expect(lines.join("\n")).not.toContain(USER);
	});
});
