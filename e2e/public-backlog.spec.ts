import {
	PRIVATE_NOTE,
	PRIVATE_USER,
	PUBLIC_USER,
} from "../scripts/smoke/pages.mjs";
import { expect, open, test } from "./fixtures";

test("shows a shared backlog, without its notes", async ({ page }) => {
	const response = await open(page, `/u/${PUBLIC_USER}`);

	expect(response?.status()).toBe(200);
	expect(await response?.text()).not.toContain(PRIVATE_NOTE);
	await expect(
		page.getByRole("heading", { level: 1, name: PUBLIC_USER }),
	).toBeVisible();
	await expect(page.getByRole("region", { name: "Up next" })).toContainText(
		"Popular 1-2",
	);
	await expect(page.getByRole("heading", { level: 3 })).toHaveCount(3);
	await expect(page.getByText("Finished 5 Mar 2026")).toBeVisible();
	await expect(page.getByText(PRIVATE_NOTE)).toHaveCount(0);
});

test("filters by status", async ({ page }) => {
	await open(page, `/u/${PUBLIC_USER}`);
	await page.getByRole("button", { name: /^Playing/ }).click();
	await expect(page.getByRole("heading", { level: 3 })).toHaveText([
		"Popular 1-1",
	]);
});

test("a private backlog looks like a missing one", async ({ page }) => {
	for (const name of [PRIVATE_USER, "nobody-here"]) {
		const response = await open(page, `/u/${name}`);
		expect(response?.status()).toBe(404);
		await expect(
			page.getByRole("heading", { name: "No public backlog here" }),
		).toBeVisible();
	}
});

test("My Games sends signed-out visitors to sign in", async ({ page }) => {
	// And brings them back to the same view
	await open(page, "/my-games?status=played&view=list");
	await expect(page).toHaveURL(
		`/sign-in?redirect=${encodeURIComponent("/my-games?status=played&view=list")}`,
	);
});
