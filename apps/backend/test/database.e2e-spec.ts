import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Client, Pool } from "pg";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { DRIZZLE } from "../src/database";

describe("Database connections (e2e)", () => {
	let app: INestApplication;
	let pool: Pool;

	beforeEach(async () => {
		const moduleFixture = await Test.createTestingModule({
			imports: [AppModule],
		}).compile();

		app = moduleFixture.createNestApplication();
		await app.init();
		pool = app.get<NodePgDatabase & { $client: Pool }>(DRIZZLE).$client;
	});

	it("survives the database dropping an idle connection", async () => {
		const { rows } = await pool.query("SELECT pg_backend_pid() AS pid");
		const removed = new Promise((resolve) => pool.once("remove", resolve));

		const admin = new Client({ connectionString: process.env.DATABASE_URL });
		await admin.connect();
		await admin.query("SELECT pg_terminate_backend($1)", [rows[0].pid]);
		await admin.end();
		// With no error listener on the pool, this throws an uncaught exception
		await removed;

		const res = await request(app.getHttpServer()).get("/health");
		expect(res.status).toBe(200);

		await app.close();
	});

	it("closes its connections on shutdown", async () => {
		await pool.query("SELECT 1");

		await app.close();

		expect(pool.ended).toBe(true);
		expect(pool.totalCount).toBe(0);
	});
});
