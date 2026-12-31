import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../src/app.module";

describe("Health (e2e)", () => {
	let app: INestApplication;

	beforeAll(async () => {
		const moduleFixture = await Test.createTestingModule({
			imports: [AppModule],
		}).compile();

		app = moduleFixture.createNestApplication();
		await app.init();
	});

	afterAll(async () => {
		await app.close();
	});

	// Railway only accepts a 2xx without credentials
	it("answers 200 at the path Railway health-checks", async () => {
		const config = readFileSync(resolve(__dirname, "../railway.toml"), "utf8");
		const path = /^healthcheckPath = "(.+)"$/m.exec(config)?.[1];

		const res = await request(app.getHttpServer()).get(path ?? "");

		expect(res.status).toBe(200);
		expect(res.body.status).toBe("ok");
	});
});
