import type { Page } from "@playwright/test";
import { expect, open, test } from "./fixtures";
import { fillLibrary } from "./library-data";

/** Counts what moves from now on: anything that slides, zooms or scrolls. */
async function watchMovement(page: Page) {
	await page.evaluate(() => {
		const seen = new Set<string>();
		Object.assign(window, { moved: seen });
		const check = () => {
			for (const animation of document.getAnimations()) {
				const effect = animation.effect as KeyframeEffect;
				const frames = effect.getKeyframes();
				for (const key of ["transform", "translate", "scale"] as const) {
					const values = new Set(
						frames
							.map((frame) => frame[key])
							.filter((value) => value !== undefined)
							.map((value) => new DOMMatrix(toMatrix(key, String(value))))
							.map((matrix) => matrix.toFloat64Array().join()),
					);
					if (values.size > 1) {
						const name = effect.pseudoElement ?? effect.target?.className;
						seen.add(`${key} of ${name}`);
					}
				}
			}
			requestAnimationFrame(check);
		};
		const toMatrix = (key: string, value: string) =>
			key === "transform" || value === "none"
				? value
				: `${key}(${value.split(" ").join(",")})`;
		check();
	});
}

const moved = (page: Page) =>
	page.evaluate(() => [...(window as unknown as { moved: Set<string> }).moved]);

/** Uses everything that moves, without leaving the document. */
async function lookAround(page: Page) {
	await fillLibrary([{ name: "Celeste" }, { name: "Portal" }]);
	await open(page, "/games");
	await watchMovement(page);

	await page.getByRole("link", { name: "My Games" }).click();
	const cover = page.locator("li").getByRole("link", { name: "View Celeste" });
	await cover.hover();
	await page.getByRole("button", { name: /^Remove Celeste/ }).click();
	await expect(page.getByRole("dialog")).toBeVisible();
	await page.getByRole("button", { name: "Cancel" }).click();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await cover.click();
	await expect(page.getByRole("heading", { level: 1 })).toHaveText(
		"Plain game 5000",
	);
}

test("things move", async ({ page }) => {
	await lookAround(page);
	expect(await moved(page)).not.toEqual([]);
});

test("nothing moves for people who prefer less motion", async ({ page }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await lookAround(page);
	expect(await moved(page)).toEqual([]);

	// The screenshots jump along instead of gliding
	const row = page.locator("div:has(> button > img[alt='Screenshot 1'])");
	await expect(row).toHaveCSS("scroll-behavior", "auto");
});
