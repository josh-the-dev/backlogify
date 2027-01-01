import { expect, open, test } from "./fixtures";

test("asks signed-out visitors to sign in first", async ({ page }) => {
	await open(page, "/import/steam");
	await expect(page).toHaveURL(/\/sign-in\?redirect=%2Fimport%2Fsteam/);
});

test("the footer leads to the privacy page", async ({ page }) => {
	await open(page, "/");
	await page
		.getByRole("contentinfo")
		.getByRole("link", { name: "Privacy" })
		.click();
	await expect(
		page.getByRole("heading", { level: 1, name: "Privacy" }),
	).toBeVisible();
});
