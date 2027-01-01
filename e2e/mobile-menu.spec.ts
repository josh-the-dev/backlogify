import type { Page } from "@playwright/test";
import { expect, open, test } from "./fixtures";

test.use({ viewport: { width: 390, height: 844 } });

const menu = (page: Page) => page.getByRole("dialog", { name: "Menu" });
const menuButton = (page: Page) =>
	page.getByRole("button", { name: "Open menu" });

test("keeps the keyboard inside while open", async ({ page }) => {
	await open(page, "/games");

	// Closed, there is nothing of it to reach
	await expect(menu(page)).toHaveCount(0);
	await expect(page.getByRole("link", { name: "Search Games" })).toHaveCount(0);

	await menuButton(page).press("Enter");
	await expect(menu(page)).toBeVisible();
	for (const key of ["Tab", "Shift+Tab"]) {
		for (let i = 0; i < 8; i++) {
			await expect(menu(page).locator(":focus")).toHaveCount(1);
			await page.keyboard.press(key);
		}
	}

	await page.keyboard.press("Escape");
	await expect(menu(page)).toHaveCount(0);
	await expect(menuButton(page)).toBeFocused();
});

test("closes on a tap outside, and when a link is followed", async ({
	page,
}) => {
	await open(page, "/games");
	await menuButton(page).click();
	await page.mouse.click(20, 400);
	await expect(menu(page)).toHaveCount(0);

	await menuButton(page).click();
	await menu(page).getByRole("link", { name: "Home" }).click();
	await expect(page).toHaveURL("/");
	await expect(menu(page)).toHaveCount(0);
	// The page can be scrolled again
	await page.mouse.move(200, 400);
	await page.mouse.wheel(0, 300);
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
});

test("Back returns to the same place after leaving through it", async ({
	page,
}) => {
	await open(page, "/games");
	await page.mouse.move(200, 400);
	await page.mouse.wheel(0, 300);
	await expect.poll(() => page.evaluate(() => scrollY)).toBe(300);
	await menuButton(page).click();
	await menu(page).getByRole("link", { name: "Home" }).click();
	await expect(page).toHaveURL("/");
	await page.goBack();
	await expect(page).toHaveURL("/games");
	await expect.poll(() => page.evaluate(() => scrollY)).toBe(300);
});

test("hands over to the sign-in dialog", async ({ page }) => {
	await open(page, "/games");
	await menuButton(page).click();
	await menu(page).getByRole("button", { name: "Sign in" }).click();
	await expect(menu(page)).toHaveCount(0);

	const email = page.getByRole("textbox", { name: "Email address" });
	await email.click();
	await page.keyboard.type("someone");
	await expect(email).toHaveValue("someone");
});
