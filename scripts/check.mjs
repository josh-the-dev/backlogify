// The full pre-deploy gate: everything CI checks, plus a smoke test of the
// real production builds. Run with `npm run check`; the pre-push hook runs it
// before anything reaches main. Database tests use a throwaway container, so
// the dev database is never touched. `npm run check -- --smoke` runs only the
// builds and the smoke test, and `npm run test:e2e` only the builds and the
// browser tests (e2e/), which use the same servers.
import { spawn, spawnSync } from "node:child_process";
import {
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { parseEnv } from "node:util";
import { describeRetriedTest, findRetriedTests } from "./retried-tests.mjs";
import { checkAccountDeletion, checkPages, SEED_SQL } from "./smoke/pages.mjs";

const SMOKE_ONLY = process.argv.includes("--smoke");
const BROWSER_ONLY = process.argv.includes("--browser");
const FULL_CHECK = !SMOKE_ONLY && !BROWSER_ONLY;
const ROOT = resolve(import.meta.dirname, "..");
const BACKEND = join(ROOT, "apps/backend");
const FRONTEND = join(ROOT, "apps/frontend");
const CONTAINER = `backlogify-check-${process.pid}`;
const DB_PORT = 55433;
const API_PORT = 3101;
const WEB_PORT = 3100;
const WEB = `http://localhost:${WEB_PORT}`;
const WEBHOOK_SECRET = Buffer.from("smoke-test-webhook-secret").toString(
	"base64",
);
const dbEnv = {
	DATABASE_URL: `postgresql://postgres:postgres@localhost:${DB_PORT}/backlogify_test`,
};

// Clerk's keys, from the environment in CI and the frontend's .env locally
const envFile = join(FRONTEND, ".env");
const settings = {
	...(existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {}),
	...process.env,
};
const clerkKeys = {
	CLERK_PUBLISHABLE_KEY: settings.VITE_CLERK_PUBLISHABLE_KEY,
	CLERK_SECRET_KEY: settings.CLERK_SECRET_KEY,
};

const servers = [];
let failed = false;

// Production runs the major version in package.json
const { engines } = JSON.parse(
	readFileSync(join(ROOT, "package.json"), "utf8"),
);
const nodeMatches =
	process.versions.node.split(".")[0] === engines.node.split(".")[0];

function run(name, command, { cwd = ROOT, env = {} } = {}) {
	const start = Date.now();
	return new Promise((done) => {
		const child = spawn(command, {
			cwd,
			shell: true,
			env: { ...process.env, ...env },
		});
		let output = "";
		child.stdout.on("data", (chunk) => (output += chunk));
		child.stderr.on("data", (chunk) => (output += chunk));
		child.on("close", (code) => {
			report(name, code === 0, start, output);
			done(code === 0);
		});
	});
}

function report(name, ok, start, output = "") {
	const seconds = ((Date.now() - start) / 1000).toFixed(1);
	console.log(`${ok ? "PASS" : "FAIL"}  ${name} (${seconds}s)`);
	if (!ok) {
		failed = true;
		console.log(output.trim().split("\n").slice(-60).join("\n"));
	}
}

function docker(...args) {
	return spawnSync("docker", args, { cwd: ROOT, encoding: "utf8" });
}

async function databaseTests() {
	for (let i = 0; ; i++) {
		// Over TCP: the image's init phase only listens on the unix socket
		const ready = docker(
			"exec",
			CONTAINER,
			"pg_isready",
			"-h",
			"127.0.0.1",
			"-U",
			"postgres",
		);
		if (ready.status === 0) break;
		if (i === 30)
			return report("database start", false, Date.now(), ready.stderr);
		await sleep(1000);
	}
	const options = { cwd: BACKEND, env: { ...dbEnv, API_KEY: "e2e-test-key" } };
	const migrated = await run(
		"database migrations",
		"npx drizzle-kit migrate",
		options,
	);
	if (migrated && FULL_CHECK) {
		await run("backend e2e tests", "npm run test:e2e", options);
	}
}

// The backend refuses to start without API_KEY, and rejects a frontend whose
// key differs
function composeConfig() {
	const start = Date.now();
	const { status, stdout, stderr } = docker(
		"compose",
		"config",
		"--format",
		"json",
	);
	if (status !== 0)
		return report("docker compose config", false, start, stderr);
	const { backend, frontend } = JSON.parse(stdout).services;
	const key = backend.environment.API_KEY;
	const ok = Boolean(key) && key === frontend.environment.API_KEY;
	report(
		"docker compose config",
		ok,
		start,
		"backend and frontend need the same API_KEY",
	);
}

function serverFunctionIds(dir) {
	return readdirSync(dir, { recursive: true })
		.filter((file) => file.endsWith(".js"))
		.flatMap((file) => [
			...readFileSync(join(dir, file), "utf8").matchAll(
				/["`]([a-f0-9]{64})["`]/g,
			),
		])
		.map((match) => match[1]);
}

function serve(args, cwd, env) {
	const child = spawn(process.execPath, args, {
		cwd,
		env: { ...process.env, NODE_ENV: "production", ...env },
	});
	const server = { child, output: "" };
	child.stdout.on("data", (chunk) => (server.output += chunk));
	child.stderr.on("data", (chunk) => (server.output += chunk));
	servers.push(server);
}

const get = (url, init) =>
	fetch(url, {
		redirect: "manual",
		signal: AbortSignal.timeout(15_000),
		...init,
	});

function serverLogs() {
	return servers.map((server) => server.output.slice(-3000)).join("\n");
}

/** Serves both production builds, with test data. Resolves to whether it worked. */
async function startServers() {
	const start = Date.now();
	// Piped in, as it is too long for a command line on Windows
	const psql = ["psql", "-U", "postgres", "-d", "backlogify_test"];
	const seeded = spawnSync(
		"docker",
		["exec", "-i", CONTAINER, ...psql, "-v", "ON_ERROR_STOP=1"],
		{ encoding: "utf8", input: SEED_SQL },
	);
	if (seeded.status !== 0) {
		report("test data", false, start, seeded.stderr);
		return false;
	}

	try {
		// Anything already on these ports would be tested instead of our builds
		for (const port of [API_PORT, WEB_PORT]) {
			const taken = await get(`http://localhost:${port}`).then(
				() => true,
				() => false,
			);
			if (taken) throw new Error(`port ${port} is already in use`);
		}

		const env = { API_KEY: "smoke-test-key", ...clerkKeys };
		const fakeRawg = pathToFileURL(join(ROOT, "scripts/smoke/fake-rawg.mjs"));
		serve(["--import", fakeRawg.href, "dist/main"], BACKEND, {
			...env,
			...dbEnv,
			PORT: API_PORT,
			RAWG_API_KEY: "fake",
			// Never the real keys, which the backend would read from its .env
			IGDB_CLIENT_ID: "fake",
			IGDB_CLIENT_SECRET: "fake",
			STEAM_API_KEY: "fake",
			CLERK_WEBHOOK_SIGNING_SECRET: `whsec_${WEBHOOK_SECRET}`,
		});
		serve(["--env-file-if-exists=.env", ".output/server/index.mjs"], FRONTEND, {
			...env,
			PORT: WEB_PORT,
			BACKEND_URL: `http://localhost:${API_PORT}`,
		});

		for (let i = 0; ; i++) {
			const up = await Promise.all([
				get(`http://localhost:${API_PORT}/health`).then((r) => r.ok),
				get(WEB).then((r) => r.ok),
			]).catch(() => [false]);
			if (up.every(Boolean)) break;
			if (i === 30) throw new Error("servers did not become healthy");
			await sleep(500);
		}
		return true;
	} catch (error) {
		report(
			"production servers",
			false,
			start,
			`${serverLogs()}\n${error.message}`,
		);
		return false;
	}
}

async function smokeTest() {
	const start = Date.now();
	const expect = (what, actual, wanted) => {
		if (actual !== wanted) {
			throw new Error(`${what}: expected ${wanted}, got ${actual}`);
		}
	};

	try {
		const noKey = await get(`http://localhost:${API_PORT}/games/popular`);
		expect("backend without an API key", noKey.status, 401);
		expect("signed-out /my-games", (await get(`${WEB}/my-games`)).status, 307);

		await checkPages(WEB, get, expect);
		await checkAccountDeletion(
			WEB,
			`http://localhost:${API_PORT}`,
			WEBHOOK_SECRET,
			get,
			expect,
		);

		// Every mutation is a POST server function. Signed out, each must get
		// as far as the auth check: this caught srvx aborting POST requests.
		const post = (id, origin, site) =>
			get(`${WEB}/_serverFn/${id}`, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-tsr-serverFn": "true",
					origin,
					"sec-fetch-site": site,
				},
				body: JSON.stringify({
					t: { t: 10, i: 0, p: { k: [], v: [] }, o: 0 },
					f: 63,
					m: [],
				}),
			});
		const ids = new Set(serverFunctionIds(join(FRONTEND, ".output/public")));
		let mutations = 0;
		for (const id of ids) {
			const response = await post(id, WEB, "same-origin");
			if (response.status === 405) continue; // a GET server function
			const body = await response.text();
			expect(
				"mutation reaches the auth check",
				body.includes("Unauthorized"),
				true,
			);
			const forged = await post(id, "https://evil.example", "cross-site");
			expect("cross-site mutation", forged.status, 403);
			mutations++;
		}
		expect("found mutations to test", mutations > 0, true);
		report("production smoke test", true, start);
	} catch (error) {
		report(
			"production smoke test",
			false,
			start,
			`${serverLogs()}\n${error.message}`,
		);
	}
}

// Signs a test user in, so it must never run against the real Clerk instance.
// playwright.config.ts checks the keys.
async function browserTests() {
	const dir = mkdtempSync(join(tmpdir(), "backlogify-e2e-"));
	const reportFile = join(dir, "report.json");
	try {
		const passed = await run("browser tests", "npx playwright test", {
			env: {
				...clerkKeys,
				E2E_BASE_URL: WEB,
				E2E_DATABASE_URL: dbEnv.DATABASE_URL,
				E2E_REPORT: reportFile,
			},
		});
		// A failed run has already printed everything
		if (!passed) return;
		for (const retried of findRetriedTests(reportFile)) {
			console.log(describeRetriedTest(retried, process.env.GITHUB_ACTIONS));
		}
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

function cleanUp() {
	for (const { child } of servers) child.kill();
	docker("rm", "-f", CONTAINER);
}

const started = docker(
	"run",
	"-d",
	"--rm",
	"--name",
	CONTAINER,
	"-e",
	"POSTGRES_PASSWORD=postgres",
	"-e",
	"POSTGRES_DB=backlogify_test",
	"-p",
	`${DB_PORT}:5432`,
	"postgres:17-alpine",
);
if (started.status !== 0) {
	console.error(
		`Could not start the test database. Is Docker running?\n${started.stderr ?? started.error}`,
	);
	process.exit(1);
}
process.on("SIGINT", () => {
	cleanUp();
	process.exit(130);
});

try {
	if (FULL_CHECK) composeConfig();
	// The builds below read this package's output, so it goes first
	if (await run("shared types build", "npm run build -w @backlogify/types")) {
		const checks = () => [
			run("lint", "npm run lint"),
			run("backend typecheck", "npx tsc --noEmit", { cwd: BACKEND }),
			run("frontend typecheck", "npx tsc --noEmit", { cwd: FRONTEND }),
			run("browser tests typecheck", "npx tsc -p e2e"),
			run(
				"production dependency audit",
				"npm audit --omit=dev --audit-level=high",
			),
		];
		const unitTests = () => [
			run("shared types unit tests", "npm test -w @backlogify/types"),
			run("backend unit tests", "npm test", { cwd: BACKEND }),
			run("frontend unit tests", "npm test", { cwd: FRONTEND }),
		];
		if (FULL_CHECK) await Promise.all(checks());
		await Promise.all([
			...(FULL_CHECK ? unitTests() : []),
			run("backend build", "npx nest build", { cwd: BACKEND }),
			run("frontend build", "npm run build", { cwd: FRONTEND }),
			databaseTests(),
		]);
		if (!failed && (await startServers())) {
			if (!SMOKE_ONLY) await browserTests();
			if (!BROWSER_ONLY) await smokeTest();
		}
	}
} finally {
	cleanUp();
}

if (!nodeMatches) {
	console.warn(
		`\nWARNING: this ran on Node ${process.versions.node}, but production uses ${engines.node}.`,
	);
}
console.log(failed ? "\nNot safe to deploy." : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
