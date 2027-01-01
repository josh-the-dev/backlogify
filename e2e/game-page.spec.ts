import { GAME, MISSING_GAME } from "../scripts/smoke/fake-rawg.mjs";
import { expect, open, test } from "./fixtures";

test("shows a game", async ({ page }) => {
	const response = await open(page, `/games/${GAME}`);

	expect(response?.status()).toBe(200);
	await expect(
		page.getByRole("heading", { level: 1, name: /Grand Theft/ }),
	).toBeVisible();
	await expect(page.getByText("17 Sep 2013 · Action")).toBeVisible();
	await expect(page.getByText("Los Santos is huge.")).toBeVisible();
	await expect(page.getByText("10+ people have this game")).toBeVisible();
});

test("asks signed-out visitors to sign in before adding", async ({ page }) => {
	await open(page, `/games/${GAME}`);
	await page.getByRole("button", { name: "Add to backlog" }).click();
	await expect(page.getByRole("dialog")).toContainText("Sign in");
});

for (const [path, title, link, target] of [
	["/no-such-page", "Nothing at this address", "Go home", "/"],
	[`/games/${MISSING_GAME}`, "Game not found", "Browse games", "/games"],
]) {
	test(`${path} is a 404 with a way on`, async ({ page }) => {
		const response = await open(page, path);

		expect(response?.status()).toBe(404);
		await expect(page.getByRole("heading", { name: title })).toBeVisible();
		await page.getByRole("link", { name: link }).click();
		await expect(page).toHaveURL(target);
	});
}
