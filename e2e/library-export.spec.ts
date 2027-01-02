import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { expect, open, test } from "./fixtures";
import { fillLibrary, type TestGame } from "./library-data";

const GAMES: TestGame[] = [
	{
		name: "大神, Ōkami",
		note: '=1+1 "quoted"\nsecond line',
		days: 2,
		platforms: ["pc", "switch"],
	},
	{
		name: "Hades",
		status: "played",
		finishedAt: "2026-06-12T00:00:00.000Z",
		earlierFinishes: ["2019-08-03", null],
		days: 1,
	},
];

/** Presses a button and reads the file it saves. */
async function save(page: Page, button: string) {
	const downloading = page.waitForEvent("download");
	await page.getByRole("button", { name: button }).click();
	const download = await downloading;
	return {
		name: download.suggestedFilename(),
		text: readFileSync(await download.path(), "utf8"),
	};
}

test("saves a spreadsheet and a full copy", async ({ page }) => {
	await fillLibrary(GAMES);
	await open(page, "/my-games");
	await page.getByRole("link", { name: "Export" }).click();
	await expect(page).toHaveURL("/export");

	const answering = page.waitForResponse(
		(response) => response.request().method() === "POST",
	);
	const csv = await save(page, "Download CSV");
	const answer = await answering;
	expect(answer.headers()["cache-control"]).toBe("no-store");
	expect(answer.url()).not.toContain("user_");

	expect(csv.name).toMatch(/^backlogify-\d{4}-\d\d-\d\d\.csv$/);
	const lines = csv.text.split("\r\n");
	expect(lines).toHaveLength(4);
	expect(lines[0]).toMatch(/^\uFEFFName,Status,/);
	expect(lines[1]).toMatch(/^"大神, Ōkami",Backlog,,/);
	expect(lines[1]).toMatch(
		/"'=1\+1 ""quoted""\nsecond line",5000,"PC, Nintendo Switch",$/,
	);
	expect(lines[2]).toContain(",2026-06-12,");
	expect(lines[2]).toMatch(/,"2019-08-03, No date"$/);
	await expect(page.getByText("ready, with 2 games")).toBeVisible();

	const json = await save(page, "Download JSON");
	expect(json.name).toMatch(/\.json$/);
	const { version, games } = JSON.parse(json.text);
	expect(version).toBe(1);
	expect(games).toHaveLength(2);
	expect(games[0].note).toBe(GAMES[0].note);
	expect(games[0].platforms).toEqual(["pc", "switch"]);
	expect(games[1].finishedAt).toBe("2026-06-12");
	expect(games[1].earlierFinishes).toEqual(["2019-08-03", null]);

	expect((await save(page, "Save again")).text).toBe(json.text);
});

test("is in the account menu", async ({ page }) => {
	await fillLibrary(GAMES);
	await open(page, "/games");
	await page.getByRole("button", { name: "Open user menu" }).click();
	await page.getByRole("button", { name: "Export your library" }).click();
	await expect(page).toHaveURL("/export");
});

test("saves nothing if the answer fails or is cut off", async ({ page }) => {
	await fillLibrary(GAMES);
	await open(page, "/export");
	let downloads = 0;
	page.on("download", () => downloads++);
	const failed = page.getByText("Nothing was downloaded");
	const isExport = (url: URL) => url.pathname.startsWith("/_serverFn/");

	await page.route(isExport, (route) => route.abort());
	await page.getByRole("button", { name: "Download CSV" }).click();
	await expect(failed).toBeVisible();

	await page.unroute(isExport);
	await page.route(isExport, async (route) => {
		const response = await route.fetch();
		const body = await response.text();
		await route.fulfill({
			response,
			body: body.slice(0, Math.floor(body.length * 0.7)),
		});
	});
	// The last message is still there at first, so wait for the new answer
	const cutOff = page.waitForResponse((response) =>
		isExport(new URL(response.url())),
	);
	await page.getByRole("button", { name: "Try again" }).click();
	await (await cutOff).finished();
	await expect(page.getByRole("button", { name: "Preparing…" })).toHaveCount(0);
	await expect(failed).toBeVisible();
	expect(downloads).toBe(0);

	await page.unroute(isExport);
	expect((await save(page, "Try again")).name).toMatch(/\.csv$/);
	await expect(failed).toHaveCount(0);
});

test("has nothing to offer an empty library", async ({ page }) => {
	await fillLibrary([]);
	await open(page, "/my-games");
	await expect(page.getByText("Nothing here yet")).toBeVisible();
	await expect(page.getByRole("link", { name: "Export" })).toHaveCount(0);

	await open(page, "/export");
	await expect(page.getByText("There is nothing to export yet")).toBeVisible();
	await expect(page.getByRole("button", { name: /^Download/ })).toHaveCount(0);
});

test.describe("on a phone", () => {
	test.use({
		viewport: { width: 360, height: 640 },
		hasTouch: true,
		isMobile: true,
	});

	test("saves more games than My Games can show", async ({ page }) => {
		await fillLibrary(
			Array.from({ length: 5200 }, (_, i) => ({
				name: `Game ${i}`,
				note: "x".repeat(500),
				days: i / 24,
			})),
		);
		await open(page, "/export");
		const json = await save(page, "Download JSON");
		const names = JSON.parse(json.text).games.map(
			({ name }: { name: string }) => name,
		);
		expect(new Set(names).size).toBe(5200);

		const sideways = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth,
		);
		expect(sideways).toBe(0);
	});
});
