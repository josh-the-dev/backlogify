import { createHmac } from "node:crypto";
import type { ExecutionContext, INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { inArray, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import request from "supertest";
import { deleteAccount } from "../src/accounts/deleted-accounts";
import { findOrphanedAccounts } from "../src/accounts/orphaned-accounts";
import { AppModule } from "../src/app.module";
import { ClerkAuthGuard } from "../src/auth";
import {
	deletedUsers,
	DRIZZLE,
	sharedYears,
	userGames,
	userProfiles,
} from "../src/database";
import * as schema from "../src/database/schema";
import { RawgService } from "../src/rawg/rawg.service";
import { fakeRawg } from "./fake-rawg";

const KEY = { "x-api-key": "e2e-test-key" };
const SECRET = Buffer.from("e2e-webhook-secret-of-32-bytes!!").toString(
	"base64",
);
const LEAVER = "e2e-leaver";
const STAYER = "e2e-stayer";
const LONG_GONE = "e2e-long-gone";
const USERS = [LEAVER, STAYER, LONG_GONE];

const deletion = (id: string) => ({
	type: "user.deleted",
	object: "event",
	data: { id, object: "user", deleted: true },
});

/** The headers and body of an event, signed the way Clerk's sender does. */
function signed(event: object, secret = SECRET, sentAt = Date.now()) {
	const body = JSON.stringify(event);
	const timestamp = String(Math.floor(sentAt / 1000));
	const signature = createHmac("sha256", Buffer.from(secret, "base64"))
		.update(`msg_e2e.${timestamp}.${body}`)
		.digest("base64");
	return {
		body,
		headers: {
			"content-type": "application/json",
			"svix-id": "msg_e2e",
			"svix-timestamp": timestamp,
			"svix-signature": `v1,${signature}`,
		},
	};
}

describe("Deleted accounts (e2e)", () => {
	let app: INestApplication;
	let db: NodePgDatabase<typeof schema>;

	const clear = async () => {
		await db.delete(userGames).where(inArray(userGames.userId, USERS));
		await db.delete(userProfiles).where(inArray(userProfiles.userId, USERS));
		await db.delete(sharedYears).where(inArray(sharedYears.userId, USERS));
		await db.delete(deletedUsers).where(inArray(deletedUsers.userId, USERS));
	};
	const start = async (secret: string) => {
		vi.stubEnv("CLERK_WEBHOOK_SIGNING_SECRET", secret);
		const module = await Test.createTestingModule({ imports: [AppModule] })
			// Whoever the test says is signed in
			.overrideGuard(ClerkAuthGuard)
			.useValue({
				canActivate: (ctx: ExecutionContext) => {
					const req = ctx.switchToHttp().getRequest();
					req.userId = req.headers["x-test-user"];
					return true;
				},
			})
			.overrideProvider(RawgService)
			.useValue(fakeRawg)
			.compile();
		app = module.createNestApplication({ rawBody: true, logger: false });
		await app.init();
		db = app.get(DRIZZLE);
	};
	const send = ({ headers, body }: ReturnType<typeof signed>) =>
		request(app.getHttpServer())
			.post("/webhooks/clerk")
			.set(headers)
			.send(body);
	const backlogStatus = async (username: string) =>
		(
			await request(app.getHttpServer())
				.get(`/profiles/${username}/backlog`)
				.set(KEY)
		).status;
	const sharers = async () =>
		(
			await db
				.select({ userId: sharedYears.userId })
				.from(sharedYears)
				.where(inArray(sharedYears.userId, USERS))
				.orderBy(sharedYears.userId)
		).map(({ userId }) => userId);
	const add = (userId: string) =>
		request(app.getHttpServer())
			.post("/user-games")
			.set({ ...KEY, "x-test-user": userId })
			.send({ externalServiceId: "2", status: "backlog" });
	const owners = async () =>
		(
			await db
				.select({ userId: userGames.userId })
				.from(userGames)
				.where(inArray(userGames.userId, USERS))
				.orderBy(userGames.userId)
		).map(({ userId }) => userId);

	beforeEach(async () => {
		await start(`whsec_${SECRET}`);
		await clear();
		for (const userId of [LEAVER, STAYER]) {
			await db
				.insert(userProfiles)
				.values({ userId, username: userId, isPublic: true });
			await db.insert(userGames).values({
				userId,
				externalServiceId: "1",
				name: "Hades",
				earlierFinishes: ["2020-01-02"],
			});
			await db.insert(sharedYears).values({ userId, year: 2026 });
		}
	});

	afterEach(async () => {
		await clear();
		await app.close();
		vi.unstubAllEnvs();
	});

	it("removes the public page and everything saved, for that user only", async () => {
		expect(await backlogStatus(LEAVER)).toBe(200);

		await send(signed(deletion(LEAVER))).expect(204);

		expect(await backlogStatus(LEAVER)).toBe(404);
		expect(await owners()).toEqual([STAYER]);
		expect(await sharers()).toEqual([STAYER]);
		expect(await backlogStatus(STAYER)).toBe(200);
	});

	it("accepts the same event again, and one for a user we never saw", async () => {
		await send(signed(deletion(LEAVER))).expect(204);
		await send(signed(deletion(LEAVER))).expect(204);
		await send(signed(deletion(LONG_GONE))).expect(204);

		expect(await owners()).toEqual([STAYER]);
	});

	it("ignores other events", async () => {
		const event = { ...deletion(LEAVER), type: "user.updated" };
		await send(signed(event)).expect(204);

		expect(await owners()).toEqual([LEAVER, STAYER]);
	});

	const other = Buffer.from("some-other-secret-of-32-bytes!!!");
	it.each([
		[
			"signed with another key",
			signed(deletion(LEAVER), other.toString("base64")),
		],
		["signed an hour ago", signed(deletion(LEAVER), SECRET, Date.now() - 36e5)],
		[
			"changed after it was signed",
			{ ...signed(deletion(STAYER)), body: JSON.stringify(deletion(LEAVER)) },
		],
		[
			"unsigned, even with the API key",
			{
				body: JSON.stringify(deletion(LEAVER)),
				headers: { "content-type": "application/json", ...KEY } as never,
			},
		],
	])("refuses an event %s", async (_, event) => {
		await send(event).expect(400);

		expect(await owners()).toEqual([LEAVER, STAYER]);
	});

	it("asks for a retry when the delete fails, and removes nothing", async () => {
		await db.execute(sql`ALTER TABLE user_profiles RENAME TO user_profiles_x`);
		try {
			await send(signed(deletion(LEAVER))).expect(500);
		} finally {
			await db.execute(
				sql`ALTER TABLE user_profiles_x RENAME TO user_profiles`,
			);
		}
		expect(await owners()).toEqual([LEAVER, STAYER]);

		await send(signed(deletion(LEAVER))).expect(204);
		expect(await owners()).toEqual([STAYER]);
	});

	it("asks for a retry when no signing secret is set", async () => {
		await app.close();
		await start("");

		await send(signed(deletion(LEAVER))).expect(503);
	});

	it("isn't rate limited", async () => {
		const junk = { body: "{}", headers: {} as never };
		for (let i = 0; i < 101; i++) await send(junk).expect(400);

		await send(signed(deletion(LEAVER))).expect(204);
	});

	describe("while the old session still works", () => {
		it("saves no new game, profile or shared year", async () => {
			await send(signed(deletion(LEAVER))).expect(204);

			await add(LEAVER).expect(401);
			await request(app.getHttpServer())
				.put("/profiles/me")
				.set({ ...KEY, "x-test-user": LEAVER })
				.send({ username: LEAVER, isPublic: true })
				.expect(401);
			await request(app.getHttpServer())
				.put("/profiles/me/years/2026")
				.set({ ...KEY, "x-test-user": LEAVER })
				.expect(401);
			expect(await sharers()).toEqual([STAYER]);

			expect(await owners()).toEqual([STAYER]);
			expect(await backlogStatus(LEAVER)).toBe(404);
			await add(STAYER).expect(201);
		});

		it("catches games being added at the same moment", async () => {
			for (let i = 0; i < 20; i++) {
				await db
					.delete(deletedUsers)
					.where(inArray(deletedUsers.userId, [LEAVER]));
				await Promise.all([
					add(LEAVER),
					deleteAccount(db, LEAVER),
					add(LEAVER),
				]);
				expect(await owners()).toEqual([STAYER]);
			}
		});
	});

	it("forgets deleted users after a day", async () => {
		await db.insert(deletedUsers).values({
			userId: LONG_GONE,
			deletedAt: new Date(Date.now() - 3 * 24 * 36e5),
		});

		await send(signed(deletion(LEAVER))).expect(204);

		const kept = await db
			.select({ userId: deletedUsers.userId })
			.from(deletedUsers)
			.where(inArray(deletedUsers.userId, USERS));
		expect(kept).toEqual([{ userId: LEAVER }]);
	});

	describe("accounts deleted before the webhook existed", () => {
		it("are the ones Clerk no longer knows", async () => {
			const { userIds, totals } = await findOrphanedAccounts(db, async (ids) =>
				ids.filter((id) => id !== LEAVER),
			);

			expect(userIds).toEqual([LEAVER]);
			expect(totals).toMatchObject({
				deletedAccounts: 1,
				theirGames: 1,
				theirProfiles: 1,
				theirPublicPages: 1,
				theirSharedYears: 1,
			});
		});

		it("aren't guessed at when Clerk fails or knows nobody", async () => {
			await expect(
				findOrphanedAccounts(db, async () => Promise.reject(new Error("down"))),
			).rejects.toThrow("down");
			await expect(findOrphanedAccounts(db, async () => [])).rejects.toThrow(
				"right key",
			);
		});
	});
});
