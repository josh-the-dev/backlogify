// @vitest-environment node
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start/server-only", () => ({}));
vi.mock("./client-ip", () => ({ getClientIp: () => undefined }));

// For about a minute after a deploy, the backend can be the previous version.
// This is what Nest answers for a route it doesn't have.
const notFound = (url = "") =>
	JSON.stringify({ statusCode: 404, message: `Cannot GET ${url}` });

let server: Server;
let api: typeof import("./backend-api");

beforeAll(async () => {
	server = createServer(({ url }, response) => {
		response.statusCode = url === "/broken" ? 500 : 404;
		response.setHeader("Content-Type", "application/json");
		response.end(notFound(url));
	});
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
	const { port } = server.address() as AddressInfo;
	vi.stubEnv("BACKEND_URL", `http://127.0.0.1:${port}`);
	api = await import("./backend-api");
});
afterAll(() => {
	server.close();
	vi.unstubAllEnvs();
});

it("treats a route the old backend doesn't have as missing", async () => {
	const answer = api.nullIfMissing(api.backendApi("profiles/me/years").json());

	await expect(answer).resolves.toBeNull();
});

it("still fails when the backend is broken", async () => {
	await expect(
		api.nullIfMissing(api.backendApi("broken").json()),
	).rejects.toThrow("Backend request failed (500)");
});
