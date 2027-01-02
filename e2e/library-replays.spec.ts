import { expect, open, test } from "./fixtures";
import { fillLibrary } from "./library-data";

test("finishes a game twice, with a date for each", async ({ page }) => {
	await fillLibrary([
		{ name: "Hades", status: "played", finishedAt: "2020-06-12" },
	]);
	await open(page, "/my-games?status=all");
	const playAgain = page.getByRole("button", { name: "Play Hades again" });
	// Currently playing shows it too, above the list
	const status = page.getByRole("combobox", { name: "Status of Hades" }).last();

	// Taking it back leaves no trace
	await playAgain.focus();
	await page.keyboard.press("Enter");
	await expect(status).toHaveText("Playing");
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(page.getByText("Hades is back to Played")).toBeVisible();
	await expect(page.getByText("Finished 12 Jun 2020")).toBeVisible();

	await playAgain.focus();
	await page.keyboard.press("Enter");
	await expect(status).toHaveText("Playing");
	// It has been finished, whatever it is now
	await expect(page.getByText("1 game, 1 finished (100%)")).toBeVisible();

	await open(page, "/games/5000");
	await expect(
		page.getByRole("button", { name: "Last finished 12 Jun 2020" }),
	).toBeVisible();
	await expect(page.getByRole("button", { name: "Stop replay" })).toBeVisible();
	await page.getByRole("combobox").click();
	await page.getByRole("option", { name: "Played", exact: true }).click();

	await page
		.getByRole("button", { name: /^Finished 2 times, last on/ })
		.click();
	await expect(page.getByLabel("Finish date 1")).toHaveValue("2020-06-12");
	await page.getByLabel("Finish date 2").fill("2026-02-03");
	await page.getByRole("button", { name: "Add another finish" }).click();
	await page.getByRole("button", { name: "Save", exact: true }).click();

	// The one without a date counts too, but for no year
	await expect(
		page.getByRole("button", {
			name: "Finished 3 times, last on 3 Feb 2026",
		}),
	).toBeVisible();
});

test("counts both finishes in a year", async ({ page }) => {
	await fillLibrary([
		{
			name: "Hades",
			status: "played",
			finishedAt: "2026-09-01",
			earlierFinishes: ["2019-01-01", "2026-02-01"],
		},
		{ name: "Doom", status: "playing", earlierFinishes: ["2026-05-01"] },
	]);
	await open(page, "/year-in-review/2026");

	await expect(page.getByText("3 finishes, 2 games")).toBeVisible();
	await expect(
		page
			.getByRole("list", { name: "Finished games" })
			.getByRole("heading", { level: 3 }),
	).toHaveText(["Hades", "Doom", "Hades"]);

	// A finish can be changed here even while the game is being played again
	await page.getByRole("button", { name: /Change the date for Doom$/ }).click();
	await page.getByLabel("Finish date 1").fill("2025-05-01");
	await page.getByRole("button", { name: "Save", exact: true }).click();
	await expect(page.getByText("2 finishes, 1 game")).toBeVisible();
});

test("keeps a date set aside by accident, or adds today", async ({ page }) => {
	await fillLibrary([
		{ name: "Hades", status: "played", finishedAt: "2020-06-12" },
	]);
	await open(page, "/my-games?status=all");
	const status = page.getByRole("combobox", { name: "Status of Hades" });
	for (const option of ["Backlog", "Played"]) {
		await status.click();
		await page.getByRole("option", { name: option, exact: true }).click();
		await expect(status).toHaveText(option);
	}
	await expect(
		page.getByText("Kept your finish date: 12 Jun 2020"),
	).toBeVisible();

	await page.getByRole("button", { name: "Finished it again" }).click();
	await open(page, "/games/5000");
	await expect(
		page.getByRole("button", { name: /^Finished 2 times/ }),
	).toBeVisible();
});
