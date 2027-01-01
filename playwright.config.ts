import { defineConfig, devices } from "@playwright/test";

// Run with `npm run test:e2e`, which builds and serves the real app with a
// throwaway database and a fake RAWG (see scripts/check.mjs)
const { CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, E2E_BASE_URL, E2E_REPORT } =
	process.env;

if (!E2E_BASE_URL) throw new Error("Run these with `npm run test:e2e`");

// The tests sign a user in, which must never happen on the real instance
if (
	!CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_") ||
	!CLERK_SECRET_KEY?.startsWith("sk_test_")
) {
	throw new Error(
		"Browser tests need the keys of Clerk's development instance",
	);
}

const chrome = devices["Desktop Chrome"];

export default defineConfig({
	testDir: "./e2e",
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	reporter: [
		["list"],
		...(process.env.CI ? [["github"] as const] : []),
		// check.mjs reads it to find tests that only passed on a retry
		...(E2E_REPORT ? [["json", { outputFile: E2E_REPORT }] as const] : []),
	],
	use: {
		baseURL: E2E_BASE_URL,
		// Traces hold the test user's session, and CI output is public
		trace: process.env.CI ? "off" : "retain-on-failure",
	},
	projects: [
		{ name: "setup", testMatch: "sign-in.setup.ts" },
		{
			name: "signed out",
			testIgnore: ["sign-in.setup.ts", "library*.spec.ts"],
			use: chrome,
		},
		{
			name: "signed in",
			testMatch: "library*.spec.ts",
			dependencies: ["setup"],
			// They all share one user's library
			fullyParallel: false,
			workers: 1,
			use: { ...chrome, storageState: "e2e/.auth/user.json" },
		},
	],
});
