import type { Page } from "@playwright/test";
import { expect, open, test } from "./fixtures";
import { fillLibrary, type TestGame } from "./library-data";

const GAMES: TestGame[] = [
	{ name: "Firewatch", hours: 5 },
	{ name: "Hollow Knight", hours: 37, days: 300 },
	{ name: "Undertow" },
	{ name: "Celeste", hours: 12, status: "playing" },
	{ name: "Portal", hours: 4, status: "played" },
];

const tile = (page: Page, name: string) =>
	page.getByRole("listitem").filter({ hasText: name });

test("adds up the backlog and says what it leaves out", async ({ page }) => {
	await fillLibrary(GAMES);
	await open(page, "/my-games");
	await expect(page.locator("body")).toContainText(
		"About 42 hours in your backlog, counting 2 of 3 games. The other one has no known time.",
	);
	await expect(tile(page, "Firewatch")).toContainText("5h");
	await expect(tile(page, "Undertow")).not.toContainText("to beat");

	// Finished games don't need one
	await open(page, "/my-games?status=all&view=list");
	await expect(tile(page, "Hollow Knight")).toContainText("37h");
	await expect(tile(page, "Portal").last()).not.toContainText("to beat");
});

test("doesn't mention hours when it has none", async ({ page }) => {
	await fillLibrary([{ name: "Undertow" }]);
	await open(page, "/my-games");
	await expect(tile(page, "Undertow")).toBeVisible();
	await expect(page.locator("body")).not.toContainText("hour");
});

test.describe("on a phone", () => {
	test.use({ viewport: { width: 360, height: 640 } });

	for (const view of ["grid", "list"]) {
		test(`fits the ${view}`, async ({ page }) => {
			await fillLibrary(GAMES);
			await open(page, `/my-games?view=${view}`);
			const hours = tile(page, "Hollow Knight").getByText("37h");
			await hours.scrollIntoViewIfNeeded();
			await expect(hours).toBeInViewport({ ratio: 1 });
			const sideways = await page.evaluate(
				() => document.documentElement.scrollWidth - window.innerWidth,
			);
			expect(sideways).toBe(0);
		});
	}
});
