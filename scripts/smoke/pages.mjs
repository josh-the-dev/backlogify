// What a crawler gets from the production build
import { createHmac } from "node:crypto";
import http from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import {
	ART_GAME,
	ART_IMAGE,
	BIG_LIBRARY,
	GAME,
	GAME_ON_IGDB,
	MISSING_GAME,
	OUTAGE_GAME,
	PILE,
	QUIET_GAME,
	STEAM_GAMES,
	steamSlug,
	toSteamApp,
} from "./fake-rawg.mjs";

const GOOGLEBOT =
	"Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

const SITE = "https://backlogify.app";

// Has a public page until their account is deleted
const LEAVER = "leaver";

// 10 people have GAME: 5 finished it, 4 queued it and 1 abandoned it. Only 4
// have QUIET_GAME.
const entries = [
	...Array.from({ length: 10 }, (_, i) => [
		i,
		GAME,
		i < 5 ? "played" : i < 9 ? "backlog" : "abandoned",
	]),
	...[0, 1, 2, 3].map((i) => [i, QUIET_GAME, "backlog"]),
];

// A shared backlog for the browser tests, and a private one whose owner shares
// only their 2026. Their games are ones nobody else has, so the counts above stay as they are.
export const PUBLIC_USER = "shelf";
export const PRIVATE_USER = "hermit";
export const PRIVATE_NOTE = "Borrowed from a friend";
const sharedSql = `INSERT INTO user_games (user_id, external_service_id, name, status, finished_at, pinned_at, note) VALUES
('smoke-shelf', '1001', 'Popular 1-1', 'playing', NULL, NULL, NULL),
('smoke-shelf', '1002', 'Popular 1-2', 'backlog', NULL, now(), '${PRIVATE_NOTE}'),
('smoke-shelf', '1003', 'Popular 1-3', 'played', '2026-03-05', NULL, NULL),
('smoke-hermit', '1004', 'Popular 1-4', 'backlog', NULL, NULL, NULL),
('smoke-hermit', '1006', 'Popular 1-6', 'played', '2026-12-31', NULL, '${PRIVATE_NOTE}'),
('smoke-hermit', '1007', 'Popular 1-7', 'played', '2027-01-01', NULL, NULL);
INSERT INTO user_profiles (user_id, username, is_public) VALUES
('smoke-shelf', '${PUBLIC_USER}', true), ('smoke-hermit', '${PRIVATE_USER}', false);
INSERT INTO shared_years (user_id, year) VALUES ('smoke-hermit', 2026);`;

// As fill-steam-games.cli.ts leaves them
const steamRows = [...STEAM_GAMES.slice(0, 2), ...BIG_LIBRARY].map(
	({ id, name }) =>
		`(${toSteamApp(id)}, '${steamSlug(id)}', '{2020}', '${id}', '${name}', 'https://media.rawg.io/media/games/${id}/cover.jpg', '2020-03-04', now())`,
);
const steamSql = `INSERT INTO steam_games (steam_app_id, rawg_slug, years, rawg_id, name, cover_url, released, checked_at) VALUES ${steamRows.join(", ")};`;

export const SEED_SQL = `INSERT INTO user_games (user_id, external_service_id, name, status) VALUES ${entries
	.map(([i, game, status]) => `('smoke-${i}', '${game}', 'Game', '${status}')`)
	.join(", ")};
INSERT INTO user_profiles (user_id, username, is_public) VALUES ('smoke-leaver', '${LEAVER}', true);
INSERT INTO game_covers (external_service_id, igdb_id, image_id) VALUES ('${GAME}', ${GAME_ON_IGDB}, 'gta1'), ${PILE.map(
	({ id, igdbId }) => `('${id}', ${igdbId}, 'pile${igdbId}')`,
).join(", ")};
${sharedSql}
${steamSql}`;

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

function structuredData(html) {
	return [
		...html.matchAll(
			/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs,
		),
	].map(([, json]) => JSON.parse(json));
}

/** Clerk says an account is gone, signed the way its sender signs. */
export async function checkAccountDeletion(web, api, secret, get, expect) {
	const status = async () => (await get(`${web}/u/${LEAVER}`)).status;
	const send = async (key) => {
		const body = JSON.stringify({
			type: "user.deleted",
			data: { id: "smoke-leaver", object: "user", deleted: true },
		});
		const timestamp = Math.floor(Date.now() / 1000);
		const signature = createHmac("sha256", Buffer.from(key, "base64"))
			.update(`msg_smoke.${timestamp}.${body}`)
			.digest("base64");
		const response = await get(`${api}/webhooks/clerk`, {
			method: "POST",
			headers: {
				"content-type": "application/json",
				"svix-id": "msg_smoke",
				"svix-timestamp": String(timestamp),
				"svix-signature": `v1,${signature}`,
			},
			body,
		});
		return response.status;
	};

	expect("forged deletion", await send("Zm9yZ2Vk"), 400);
	expect("public page before deletion", await status(), 200);
	expect("signed deletion", await send(secret), 204);
	expect("public page after deletion", await status(), 404);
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

	// Signed out, pages are compressed with their styles inside, which halves the
	// wait for the headline. A page with a session must never be compressed.
	for (const [who, cookie, encoding, linked] of [
		["signed-out", "__client_uat=0", "gzip", false],
		["signed-in", "__client_uat=0; __session=x", null, true],
	]) {
		const response = await get(`${web}/privacy`, {
			headers: { cookie, "accept-encoding": "gzip" },
		});
		const html = await response.text();
		expect(
			`${who} page encoding`,
			response.headers.get("content-encoding"),
			encoding,
		);
		expect(
			`${who} page links to its styles`,
			html.includes('rel="stylesheet"'),
			linked,
		);
		expect(`${who} page has styles inside`, html.includes("<style"), !linked);
	}

	// Counts are in the HTML, except any that could point to someone
	const counted = await expectPage(
		`/games/${GAME}`,
		200,
		"10+ people have this game",
		"5+ finished",
	);
	expect("small counts shown", /\+ (queued|abandoned)/.test(counted), false);
	const quiet = await expectPage(`/games/${QUIET_GAME}`, 200, "Quiet.");
	expect("quiet game shows counts", quiet.includes("On Backlogify"), false);
	for (const html of [counted, quiet]) {
		expect("page names a user", html.includes("smoke-"), false);
	}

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
	expect("quiet game canonical", await canonical(`/games/${QUIET_GAME}`), "");
	expect("missing page canonical", await canonical("/no-such-page"), "");

	// Crawlers follow links and the sitemap to find game pages
	await expectPage("/", 200, 'href="/games/1000"');
	const games = await expectPage("/games", 200, 'href="/games/1000"');
	expect(
		"/games hides its games",
		/style="[^"]*opacity:\s*0[;"]/.test(games),
		false,
	);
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
	for (const [path, listed] of [
		["/", true],
		["/games", true],
		["/privacy", true],
		["/import/steam", false],
		["/export", false],
		[`/games/${GAME}`, true],
		[`/games/${QUIET_GAME}`, false],
	]) {
		expect(
			`sitemap lists ${path}`,
			xml.includes(`<loc>${SITE}${path}</loc>`),
			listed,
		);
	}

	// Every page describes itself, and only real landing pages are indexed
	const HOME_TITLE = "every game you swore";
	for (const [path, title, indexed] of [
		["/", HOME_TITLE, true],
		["/games", "Find your next game - Backlogify", true],
		["/games?query=doom", "Find your next game - Backlogify", false],
		[`/games/${GAME}`, "Grand Theft", true],
		[`/games/${QUIET_GAME}`, "Popular 1-0 - Backlogify", false],
		["/privacy", "Privacy - Backlogify", true],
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

	const home = structuredData((await page("/")).html);
	const types = home.flatMap((data) => data["@graph"] ?? []);
	expect(
		"home page structured data",
		types.map((item) => item["@type"]).join(),
		"WebSite,Organization",
	);
	const logo = await get(types[1].logo.replace(SITE, web));
	expect("logo type", logo.headers.get("content-type"), "image/png");

	// The picture for shared links, and every icon a browser may ask for
	const { html: front } = await page("/");
	const shared = /<meta property="og:image" content="([^"]*)/.exec(front)?.[1];
	const links = [...front.matchAll(/<link [^>]*rel="[^"]*icon"[^>]*>/g)].map(
		([tag]) => /href="([^"]*)/.exec(tag)[1],
	);
	expect("icons", links.length, 3);
	const manifest = await (await get(`${web}/manifest.json`)).json();
	for (const [path, type, width] of [
		[shared.replace(SITE, ""), "image/png", 1200],
		...links.map((path) => [path, "image/"]),
		...manifest.icons.map(({ src, type, sizes }) => [
			src,
			type,
			Number.parseInt(sizes, 10),
		]),
		// Old addresses, still in use elsewhere
		["/og-image.png", "image/png", 1200],
		["/logo192.png", "image/png", 192],
		["/logo512.png", "image/png", 512],
		["/favicon.svg", "image/svg+xml"],
	]) {
		const file = await get(`${web}${path}`);
		const actual = file.headers.get("content-type") ?? "";
		expect(`${path} (${actual})`, actual.startsWith(type), true);
		if (!width) continue;
		const bytes = Buffer.from(await file.arrayBuffer());
		expect(`${path} width`, bytes.readUInt32BE(16), width);
	}

	// The pile is there without JavaScript, and its times once they are found
	for (const { name } of PILE) {
		expect(`home page names ${name}`, front.includes(name), true);
	}
	for (let i = 0; ; i++) {
		if ((await page("/")).html.includes("hours deep")) break;
		if (i === 24) throw new Error("no times for the home page's pile");
		await sleep(500);
	}

	// The name has a closing script tag in it, which must not end the block
	const [data] = structuredData((await page(`/games/${GAME}`)).html);
	const [game, breadcrumbs] = data["@graph"];
	expect("game type", game["@type"], "VideoGame");
	expect("game name", game.name, "Grand Theft </script> Auto");
	expect("game url", game.url, `${SITE}/games/${GAME}`);
	expect("game release date", game.datePublished, "2013-09-17");
	expect(
		"breadcrumbs",
		breadcrumbs.itemListElement.map(({ name }) => name).join(" > "),
		"Games > Grand Theft </script> Auto",
	);

	// Box art is found in the background, so it isn't there the first time. Cards
	// on social sites are landscape, so they keep RAWG's picture.
	for (let i = 0; ; i++) {
		if ((await page("/")).html.includes(ART_IMAGE)) break;
		if (i === 20) throw new Error(`no box art for game ${ART_GAME}`);
		await sleep(250);
	}
	const withArt = (await page(`/games/${GAME}`)).html;
	expect("box art on the page", withArt.includes("t_cover_big/gta1"), true);
	const card = /<meta property="og:image" content="([^"]*)/.exec(withArt)?.[1];
	expect("card image", card, "https://media.rawg.io/media/games/gta.jpg");
	expect("structured data image", game.image, card);

	// So are times to beat
	for (let i = 0; ; i++) {
		const { html } = await page(`/games/${GAME}`);
		if (html.includes("About 32 hours, with some extras")) break;
		if (i === 20) throw new Error(`no time to beat for game ${GAME}`);
		await sleep(250);
	}
	const untimed = (await page(`/games/${QUIET_GAME}`)).html;
	expect("quiet game has a time", untimed.includes("Time to beat"), false);

	// A shared year has a page and a card of its own, apart from the backlog
	const year = `/u/${PRIVATE_USER}/2026`;
	const html = await expectPage(year, 200, "Popular 1-6", "One game finished");
	for (const secret of ["Popular 1-4", "Popular 1-7", PRIVATE_NOTE]) {
		expect(`${year} shows ${secret}`, html.includes(secret), false);
	}
	expect(`${year} indexed`, html.includes('content="noindex"'), true);
	const preview = /<meta property="og:image" content="([^"]*)/.exec(html)?.[1];
	expect(
		"year card address",
		preview?.startsWith(`${SITE}${year}/card.png?v=`),
		true,
	);
	expect(
		"year card kind",
		/<meta name="twitter:card" content="([^"]*)/.exec(html)?.[1],
		"summary_large_image",
	);
	const picture = await get(preview.replace(SITE, web));
	expect("year card status", picture.status, 200);
	expect("year card type", picture.headers.get("content-type"), "image/png");
	expect("year card caching", picture.headers.get("cache-control"), "no-store");
	const png = Buffer.from(await picture.arrayBuffer());
	expect("year card width", png.readUInt32BE(16), 1200);
	for (const path of [
		`/u/${PRIVATE_USER}/2027`,
		`/u/${PUBLIC_USER}/2026`,
		"/u/nobody-here/2026",
		`/u/${PRIVATE_USER}/soon`,
	]) {
		await expectPage(path, 404, "No year in review here");
		const card = await get(`${web}${path}/card.png`);
		expect(`${path} card`, card.status, 404);
	}
	// The owner's own page and card need a session
	const mine = await get(`${web}/year-in-review/2026`);
	expect("signed-out year in review", mine.status, 307);
	const myCard = await get(`${web}/year-in-review/2026/card.png`);
	expect("signed-out card", myCard.status, 404);

	// So does an export, which comes back to the page after signing in
	const exporting = await requestAs("backlogify.app", `${web}/export`);
	expect("signed-out export", exporting.statusCode, 307);
	expect(
		"signed-out export target",
		exporting.headers.location,
		"/sign-in?redirect=%2Fexport",
	);

	// A number in the URL is parsed as one, but is still a search
	const numeric = await get(`${web}/games?query=2048`, { redirect: "follow" });
	expect("numeric search status", numeric.status, 200);
}
