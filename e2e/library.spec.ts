import { GAME } from "../scripts/smoke/fake-rawg.mjs";
import { expect, open, test } from "./fixtures";

// The library starts empty: every run gets a new database
test("adds, finishes and removes a game", async ({ context, page }) => {
	await open(page, `/games/${GAME}`);
	await page.getByRole("button", { name: "Add to Backlog" }).click();
	const status = page.getByRole("combobox");
	await expect(status).toHaveText("Backlog");

	await page.getByRole("link", { name: "My Games" }).click();
	await expect(page.getByText("1 game in your library")).toBeVisible();
	await expect(
		page.getByRole("heading", { level: 3, name: /Grand Theft/ }),
	).toBeVisible();

	await status.click();
	await page.getByRole("option", { name: "Played" }).click();
	await expect(page.getByText(/^Finished \d+ \w+ \d{4}$/)).toBeVisible();
	await expect(status).toBeEnabled();

	// Saved, not just shown
	await open(page, "/my-games");
	await expect(status).toHaveText("Played");
	await expect(page.getByText(/^Finished \d+ \w+ \d{4}$/)).toBeVisible();

	// Removed in another tab, so this one's next change can't be saved
	const otherTab = await context.newPage();
	await open(otherTab, "/my-games");
	await otherTab.getByRole("button", { name: /^Remove Grand Theft/ }).click();
	await otherTab
		.getByRole("dialog")
		.getByRole("button", { name: "Remove" })
		.click();
	await expect(otherTab.getByText("Your library is empty")).toBeVisible();

	await status.click();
	await page.getByRole("option", { name: "Playing" }).click();
	await expect(page.getByText("Failed to update game status")).toBeVisible();
	await expect(page.getByText("Your library is empty")).toBeVisible();
	await open(page, "/my-games");
	await expect(page.getByText("Your library is empty")).toBeVisible();
});
