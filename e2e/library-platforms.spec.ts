import type { Page } from "@playwright/test";
import { expect, open, test } from "./fixtures";
import { fillLibrary, type TestGame } from "./library-data";

const GAMES: TestGame[] = [
	{ name: "Hades", platforms: ["pc", "switch"], note: "Nearly there" },
	{ name: "Doom", platforms: ["pc"], status: "played" },
	{ name: "Okami" },
	{ name: "Celeste" },
];

const list = (page: Page) =>
	page.getByRole("region", { name: "Your games" }).getByRole("listitem");
const button = (page: Page, name: string | RegExp) =>
	page.getByRole("button", { name, exact: typeof name === "string" });
const sideways = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("sets platforms on a game's page", async ({ page }) => {
	await fillLibrary([{ name: "Hades", status: "played" }]);
	await open(page, "/games/5000");
	await button(page, "Add platform").click();
	await button(page, "Nintendo Switch").click();
	// The fake RAWG lists only PC, which doesn't limit the choice
	await button(page, "PC").click();
	await button(page, "Save").click();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(button(page, "On PC and Switch")).toBeVisible();

	await page.reload();
	await button(page, "On PC and Switch").click();
	await expect(button(page, "PC")).toHaveAttribute("aria-pressed", "true");
	await button(page, "PC").click();
	await button(page, "Nintendo Switch").click();
	await button(page, "Save").click();
	await expect(button(page, "Add platform")).toBeVisible();
});

test("filters My Games, and keeps it in the URL", async ({ page }) => {
	await fillLibrary(GAMES);
	await open(page, "/my-games?view=list");
	await expect(page.getByText("PC, Switch · Nearly there")).toBeVisible();

	const filter = page.getByRole("combobox", { name: "Platform" });
	await filter.click();
	await expect(page.getByRole("option")).toHaveText([
		"Any platform",
		"PC",
		"Nintendo Switch",
		"No platform yet",
	]);
	await page.getByRole("option", { name: "PC" }).click();
	await expect(page).toHaveURL("/my-games?view=list&platform=pc");
	await expect(button(page, /^Played/)).toHaveText("Played1");
	await expect(button(page, /^Backlog/)).toHaveText("Backlog1");

	await page.reload();
	await expect(filter).toHaveText("PC");
	await filter.click();
	await page.getByRole("option", { name: "No platform yet" }).click();
	await expect(button(page, /^Backlog/)).toHaveText("Backlog2");

	await open(page, "/my-games?platform=ps5");
	await expect(
		page.getByText("No backlog games on PlayStation 5."),
	).toBeVisible();
	await open(page, "/my-games?platform=epic");
	await expect(filter).toHaveText("Any platform");
});

test("offers no filter until a game has a platform", async ({ page }) => {
	await fillLibrary([{ name: "Okami" }]);
	await open(page, "/my-games");
	await expect(page.getByRole("combobox", { name: "Sort" })).toBeVisible();
	await expect(page.getByRole("combobox", { name: "Platform" })).toHaveCount(0);
});

test("adds a platform to many games, and takes it back", async ({ page }) => {
	await fillLibrary(GAMES);
	await open(page, "/my-games");
	await page.getByRole("link", { name: "Set platforms" }).click();
	await expect(page).toHaveURL("/my-games/platforms");
	// Nothing to pick games for yet
	await expect(page.getByRole("checkbox")).toHaveCount(0);

	await button(page, "Nintendo Switch").click();
	await expect(list(page)).toHaveCount(2);
	await button(page, "Select all 2").click();
	await button(page, /^All games/).click();
	// Already on it
	await expect(page.getByRole("checkbox", { name: /Hades/ })).toBeDisabled();
	await page.getByRole("checkbox", { name: /Doom/ }).check();
	await button(page, "Add Nintendo Switch to 3 games").click();
	await expect(
		page.getByText("Nintendo Switch added to 3 games"),
	).toBeVisible();
	await expect(list(page).filter({ hasText: "Doom" })).toContainText(
		"Played · PC, Switch",
	);

	await button(page, "Undo").click();
	await expect(list(page).filter({ hasText: "Doom" })).toContainText(
		/Played · PC$/,
	);
	// It was on it before, so it still is
	await expect(list(page).filter({ hasText: "Hades" })).toContainText(
		"PC, Switch",
	);
	await page.reload();
	await button(page, "PC").click();
	await expect(button(page, /^No platform yet/)).toHaveText("No platform yet2");
});

test("works with only a keyboard", async ({ page }) => {
	await fillLibrary([{ name: "Okami" }]);
	await open(page, "/my-games/platforms");
	await button(page, "PC").focus();
	await page.keyboard.press("Enter");
	await page.getByRole("checkbox").focus();
	await page.keyboard.press("Space");
	await button(page, "Add PC to 1 game").focus();
	await page.keyboard.press("Enter");
	await expect(page.getByText("PC added to 1 game")).toBeVisible();
	await expect(page.getByText("Every game has a platform.")).toBeVisible();
});

test("picks a game for what someone is playing on", async ({ page }) => {
	await fillLibrary(GAMES);
	await open(page, "/my-games");
	await button(page, "Pick for me").click();
	await button(page, "Nintendo Switch").click();
	await expect(page.getByRole("dialog")).toContainText(
		"2 games have no platform set, so they're left out.",
	);
	await button(page, "Surprise me").click();
	await expect(
		page.getByRole("dialog").getByRole("heading", { level: 3 }),
	).toHaveText("Hades");
	await expect(page.getByRole("dialog")).toContainText(
		"You have it on PC and Switch.",
	);
});

// More than one request can change. Not as many as My Games can hold, as loading
// those takes half of what the rate limit allows, which other tests need too.
test("handles more games than fit in one request", async ({ page }) => {
	await fillLibrary(
		Array.from({ length: 1200 }, (_, i) => ({ name: `Game ${i}` })),
	);
	await open(page, "/my-games/platforms");
	await button(page, "PC").click();
	await button(page, "Select all 1200").click();
	await button(page, "Add PC to 1200 games").click();
	await expect(page.getByText("PC added to 1200 games")).toBeVisible({
		timeout: 20_000,
	});
	await open(page, "/my-games?platform=pc");
	await expect(button(page, /^Backlog/)).toHaveText("Backlog1200", {
		timeout: 20_000,
	});
});

test.describe("on a phone", () => {
	test.use({
		viewport: { width: 360, height: 640 },
		hasTouch: true,
		isMobile: true,
	});

	test("fits the screen", async ({ page }) => {
		await fillLibrary(
			GAMES.map((game) => ({
				...game,
				hours: 5,
				platforms: ["xbox-series", "switch-2", "older", "other"],
			})),
		);
		await open(page, "/my-games?view=list&platform=xbox-series");
		await expect(page.getByRole("combobox", { name: "Sort" })).toBeVisible();
		expect(await sideways(page)).toBe(0);
		const sort = page.getByRole("combobox", { name: "Sort" });
		const isCutOff = await sort.evaluate((menu) => {
			const text = menu.querySelector("[data-slot=select-value]") ?? menu;
			return (
				text.scrollWidth > text.clientWidth ||
				text.scrollHeight > text.clientHeight + 2
			);
		});
		expect(isCutOff).toBe(false);

		await button(page, "Pick for me").click();
		await button(page, "Surprise me").click();
		await expect(button(page, "Play it next")).toBeInViewport({ ratio: 1 });
		expect(await sideways(page)).toBe(0);

		await open(page, "/games/5000");
		await button(page, /^On Xbox Series/).click();
		await expect(button(page, "Save")).toBeInViewport({ ratio: 1 });
		expect(await sideways(page)).toBe(0);

		await open(page, "/my-games/platforms");
		await button(page, "PC").click();
		await button(page, /^All games/).click();
		await button(page, "Select all 4").click();
		await expect(button(page, "Add PC to 4 games")).toBeInViewport();
		expect(await sideways(page)).toBe(0);
	});
});
