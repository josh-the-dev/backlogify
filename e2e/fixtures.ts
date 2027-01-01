import { test as base, expect, type Page } from "@playwright/test";

export const test = base.extend({
	context: async ({ context }, use) => {
		// The fake covers don't exist, so don't ask the real sites for them
		await context.route("https://media.rawg.io/**", (route) => route.abort());
		await context.route("https://images.igdb.com/**", (route) => route.abort());
		await use(context);
	},
});

export { expect };

/**
 * Opens a page and waits until React has taken it over. Before that, typing
 * and clicking do nothing.
 */
export async function open(page: Page, path: string) {
	const response = await page.goto(path);
	await page.waitForFunction(() => {
		const header = document.querySelector("header");
		return header && Object.keys(header).some((k) => k.startsWith("__react"));
	});
	return response;
}
