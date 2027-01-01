import type { Page } from "@playwright/test";
import { expect, open, test } from "./fixtures";
import { fillLibrary, type TestGame } from "./library-data";

const played = (name: string, finishedAt?: string): TestGame => ({
	name,
	status: "played",
	finishedAt,
});
const YEAR: TestGame[] = [
	played("Hades", "2026-01-01"),
	played("Celeste", "2026-03-04"),
	played("Portal", "2026-03-20"),
	played("Doom", "2026-12-31"),
	played("Braid", "2025-12-31"),
	played("Undertow"),
	{ name: "Firewatch" },
];

const finished = (page: Page) =>
	page
		.getByRole("list", { name: "Finished games" })
		.getByRole("heading", { level: 3 });
const card = (page: Page) => page.getByRole("img", { name: /^Card for 2026/ });

test("is a click away from My Games", async ({ page }) => {
	await fillLibrary(YEAR);
	await open(page, "/my-games");
	await page.getByRole("link", { name: "Year in review" }).click();
	await expect(page).toHaveURL(/\/year-in-review\/\d{4}$/);

	const years = page.getByRole("navigation", { name: "Years" });
	await years.getByRole("link", { name: "2026" }).click();
	await expect(page.getByRole("heading", { level: 1 })).toContainText(
		"Your 2026",
	);
	await expect(finished(page)).toHaveText([
		"Hades",
		"Celeste",
		"Portal",
		"Doom",
	]);
	await expect(page.getByText("March, with 2")).toBeVisible();
	await expect(
		page.getByRole("list", { name: "Games finished each month" }),
	).toContainText("March: 2");
});

test("counts a game once it has a date", async ({ page }) => {
	await fillLibrary([played("Undertow")]);
	await open(page, "/year-in-review/2026");
	await expect(page.getByText("No finish dates in 2026")).toBeVisible();
	await expect(card(page)).toHaveCount(0);

	await page
		.getByRole("button", { name: "Add a finish date to Undertow" })
		.click();
	await page.getByLabel("Finish date").last().fill("2026-08-09");
	await page.getByRole("button", { name: "Save", exact: true }).click();

	await expect(page.getByText("One game finished")).toBeVisible();
	await expect(finished(page)).toHaveText(["Undertow"]);
	await expect(card(page)).toBeVisible();
});

test("shares a year and takes it back", async ({ page, browser, baseURL }) => {
	await fillLibrary(YEAR);
	await open(page, "/year-in-review/2026");
	// The card is there for its owner before anything is public
	await expect
		.poll(() =>
			card(page).evaluate((image: HTMLImageElement) => image.naturalWidth),
		)
		.toBe(1200);

	const name = `e2e-${Date.now().toString(36)}`;
	await page.getByLabel("Username").fill(name);
	await page.getByRole("button", { name: "Share my 2026" }).click();
	await expect(page.getByLabel("Your link")).toHaveValue(
		`${baseURL}/u/${name}/2026`,
	);

	const visitor = await browser.newContext({
		baseURL,
		storageState: { cookies: [], origins: [] },
	});
	try {
		const visit = await visitor.newPage();
		expect((await open(visit, `/u/${name}/2026`))?.status()).toBe(200);
		await expect(visit.getByRole("heading", { level: 1 })).toContainText(
			`${name}'s 2026`,
		);
		await expect(finished(visit)).toHaveCount(4);
		await expect(visit.getByText("Undertow")).toHaveCount(0);
		await expect(
			visit.getByRole("link", { name: "Start your own" }),
		).toBeVisible();
		// Sharing a year leaves the backlog, and other years, private
		for (const path of [`/u/${name}`, `/u/${name}/2025`]) {
			expect((await visitor.request.get(path)).status()).toBe(404);
		}

		const sharing = page.getByRole("switch", { name: "Share 2026" });
		await sharing.click();
		await expect(sharing).not.toBeChecked();
		await expect(page.getByLabel("Your link")).toHaveCount(0);
		for (const path of [`/u/${name}/2026`, `/u/${name}/2026/card.png`]) {
			expect((await visitor.request.get(path)).status()).toBe(404);
		}
	} finally {
		await visitor.close();
	}
});

test.describe("on a phone", () => {
	test.use({ viewport: { width: 360, height: 640 } });

	test("fits every month on the screen", async ({ page }) => {
		await fillLibrary(YEAR);
		await open(page, "/year-in-review/2026");
		const months = page
			.getByRole("list", { name: "Games finished each month" })
			.getByRole("listitem");
		await expect(months).toHaveCount(12);
		await months.last().scrollIntoViewIfNeeded();
		await expect(months.last()).toBeInViewport({ ratio: 1 });
		await expect(card(page)).toBeVisible();
		const sideways = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth,
		);
		expect(sideways).toBe(0);
	});
});
