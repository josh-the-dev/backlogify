import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { RawgService } from "../src/rawg/rawg.service";

const TEST_API_KEY = "e2e-test-key";

describe("Rate limiting (e2e)", () => {
	let app: INestApplication;

	beforeEach(async () => {
		// A fresh app per test, so counts never carry over
		const moduleFixture = await Test.createTestingModule({
			imports: [AppModule],
		})
			.overrideProvider(RawgService)
			.useValue({
				getPopularGames: vi.fn().mockResolvedValue({ results: [] }),
			})
			.compile();

		app = moduleFixture.createNestApplication();
		await app.init();
	});

	afterEach(async () => {
		await app.close();
	});

	async function remaining(headers: Record<string, string>) {
		const res = await request(app.getHttpServer())
			.get("/games/popular")
			.set(headers);
		return Number(res.headers["x-ratelimit-remaining"]);
	}

	it("counts each visitor the frontend forwards separately", async () => {
		const alice = { "x-api-key": TEST_API_KEY, "x-client-ip": "203.0.113.1" };
		const bob = { "x-api-key": TEST_API_KEY, "x-client-ip": "203.0.113.2" };

		expect(await remaining(alice)).toBe(99);
		expect(await remaining(alice)).toBe(98);
		expect(await remaining(bob)).toBe(99);
	});

	// The backend has a public URL, so anyone can send this header. The guard
	// runs before the API key check, so rejected requests still count
	it("ignores a forwarded IP without the right API key", async () => {
		const statuses: number[] = [];
		for (let i = 0; i < 101; i++) {
			const res = await request(app.getHttpServer())
				.get("/games/popular")
				.set({ "x-api-key": "wrong", "x-client-ip": `203.0.113.${i}` });
			statuses.push(res.status);
		}

		expect(statuses.slice(0, 100).every((status) => status === 401)).toBe(true);
		expect(statuses[100]).toBe(429);
	});

	it("ignores a forwarded value that isn't an IP address", async () => {
		const headers = { "x-api-key": TEST_API_KEY };

		expect(await remaining({ ...headers, "x-client-ip": "a" })).toBe(99);
		expect(await remaining({ ...headers, "x-client-ip": "b" })).toBe(98);
	});
});
