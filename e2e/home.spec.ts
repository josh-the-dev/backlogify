import type { Page } from "@playwright/test";
import { expect, open, test } from "./fixtures";

/** Opens the page with its games' times, which the first visit only asks for. */
async function openWithTimes(page: Page) {
	await expect(async () => {
		await open(page, "/");
		await expect(page.getByText("hours deep")).toBeVisible({ timeout: 1000 });
	}).toPass();
}

test("the pile picks a game that fits, by keyboard", async ({ page }) => {
	await openWithTimes(page);
	const cases = page.getByRole("list", { name: "An example pile of games" });
	await expect(cases.getByRole("listitem")).toHaveCount(6);
	await expect(page.getByText("Hollow Knight. About 37 hours")).toBeVisible();

	const limit = page.getByRole("button", { name: "Up to 25h" });
	await limit.focus();
	await page.keyboard.press("Enter");
	await expect(limit).toHaveAttribute("aria-pressed", "true");
	await expect(page.getByText("2 games fit.")).toBeVisible();

	await page.getByRole("button", { name: "Pick for me" }).focus();
	await page.keyboard.press("Enter");
	await expect(
		page.getByText(/^(Portal 2|007 First Light)\. About/),
	).toBeVisible();
});

test("keeps the piles still for people who prefer less motion", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await open(page, "/");
	const last = page.locator(".stack-case-out");
	expect(
		await last.evaluate((node) => getComputedStyle(node).animationName),
	).toBe("none");
	const moving = await page
		.locator(".pile-case")
		.first()
		.evaluate((node) => getComputedStyle(node).transitionProperty);
	expect(moving).not.toContain("transform");
});

test("offers a way in, and a way to look around", async ({ page }) => {
	await open(page, "/");
	await expect(
		page.getByRole("link", { name: "Import from Steam" }),
	).toHaveCount(2);
	await page.getByRole("link", { name: "Browse games" }).click();
	await expect(page).toHaveURL("/games");
});

test.describe("on a narrow phone", () => {
	test.use({ viewport: { width: 360, height: 780 } });

	test("keeps the example's name in whole words", async ({ page }) => {
		await openWithTimes(page);
		const name = page
			.getByRole("region", { name: "Up next" })
			.getByRole("heading", { name: "Hollow Knight" });
		// Two words, so more than two lines would mean one was split
		const lines = await name.evaluate(
			(node) =>
				node.getBoundingClientRect().height /
				Number.parseFloat(getComputedStyle(node).lineHeight),
		);
		expect(Math.round(lines)).toBeLessThanOrEqual(2);
	});

	for (const path of [
		"/",
		"/games",
		"/games/3498",
		"/u/shelf",
		"/u/hermit/2026",
		"/privacy",
		"/sign-in",
		"/no-such-page",
	]) {
		test(`${path} fits the screen`, async ({ page }) => {
			await open(page, path);
			const width = await page.evaluate(
				() => document.documentElement.scrollWidth,
			);
			expect(width).toBe(360);
		});
	}
});
