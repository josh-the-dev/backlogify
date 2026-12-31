// What a crawler gets from the production build
import { GAME, MISSING_GAME, OUTAGE_GAME } from "./fake-rawg.mjs";

const GOOGLEBOT =
	"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

export async function checkPages(web, get, expect) {
	const page = async (path) => {
		const response = await get(`${web}${path}`, {
			headers: { "user-agent": GOOGLEBOT },
		});
		return { status: response.status, html: await response.text() };
	};
	const expectPage = async (path, status, ...texts) => {
		const { status: actual, html } = await page(path);
		expect(`${path} status`, actual, status);
		for (const text of texts) {
			expect(`${path} contains ${text}`, html.includes(text), true);
		}
		return html;
	};

	// Search engines drop pages that 404 but retry ones that 5xx, so an outage
	// must never look like a missing page
	await expectPage(`/games/${GAME}`, 200, "Los Santos is huge.");
	await expectPage("/no-such-page", 404, "This page doesn&#x27;t exist");
	await expectPage(`/games/${MISSING_GAME}`, 404, "Game not found");
	await expectPage("/games/not-a-number", 404, "Game not found");
	await expectPage("/u/nobody-here", 404, "No public backlog here");
	await expectPage(`/games/${OUTAGE_GAME}`, 500, "Try again");
}
