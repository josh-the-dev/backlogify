import type { Locator, Page } from "@playwright/test";
import { expect, open, test } from "./fixtures";
import { PUBLIC_USER } from "../scripts/smoke/pages.mjs";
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

type Box = { left: number; top: number; width: number };
type Morphs = ({ from: Box; to: Box } | null)[];

/** Notes, for each page change from now on, where a cover moved from and to. */
async function watchMorphs(page: Page) {
	await page.evaluate(() => {
		const morphs: unknown[] = [];
		Object.assign(window, { morphs });
		const start = document.startViewTransition.bind(document);
		const box = (style: CSSStyleDeclaration) => {
			const { e, f } = new DOMMatrix(style.transform);
			return { left: e, top: f, width: parseFloat(style.width) };
		};
		document.startViewTransition = (change) => {
			const transition = start(change);
			void transition.ready.then(() => {
				const part = (name: string) =>
					document
						.getAnimations()
						.find(
							({ effect }) =>
								(effect as KeyframeEffect).pseudoElement ===
								`::view-transition-${name}(game-cover)`,
						);
				const group = part("group");
				if (!group || !part("old") || !part("new")) return morphs.push(null);
				const style = getComputedStyle(
					document.documentElement,
					"::view-transition-group(game-cover)",
				);
				group.pause();
				group.currentTime = 0;
				const from = box(style);
				group.currentTime = 319.99;
				const to = box(style);
				group.currentTime = 0;
				group.play();
				return morphs.push({ from, to });
			});
			return transition;
		};
	});
}

/** The page changes seen so far, once there are as many as expected. */
async function morphs(page: Page, count: number) {
	const read = () =>
		page.evaluate(() => (window as unknown as { morphs: Morphs }).morphs);
	await expect.poll(async () => (await read()).length).toBe(count);
	return read();
}

const pageCover = (page: Page) => page.locator('[data-cover="page"]');

async function expectAt(box: Box, cover: Locator) {
	const actual = await cover.boundingBox();
	expect(Math.abs(box.left - actual!.x)).toBeLessThan(3);
	expect(Math.abs(box.top - actual!.y)).toBeLessThan(3);
	expect(Math.abs(box.width - actual!.width)).toBeLessThan(3);
}

/** Opens a game and goes back, following its cover both ways. */
async function thereAndBack(page: Page, link: Locator, cover: Locator) {
	await link.scrollIntoViewIfNeeded();
	// Tiles slide into place when a list first shows
	await page.waitForTimeout(600);
	const before = await cover.boundingBox();
	await watchMorphs(page);

	await link.click();
	await expect(pageCover(page)).toBeVisible();
	const [opened] = await morphs(page, 1);
	expect(opened, "the cover grows into the page's").not.toBeNull();
	await expectAt(opened!.to, pageCover(page));

	await page.goBack();
	const [, closed] = await morphs(page, 2);
	expect(closed, "the cover shrinks back").not.toBeNull();
	expect(closed!.from.width).toBeCloseTo(opened!.to.width, 0);
	// Away from the mouse, which zooms the tile under it
	await page.mouse.move(0, 0);
	await page.waitForTimeout(400);
	await expectAt(closed!.to, cover);
	const after = await cover.boundingBox();
	expect(Math.abs(after!.y - before!.y), "moved on screen").toBeLessThan(12);
}

test.describe("a game's cover", () => {
	const LARGE = Array.from({ length: 289 }, (_, i) => ({
		name: `Game ${i}`,
		coverUrl: `https://media.rawg.io/media/games/${i}/cover.jpg`,
		// Half of them, as in a real library
		art: i % 2 === 0 ? `art${i}` : undefined,
	}));

	for (const view of ["grid", "list"]) {
		test(`morphs there and back, deep in a long ${view}`, async ({ page }) => {
			await fillLibrary(LARGE);
			await open(page, `/my-games?view=${view}`);
			const tile = page.locator("li", {
				has: page.getByRole("heading", { name: "Game 200", exact: true }),
			});
			const link =
				view === "grid"
					? tile.getByRole("link")
					: tile.getByRole("link", { name: "Game 200" });
			await thereAndBack(page, link, tile.locator("[data-cover]"));
		});
	}

	test("morphs in a short list, without a picture", async ({ page }) => {
		await fillLibrary([{ name: "Celeste" }, { name: "Portal" }]);
		await open(page, "/my-games");
		const link = page.locator("li").getByRole("link", { name: "View Portal" });
		await thereAndBack(page, link, link.locator("[data-cover]"));
	});

	test("goes back to the one that was clicked", async ({ page }) => {
		// Also in the list below
		await fillLibrary([{ name: "Celeste", pinned: true }, { name: "Portal" }]);
		await open(page, "/my-games");
		for (const area of [
			page.getByRole("region", { name: "Up next" }),
			page.locator("li"),
		]) {
			const link = area.getByRole("link", { name: "View Celeste" });
			await thereAndBack(page, link, link.locator("[data-cover]"));
			await open(page, "/my-games");
		}
	});

	test("morphs in search and public backlogs", async ({ page }) => {
		await open(page, "/games?query=popular");
		const found = page.getByRole("link", { name: /Popular 1-5/ });
		await thereAndBack(page, found, found.locator("[data-cover]"));

		await open(page, `/u/${PUBLIC_USER}`);
		const shared = page.getByRole("link", { name: "View Popular 1-3" });
		await thereAndBack(page, shared, shared.locator("[data-cover]"));
	});

	test("morphs from one game to the next", async ({ page }) => {
		await open(page, "/games/5000");
		const next = page.getByRole("link", { name: "Plain game 5001" });
		await next.scrollIntoViewIfNeeded();
		await watchMorphs(page);
		await next.click();
		await expect(page.getByRole("heading", { level: 1 })).toHaveText(
			"Plain game 5001",
		);
		const [morph] = await morphs(page, 1);
		expect(morph).not.toBeNull();
		await expectAt(morph!.to, pageCover(page));
	});

	test("only moves between a game and its own tile", async ({ page }) => {
		await fillLibrary([{ name: "Celeste" }]);
		await open(page, "/my-games");
		await watchMorphs(page);
		await page.getByRole("link", { name: "Search", exact: true }).click();
		await expect(page).toHaveURL("/games");
		expect(await morphs(page, 1)).toEqual([null]);
	});

	test("stays put for people who prefer less motion", async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		await fillLibrary([{ name: "Celeste" }]);
		await open(page, "/my-games");
		await watchMorphs(page);
		await page
			.locator("li")
			.getByRole("link", { name: /Celeste/ })
			.click();
		await expect(pageCover(page)).toBeVisible();
		expect(await morphs(page, 1)).toEqual([null]);
	});
});
