import type { Page } from "@playwright/test";
import { expect, open, test } from "./fixtures";
import { fillLibrary, type TestGame } from "./library-data";

const SORTED: TestGame[] = [
	{ name: "Firewatch", tags: ["story-rich"], days: 800 },
	{ name: "Her Story", tags: ["story-rich", "detective"], days: 10 },
	{ name: "Silent Hill", tags: ["horror"], days: 20 },
	{ name: "Outlast", tags: ["horror"], status: "played" },
];

const upNext = (page: Page) => page.getByRole("region", { name: "Up next" });
const dialog = (page: Page) => page.getByRole("dialog");
const button = (page: Page, name: string | RegExp) =>
	dialog(page).getByRole("button", { name });
const pick = (page: Page) => dialog(page).getByRole("heading", { level: 3 });
const openPicker = (page: Page) =>
	upNext(page).getByRole("button", { name: "Pick for me" }).click();

test("picks a game for a mood and pins it", async ({ page }) => {
	await fillLibrary(SORTED);
	await open(page, "/my-games");
	await openPicker(page);

	// Finished games don't count
	await expect(button(page, /^Something scary/)).toHaveText("Something scary1");
	await button(page, /^Something scary/).click();
	await expect(pick(page)).toHaveText("Silent Hill");
	await expect(dialog(page)).toContainText("Tagged on RAWG: horror.");
	await expect(dialog(page)).toContainText("In your backlog for 20 days.");
	// It's the only one
	await expect(button(page, "Another one")).toHaveCount(0);

	// Another one goes back and forth between the two that fit
	await button(page, /^A good story/).click();
	const first = (await pick(page).textContent()) ?? "";
	const second = first === "Firewatch" ? "Her Story" : "Firewatch";
	await button(page, "Another one").click();
	await expect(pick(page)).toHaveText(second);
	await button(page, "Another one").click();
	await expect(pick(page)).toHaveText(first);

	await button(page, "Play it next").click();
	await expect(dialog(page)).toHaveCount(0);
	await expect(upNext(page).getByRole("heading")).toHaveText(first);
	await page.reload();
	await expect(upNext(page).getByRole("heading")).toHaveText(first);
});

test("says which game it replaces", async ({ page }) => {
	await fillLibrary([
		{ name: "Hades", tags: ["story-rich"], pinned: true },
		{ name: "Celeste", tags: ["story-rich"] },
	]);
	await open(page, "/my-games");
	await openPicker(page);

	// Never the game that is already next
	await button(page, "Surprise me").click();
	await expect(pick(page)).toHaveText("Celeste");
	await expect(dialog(page)).toContainText(
		"Takes the Up next spot from Hades, which stays in your library.",
	);
	await button(page, "Play it next").click();
	await expect(upNext(page).getByRole("heading")).toHaveText("Celeste");
	// Hades is the only one left to pick
	await openPicker(page);
	await button(page, "Surprise me").click();
	await expect(pick(page)).toHaveText("Hades");
});

test("offers something else when nothing fits", async ({ page }) => {
	await fillLibrary(SORTED);
	await open(page, "/my-games");
	await openPicker(page);
	await button(page, /^Make me laugh/).click();
	await expect(dialog(page)).toContainText(
		"Nothing in your backlog fits that.",
	);
	await expect(button(page, "Play it next")).toHaveCount(0);
	await button(page, "Surprise me").click();
	await expect(pick(page)).toBeVisible();
});

test("sorts games it hasn't seen while you wait", async ({ page }) => {
	await fillLibrary([{ name: "Baba Is You" }, { name: "Tetris" }]);
	await open(page, "/my-games");
	await openPicker(page);
	await expect(button(page, /^Make me think/)).toHaveText("Make me think2");
	await expect(dialog(page)).not.toContainText("sorting");
});

test("keeps to the time there is", async ({ page }) => {
	await fillLibrary([
		{ name: "Firewatch", tags: ["story-rich"], hours: 5 },
		{ name: "Disco Elysium", tags: ["story-rich"], hours: 41 },
		{ name: "Her Story", tags: ["story-rich"] },
	]);
	await open(page, "/my-games");
	await openPicker(page);
	await expect(button(page, /^A good story/)).toHaveText("A good story3");
	await button(page, "Up to 10h").click();
	await expect(button(page, /^A good story/)).toHaveText("A good story1");
	await expect(dialog(page)).toContainText("1 game has no known time");
	await button(page, /^A good story/).click();
	await expect(pick(page)).toHaveText("Firewatch");
	await expect(dialog(page)).toContainText("About 5 hours, with some extras.");
});

test("isn't offered without a choice", async ({ page }) => {
	await fillLibrary([{ name: "Celeste" }, { name: "Doom", status: "playing" }]);
	await open(page, "/my-games");
	await expect(upNext(page)).toBeVisible();
	await expect(page.getByRole("button", { name: "Pick for me" })).toHaveCount(
		0,
	);
});

test.describe("on a phone", () => {
	test.use({ viewport: { width: 360, height: 640 } });

	test("fits the screen", async ({ page }) => {
		await fillLibrary(SORTED.map((game) => ({ ...game, hours: 5 })));
		await open(page, "/my-games");
		await openPicker(page);
		await button(page, "Up to 10h").click();
		await button(page, /^A good story/).click();
		// Without having to scroll to it
		await expect(button(page, "Play it next")).toBeInViewport({ ratio: 1 });
		const sideways = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth,
		);
		expect(sideways).toBe(0);
		const box = await dialog(page).boundingBox();
		expect(box?.height).toBeLessThanOrEqual(640);
	});
});
