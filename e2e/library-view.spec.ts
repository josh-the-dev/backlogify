import type { Page } from "@playwright/test";
import { expect, open, test } from "./fixtures";
import { fillLibrary, type TestGame } from "./library-data";

const SMALL: TestGame[] = [
	{ name: "Celeste", days: 10 },
	{ name: "Pokémon Red", days: 800 },
	{ name: "Portal", days: 30 },
	{ name: "Doom", status: "playing" },
	{ name: "Portal 2", status: "played", finishedAt: "2026-03-05", days: 90 },
	{ name: "Braid", status: "played", finishedAt: "2026-05-01", days: 95 },
];

/** Names in the list itself, leaving out Up next and Currently playing. */
const listed = (page: Page) =>
	page.locator("li:not(section li)").getByRole("heading", { level: 3 });
const tab = (page: Page, name: string) =>
	page.getByRole("button", { name: new RegExp(`^${name} ?\\d+$`) });
const upNext = (page: Page) => page.getByRole("region", { name: "Up next" });

test("leads with what to play, then the backlog", async ({ page }) => {
	await fillLibrary(SMALL);
	await open(page, "/my-games");

	await expect(page.getByText("6 games, 2 finished (33%)")).toBeVisible();
	await expect(
		page.getByRole("region", { name: "Currently playing" }),
	).toContainText("Doom");
	await expect(listed(page)).toHaveText(["Celeste", "Portal", "Pokémon Red"]);

	// Nothing is picked, so it offers the game that has waited longest
	await expect(upNext(page)).toContainText(
		"Pokémon Red has waited longest: 2 years.",
	);
	await upNext(page).getByRole("button", { name: "Play it next" }).click();
	await expect(
		upNext(page).getByRole("heading", { name: "Pokémon Red" }),
	).toBeVisible();

	// Starting it keeps it in Up next, and out of Currently playing
	await upNext(page).getByRole("combobox").click();
	await page.getByRole("option", { name: "Playing" }).click();
	await expect(tab(page, "Playing")).toHaveText("Playing2");
	await expect(
		page.getByRole("region", { name: "Currently playing" }),
	).not.toContainText("Pokémon Red");
});

test("pausing a game keeps it, but out of what to play next", async ({
	page,
}) => {
	await fillLibrary([
		{ name: "Celeste", status: "playing", pinned: true },
		{ name: "Doom" },
	]);
	await open(page, "/my-games?status=all");
	await upNext(page).getByRole("combobox").click();
	await page.getByRole("option", { name: "Paused" }).click();

	// The slot is free again, so it suggests something from the backlog
	await expect(upNext(page)).toContainText("Doom has waited longest");
	await expect(
		page.getByRole("region", { name: "Currently playing" }),
	).toHaveCount(0);
	await expect(
		page.getByRole("combobox", { name: "Status of Celeste" }),
	).toBeEnabled();

	// Saved, not just shown
	await open(page, "/my-games?status=paused");
	await expect(listed(page)).toHaveText(["Celeste"]);
	await expect(tab(page, "Paused")).toHaveText("Paused1");
	await expect(
		page.getByRole("button", { name: "Pin Celeste as Up next" }),
	).toHaveCount(0);
});

test("remembers search, sort and view in the URL", async ({ page }) => {
	await fillLibrary(SMALL);
	await open(page, "/games");
	await page.getByRole("link", { name: "My Games" }).click();

	await tab(page, "All").click();
	await page.getByRole("combobox", { name: "Sort" }).click();
	await page.getByRole("option", { name: "Name, A to Z" }).click();
	await page.getByRole("button", { name: "List view" }).click();
	await page.getByRole("textbox", { name: "Search your games" }).fill("o");
	const names = ["Doom", "Pokémon Red", "Portal", "Portal 2"];
	await expect(listed(page)).toHaveText(names);
	await expect(page).toHaveURL("/my-games?status=all&sort=name&view=list&q=o");

	const isAsLeft = async () => {
		await expect(listed(page)).toHaveText(names);
		await expect(
			page.getByRole("textbox", { name: "Search your games" }),
		).toHaveValue("o");
		await expect(
			page.getByRole("button", { name: "List view" }),
		).toHaveAttribute("aria-pressed", "true");
	};
	await open(page, page.url());
	await isAsLeft();

	// Back from a game returns here, and Back again leaves
	await listed(page).getByRole("link", { name: "Portal 2" }).click();
	await expect(page).toHaveURL(/\/games\/5004$/);
	await page.goBack();
	await isAsLeft();
	await page.goBack();
	await expect(page).toHaveURL("/games");
});

test("the menu link clears the search", async ({ page }) => {
	await fillLibrary(SMALL);
	await open(page, "/my-games?q=portal");
	await expect(listed(page)).toHaveText(["Portal"]);
	await page.getByRole("link", { name: "My Games" }).click();
	await expect(listed(page)).toHaveCount(3);
	await expect(
		page.getByRole("textbox", { name: "Search your games" }),
	).toHaveValue("");
});

test("finds games under any status", async ({ page }) => {
	await fillLibrary(SMALL);
	await open(page, "/my-games");
	const search = page.getByRole("textbox", { name: "Search your games" });

	await search.fill("pokemon");
	await expect(listed(page)).toHaveText(["Pokémon Red"]);

	await search.fill("braid");
	await expect(page.getByText("No backlog games match “braid”.")).toBeVisible();
	await expect(tab(page, "Played")).toHaveText("Played1");
	await page.getByRole("button", { name: "Show 1 in other lists" }).click();
	await expect(listed(page)).toHaveText(["Braid"]);

	await search.fill("zzz");
	await expect(page.getByText("No games match “zzz”.")).toBeVisible();
	await page.getByRole("button", { name: "Clear search" }).click();
	await expect(listed(page)).toHaveCount(6);
});

test("sorts finished games by finish date", async ({ page }) => {
	await fillLibrary(SMALL);
	// A setting nobody could have picked is ignored
	await open(page, "/my-games?status=played&view=sideways");
	await expect(listed(page)).toHaveText(["Portal 2", "Braid"]);
	await page.getByRole("combobox", { name: "Sort" }).click();
	await page.getByRole("option", { name: "Recently finished" }).click();
	await expect(listed(page)).toHaveText(["Braid", "Portal 2"]);

	// Nothing in the backlog has a finish date to sort by
	await tab(page, "Backlog").click();
	await expect(page).toHaveURL("/my-games");
	await expect(page.getByRole("combobox", { name: "Sort" })).toHaveText(
		"Recently added",
	);
});

test("an empty library only offers a way to fill it", async ({ page }) => {
	await fillLibrary([]);
	await open(page, "/my-games");
	await expect(page.getByText("Nothing here yet")).toBeVisible();
	await expect(page.getByRole("link", { name: "Browse games" })).toBeVisible();
	await expect(page.getByRole("textbox")).toHaveCount(0);
	await expect(page.getByRole("button", { name: /^Backlog/ })).toHaveCount(0);
});

test.describe("on a phone, with 289 games", () => {
	test.use({ viewport: { width: 390, height: 844 } });

	const LARGE = Array.from({ length: 289 }, (_, i) => ({
		name: `A game with quite a long name, number ${i}`,
		status: i < 6 ? ("playing" as const) : ("backlog" as const),
		coverUrl: `https://media.rawg.io/media/games/${i}/cover.jpg`,
	}));

	test("lists them all, with small covers", async ({ page }) => {
		const covers: string[] = [];
		page.on("request", (request) => {
			if (request.url().includes("media.rawg.io")) covers.push(request.url());
		});
		await fillLibrary(LARGE);

		for (const view of ["grid", "list"]) {
			await open(page, `/my-games?status=all&view=${view}`);
			await expect(listed(page)).toHaveCount(289);
			const sideways = await page.evaluate(
				() => document.documentElement.scrollWidth - window.innerWidth,
			);
			expect(sideways, `${view} scrolls sideways`).toBe(0);
		}
		expect(covers[0]).toContain("/media/resize/");

		await page.getByRole("button", { name: "See all 6" }).click();
		await expect(listed(page)).toHaveCount(6);
		await expect(listed(page).first()).toBeInViewport();
	});

	test("comes back to the same place in the list", async ({ page }) => {
		await fillLibrary(LARGE);
		await open(page, "/my-games?view=list");
		const game = listed(page).getByRole("link", { name: /number 250$/ });
		await game.click();
		await expect(page).toHaveURL(/\/games\/5250$/);
		await page.goBack();
		await expect(game).toBeInViewport();
	});
});
