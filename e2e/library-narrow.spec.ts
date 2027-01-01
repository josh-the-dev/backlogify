import { expect, open, test } from "./fixtures";
import { fillLibrary } from "./library-data";

test.use({ viewport: { width: 360, height: 780 } });

const LONG = "A Game With a Very Long Name: The Definitive Anniversary Edition";

test.beforeEach(() =>
	fillLibrary([
		{ name: LONG, pinned: true },
		{ name: `${LONG} 2`, status: "playing" },
		{ name: `${LONG} 3`, status: "played", finishedAt: "2026-03-08" },
		{ name: `${LONG} 4`, status: "played" },
	]),
);

test("every page fits a narrow phone", async ({ page }) => {
	for (const path of [
		"/my-games",
		"/my-games?view=list",
		"/my-games/platforms",
		"/year-in-review/2026",
		"/import/steam",
		"/export",
	]) {
		await open(page, path);
		const width = await page.evaluate(
			() => document.documentElement.scrollWidth,
		);
		expect(width, path).toBe(360);
	}
});

test("the More menu leads to the rest", async ({ page }) => {
	await open(page, "/my-games");
	const more = page.getByRole("button", { name: "More" });
	const menuLink = page.getByRole("link", { name: "Export", exact: true });

	await more.focus();
	await page.keyboard.press("Enter");
	await expect(menuLink).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(menuLink).toBeHidden();
	await expect(more).toBeFocused();

	await more.click();
	await page.getByRole("button", { name: "Share", exact: true }).click();
	await expect(page.getByRole("dialog")).toBeVisible();
	await expect(menuLink).toBeHidden();
	await page.keyboard.press("Escape");

	await more.click();
	await menuLink.click();
	await expect(page).toHaveURL("/export");
	await page.getByRole("link", { name: "My Games" }).first().click();
	await expect(page).toHaveURL("/my-games");
});
