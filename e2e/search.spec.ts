import { OUTAGE_SEARCH } from "../scripts/smoke/fake-rawg.mjs";
import { expect, open, test } from "./fixtures";

test("finds a game and opens its page", async ({ page }) => {
	await open(page, "/games");
	await page.getByPlaceholder("Search for a game...").fill("grand theft");

	await expect(page).toHaveURL(/\?query=grand/);
	await expect(
		page.getByRole("heading", { name: /Results for .grand theft./ }),
	).toBeVisible();
	await expect(page.getByText("1 game", { exact: true })).toBeVisible();

	await page.getByRole("link", { name: /Grand Theft/ }).click();
	await expect(page).toHaveURL(/\/games\/3498$/);
	await expect(
		page.getByRole("heading", { level: 1, name: /Grand Theft/ }),
	).toBeVisible();
});

test("says when nothing matches", async ({ page }) => {
	await open(page, "/games?query=nothing-like-this");
	await expect(page.getByText(/No games found/)).toBeVisible();
});

test("offers a retry when search is down", async ({ page }) => {
	await open(page, `/games?query=${OUTAGE_SEARCH}`);
	// Shown once the browser's own retries have failed
	await expect(page.getByRole("button", { name: "Try again" })).toBeVisible({
		timeout: 20_000,
	});
});
