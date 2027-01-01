import { test as base, expect, type Page } from "@playwright/test";
import { randomInt } from "node:crypto";

// Made up, from a range that is never anyone's real address
const makeAddress = () =>
	`10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

export const test = base.extend({
	// Each test is a visitor of its own, as Railway's proxy would say. With one
	// address, they would use up each other's allowance of 100 requests a minute.
	extraHTTPHeaders: async ({}, use) => {
		await use({ "x-real-ip": makeAddress() });
	},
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
 * and clicking do nothing. Signed in, it also waits for Clerk, which renews the
 * session. Tests all start with the same one, which lasts a minute, so a save
 * before that is refused if it has just run out.
 */
export async function open(page: Page, path: string) {
	const response = await page.goto(path);
	await page.waitForFunction(() => {
		const header = document.querySelector("header");
		return header && Object.keys(header).some((k) => k.startsWith("__react"));
	});
	const cookies = await page.context().cookies(page.url());
	if (cookies.some(({ name, value }) => name === "__session" && value)) {
		await page.waitForFunction(
			() => (window as { Clerk?: { loaded?: boolean } }).Clerk?.loaded,
		);
	}
	return response;
}
