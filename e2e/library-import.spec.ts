import type { Page } from "@playwright/test";
import { expect, open, test } from "./fixtures";
import { fillLibrary } from "./library-data";

async function findGames(page: Page, name: string) {
	await page
		.getByLabel("Your Steam profile link")
		.fill(`https://steamcommunity.com/id/${name}/`);
	await page.getByRole("button", { name: "Find my games" }).click();
}
const row = (page: Page, name: string) =>
	page.getByRole("listitem").filter({ hasText: name });

test("imports the games someone picks, once", async ({ page }) => {
	await fillLibrary([]);
	await open(page, "/my-games");
	await page.getByRole("link", { name: "Import from Steam" }).click();
	await findGames(page, "collector");

	// Recently played games come first, as Playing
	const favourite = row(page, "Steam Favourite");
	await expect(favourite).toContainText("played in the last two weeks");
	await favourite.getByRole("checkbox").check();
	await expect(favourite.getByRole("combobox")).toHaveText("Playing");

	const classic = row(page, "Steam Classic");
	await classic.getByRole("checkbox").check();
	await expect(classic.getByRole("combobox")).toHaveText("Backlog");
	await classic.getByRole("combobox").click();
	await page.getByRole("option", { name: "Played" }).click();

	// Looked up in the meantime, without losing what was picked
	await expect(page.getByText("Nobody has imported 1 more game")).toBeVisible();
	await expect(async () => {
		await page.getByRole("button", { name: "Check again" }).click();
		await expect(row(page, "Steam Newcomer").getByRole("checkbox")).toBeVisible(
			{ timeout: 1000 },
		);
	}).toPass();
	await expect(page.getByText("2 selected")).toBeVisible();
	await expect(classic.getByRole("combobox")).toHaveText("Played");

	await page.getByText("1 left out").click();
	await expect(
		page.getByRole("link", { name: "Steam Playtest" }),
	).toHaveAttribute("href", "/games?query=Steam+Playtest");

	await page.getByRole("button", { name: "Add 2 games" }).click();
	await expect(page.getByText("2 games added to your library")).toBeVisible();
	await expect(page).toHaveURL("/my-games");
	await expect(
		page.getByRole("region", { name: "Currently playing" }),
	).toContainText("Steam Favourite");
	await page.getByRole("button", { name: /^Played/ }).click();
	await expect(page.getByText("Steam Classic")).toBeVisible();
	// Nobody said when it was finished
	await expect(page.getByText(/^Finished \d/)).toHaveCount(0);

	// Now they can't be picked again
	await page.getByRole("link", { name: "Import from Steam" }).click();
	await findGames(page, "collector");
	await expect(row(page, "Steam Classic")).toContainText("In your library");
	await expect(row(page, "Steam Classic").getByRole("checkbox")).toBeDisabled();
	await page.getByRole("button", { name: "Select all 1" }).click();
	await expect(page.getByRole("button", { name: "Add 1 game" })).toBeVisible();
});

test("imports 300 games in one go", async ({ page }) => {
	await fillLibrary([]);
	await open(page, "/import/steam");
	await findGames(page, "hoarder");
	await page.getByRole("button", { name: "Select all 300" }).click();
	await page.getByRole("button", { name: "Add 300 games" }).click();

	await expect(page).toHaveURL("/my-games");
	await expect(page.getByText("300 games", { exact: true })).toBeVisible();
	await expect(page.getByRole("button", { name: /^Backlog/ })).toHaveText(
		"Backlog300",
	);
});

test("explains why there are no games", async ({ page }) => {
	await open(page, "/import/steam");
	await page.getByLabel("Your Steam profile link").fill("not a profile");
	await page.getByRole("button", { name: "Find my games" }).click();
	await expect(
		page.getByText("That doesn't look like a Steam profile."),
	).toBeVisible();

	for (const [name, message] of [
		["secretive", "Steam didn't share any games"],
		["nobody-here", "No Steam profile with that address"],
		["outage", "Steam isn't answering"],
	]) {
		await findGames(page, name);
		await expect(page.getByText(message)).toBeVisible();
	}
});
