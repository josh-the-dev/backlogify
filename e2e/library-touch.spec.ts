import { devices } from "@playwright/test";
import { expect, open, test } from "./fixtures";
import { fillLibrary } from "./library-data";

const opacity = (value: string) => ["opacity", value] as const;

test.describe("on a tablet", () => {
	const { viewport, userAgent, hasTouch, isMobile } = devices["iPad Mini"];
	test.use({ viewport, userAgent, hasTouch, isMobile });

	test("shows the buttons that need hovering elsewhere", async ({ page }) => {
		await fillLibrary([{ name: "Celeste" }]);
		await open(page, "/my-games");
		for (const name of ["Pin Celeste as Up next", /^Remove Celeste/]) {
			await expect(page.getByRole("button", { name })).toHaveCSS(
				...opacity("1"),
			);
		}

		await open(page, "/games");
		await expect(
			page.getByRole("button", { name: "Add Popular 1-3 to backlog" }),
		).toHaveCSS(...opacity("1"));

		await open(page, "/games/5000");
		await expect(
			page.getByRole("button", { name: "Next", exact: true }),
		).toHaveCSS(...opacity("1"));
	});
});

test("with a mouse, buttons wait for hover or focus", async ({ page }) => {
	await fillLibrary([{ name: "Celeste" }, { name: "Portal", pinned: true }]);
	await open(page, "/my-games");
	const pin = page.getByRole("button", { name: "Pin Celeste as Up next" });
	const remove = page.getByRole("button", { name: /^Remove Celeste/ });
	await expect(pin).toHaveCSS(...opacity("0"));
	// The pinned game's own pin always shows, as it says which one is next
	await expect(
		page.locator("li").getByRole("button", { name: /^Unpin Portal/ }),
	).toHaveCSS(...opacity("1"));

	await page.getByRole("link", { name: "View Celeste" }).hover();
	await expect(pin).toHaveCSS(...opacity("1"));

	await page.mouse.move(0, 0);
	await expect(remove).toHaveCSS(...opacity("0"));
	await pin.focus();
	await page.keyboard.press("Tab");
	await expect(remove).toBeFocused();
	await expect(remove).toHaveCSS(...opacity("1"));
});

test("screenshot arrows show when reached by keyboard", async ({ page }) => {
	await open(page, "/games/5000");
	const next = page.getByRole("button", { name: "Next", exact: true });
	await expect(next).toHaveCSS(...opacity("0"));
	await page.getByRole("button", { name: "Previous" }).focus();
	await page.keyboard.press("Tab");
	await expect(next).toBeFocused();
	await expect(next).toHaveCSS(...opacity("1"));
});
