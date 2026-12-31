// What a crawler gets from the production build
import http from "node:http";
import { GAME, MISSING_GAME, OUTAGE_GAME } from "./fake-rawg.mjs";

const GOOGLEBOT =
	"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

const SITE = "https://backlogify.app";

// fetch won't send a custom Host header
function requestAs(host, url) {
	return new Promise((done, fail) => {
		const request = http.get(url, { headers: { host } }, (response) => {
			response.resume();
			done(response);
		});
		request.setTimeout(15_000, () => request.destroy(new Error("timed out")));
		request.on("error", fail);
	});
}

function canonicals(html) {
	return [...html.matchAll(/<link[^>]*rel="canonical"[^>]*>/g)]
		.map(([tag]) => /href="([^"]*)"/.exec(tag)?.[1])
		.join();
}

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

	// One address per page: www redirects, and each page names its canonical URL
	const www = await requestAs("www.backlogify.app", `${web}/games?query=doom`);
	expect("www status", www.statusCode, 301);
	expect("www target", www.headers.location, `${SITE}/games?query=doom`);
	const apex = await requestAs("backlogify.app", `${web}/games`);
	expect("apex status", apex.statusCode, 200);

	const canonical = async (path) => canonicals((await page(path)).html);
	expect("/ canonical", await canonical("/?utm_source=x"), `${SITE}/`);
	expect("/games canonical", await canonical("/games"), `${SITE}/games`);
	expect(
		"game canonical",
		await canonical(`/games/0${GAME}?ref=x`),
		`${SITE}/games/${GAME}`,
	);
	expect("missing page canonical", await canonical("/no-such-page"), "");

	// Crawlers follow links and the sitemap to find game pages
	await expectPage("/", 200, 'href="/games/1000"');
	const games = await expectPage("/games", 200, 'href="/games/1000"');
	expect("/games hides its games", /opacity:\s*0[;"]/.test(games), false);
	const robots = await expectPage(
		"/robots.txt",
		200,
		`Sitemap: ${SITE}/sitemap.xml`,
	);
	expect("robots.txt blocks nothing", /^Disallow: \S/m.test(robots), false);
	const sitemap = await get(`${web}/sitemap.xml`);
	expect("sitemap status", sitemap.status, 200);
	expect(
		"sitemap type",
		sitemap.headers.get("content-type"),
		"application/xml; charset=utf-8",
	);
	const xml = await sitemap.text();
	for (const path of ["/", "/games", "/games/1000", "/games/5019"]) {
		expect(
			`sitemap lists ${path}`,
			xml.includes(`<loc>${SITE}${path}</loc>`),
			true,
		);
	}

	// Every page describes itself, and only real landing pages are indexed
	const HOME_TITLE = "every game you swore";
	for (const [path, title, indexed] of [
		["/", HOME_TITLE, true],
		["/games", "Find your next game - Backlogify", true],
		["/games?query=doom", "Find your next game - Backlogify", false],
		["/sign-in", "Sign in - Backlogify", false],
		["/sign-up", "Sign up - Backlogify", false],
	]) {
		const { html } = await page(path);
		const actual = /<title>([^<]*)/.exec(html)?.[1] ?? "";
		expect(`${path} title (${actual})`, actual.includes(title), true);
		const noindex = /<meta name="robots" content="noindex"/.test(html);
		expect(`${path} indexed`, !noindex, indexed);
		const description = /<meta name="description" content="([^"]*)/.exec(html);
		expect(
			`${path} has the home page's description`,
			description?.[1].startsWith("Track your game backlog."),
			path === "/",
		);
	}
}
