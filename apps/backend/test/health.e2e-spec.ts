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

	// The path is set in the Railway dashboard, and a deploy only goes live
	// once it answers 2xx without credentials
	it("answers 200 at the path Railway health-checks", async () => {
		const res = await request(app.getHttpServer()).get("/health");

		expect(res.status).toBe(200);
		expect(res.body.status).toBe("ok");
	});
});
