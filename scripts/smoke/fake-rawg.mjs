// Preloaded into the backend for the smoke and browser tests (node --import),
// so they neither depend on RAWG being up nor spend its monthly quota. Stands
// in for IGDB, Wikidata and Steam too.
const realFetch = globalThis.fetch;

export const GAME = 3498;
export const QUIET_GAME = 1000;
// Popular games, and the ones in fillLibrary (e2e/library-data.ts)
const isPlainGame = (id) =>
	(id > QUIET_GAME && id < 1020) || (id >= 5000 && id < 6000);
// Has box art on IGDB, which Wikidata links to
export const ART_GAME = 1006;
export const ART_IMAGE = "art1006";
export const MISSING_GAME = 404404;
export const OUTAGE_GAME = 503503;
export const OUTAGE_SEARCH = "outage";

// Games on Steam, whose app IDs are their RAWG IDs plus 100,000. The first two
// and the big library are already in steam_games (see pages.mjs). Nobody has
// looked up the third, and the last has no link.
const STEAM_OFFSET = 100_000;
export const STEAM_GAMES = [
	{ id: 5901, name: "Steam Favourite", recent: true },
	{ id: 5902, name: "Steam Classic" },
	{ id: 5903, name: "Steam Newcomer" },
	{ id: 5904, name: "Steam Playtest" },
];
export const BIG_LIBRARY = Array.from({ length: 300 }, (_, i) => ({
	id: 5500 + i,
	name: `Steam Game ${i + 1}`,
}));
export const toSteamApp = (id) => id + STEAM_OFFSET;
export const steamSlug = (id) => `steam-game-${id}`;
const [, , NEWCOMER] = STEAM_GAMES;

const toOwned = (games) => ({
	game_count: games.length,
	games: games.map(({ id, name, recent }) => ({
		appid: toSteamApp(id),
		name,
		...(recent && { playtime_2weeks: 90 }),
	})),
});

// By custom name. Any other name belongs to nobody.
const STEAM_PROFILES = {
	collector: toOwned(STEAM_GAMES),
	hoarder: toOwned(BIG_LIBRARY),
	secretive: {},
};

function answerAsSteam({ pathname, searchParams }) {
	const names = Object.keys(STEAM_PROFILES);
	if (pathname.includes("ResolveVanityURL")) {
		const name = searchParams.get("vanityurl");
		if (name === "outage") return 503;
		return names.includes(name)
			? { response: { success: 1, steamid: String(names.indexOf(name)) } }
			: { response: { success: 42 } };
	}
	const name = names[Number(searchParams.get("steamid"))];
	return { response: STEAM_PROFILES[name] };
}

const popular = (page) =>
	Array.from({ length: 20 }, (_, i) => ({
		id: page * 1000 + i,
		slug: `popular-${page * 1000 + i}`,
		name: `Popular ${page}-${i}`,
		background_image: "https://media.rawg.io/media/games/cover.jpg",
		released: "2026-01-02",
	}));

const GAME_NAME = "Grand Theft </script> Auto";

// Matches by name, among GAME and the first page of popular games
function search(query, page) {
	if (query === OUTAGE_SEARCH) return 502;
	if (page > 1) return 404;
	const games = [
		{
			id: GAME,
			name: GAME_NAME,
			background_image: null,
			released: "2013-09-17",
		},
		...popular(1),
	];
	const wanted = query.toLowerCase();
	return {
		results: games.filter(({ name }) => name.toLowerCase().includes(wanted)),
	};
}

// For "Pick for me". Every game is a puzzle.
const traits = (ids) => ({
	results: ids.split(",").map((id) => ({
		id: Number(id),
		genres: [{ slug: "puzzle" }],
		tags: [],
	})),
});

function answer({ pathname, searchParams }) {
	if (pathname === `/api/games/${steamSlug(NEWCOMER.id)}`) {
		return { id: NEWCOMER.id, name: NEWCOMER.name, released: "2020-03-04" };
	}
	const id = Number(pathname.split("/")[3]);
	const piled = PILE.find((game) => pathname === `/api/games/${game.id}`);
	if (piled) {
		const cover = `https://media.rawg.io/media/games/${id}/cover.jpg`;
		return { id, name: piled.name, background_image: cover };
	}
	if (isPlainGame(id)) {
		if (pathname.endsWith("/screenshots")) {
			return {
				results: [1, 2, 3, 4, 5, 6].map((i) => ({
					id: i,
					image: `https://media.rawg.io/media/screenshots/${i}/shot.jpg`,
				})),
			};
		}
		if (pathname.endsWith("/game-series")) {
			const next = id + 1;
			return { results: [{ id: next, name: `Plain game ${next}` }] };
		}
		if (pathname !== `/api/games/${id}`) return 404;
		return {
			id,
			name: `Plain game ${id}`,
			description: "On the shelf.",
			background_image: `https://media.rawg.io/media/games/${id}/cover.jpg`,
		};
	}
	switch (pathname) {
		case "/api/games":
			if (searchParams.has("ids")) return traits(searchParams.get("ids"));
			return searchParams.has("search")
				? search(searchParams.get("search"), Number(searchParams.get("page")))
				: { results: popular(Number(searchParams.get("page"))) };
		case `/api/games/${GAME}`:
			return {
				id: GAME,
				name: GAME_NAME,
				description: "<p>Los Santos is huge.</p>",
				released: "2013-09-17",
				background_image: "https://media.rawg.io/media/games/gta.jpg",
				genres: [{ name: "Action" }],
				platforms: [{ platform: { name: "PC" } }],
			};
		case `/api/games/${QUIET_GAME}`:
			return { id: QUIET_GAME, name: "Popular 1-0", description: "Quiet." };
		case `/api/games/${OUTAGE_GAME}`:
			return 502;
		default:
			return 404;
	}
}

const ART_SLUG = `popular-${ART_GAME}`;

// How long GAME takes, whose ID on IGDB is in pages.mjs
export const GAME_ON_IGDB = 2;
// The rest of the pile on the home page (lib/example-pile.ts), with GAME
export const PILE = [
	{ id: 4200, igdbId: 11, name: "Portal 2", hours: 10 },
	{ id: 1004298, igdbId: 12, name: "007 First Light", hours: 17 },
	{ id: 9767, igdbId: 13, name: "Hollow Knight", hours: 37 },
	{ id: 10419, igdbId: 14, name: "Subnautica", hours: 51 },
	{ id: 28, igdbId: 15, name: "Red Dead Redemption 2", hours: 90 },
];
const TIMES = [{ igdbId: GAME_ON_IGDB, hours: 32 }, ...PILE].map(
	({ igdbId, hours }) => ({
		game_id: igdbId,
		normally: hours * 60 * 60,
		count: 40,
	}),
);

// Only has a picture of ART_GAME, so every other game keeps RAWG's
function answerAsIgdb({ hostname, pathname }, body) {
	switch (hostname) {
		case "id.twitch.tv":
			return { access_token: "fake", expires_in: 5_000_000 };
		case "query.wikidata.org": {
			const link = { rawg: { value: ART_SLUG }, igdb: { value: "art-game" } };
			const asked = new URLSearchParams(body).get("query");
			if (asked.includes("P1733")) {
				const app = { value: String(toSteamApp(NEWCOMER.id)) };
				const rawg = { value: steamSlug(NEWCOMER.id) };
				const row = { app, rawg, years: { value: "2020" } };
				const isAsked = asked.includes(`"${app.value}"`);
				return { results: { bindings: isAsked ? [row] : [] } };
			}
			return {
				results: { bindings: asked.includes(`"${ART_SLUG}"`) ? [link] : [] },
			};
		}
		case "api.igdb.com":
			if (pathname.endsWith("/game_time_to_beats")) {
				const ids = /game_id = \(([\d,]+)\)/.exec(body)[1].split(",");
				return TIMES.filter(({ game_id }) => ids.includes(String(game_id)));
			}
			return String(body).includes('"art-game"')
				? [
						{
							id: 1,
							slug: "art-game",
							name: "Popular 1-6",
							cover: { image_id: ART_IMAGE },
						},
					]
				: [];
		default:
			return null;
	}
}

globalThis.fetch = async (input, init) => {
	const url = new URL(input instanceof Request ? input.url : input);
	const fromIgdb = answerAsIgdb(url, init?.body);
	if (fromIgdb) return Response.json(fromIgdb);
	const answers = {
		"api.rawg.io": answer,
		"api.steampowered.com": answerAsSteam,
	};
	if (!(url.hostname in answers)) return realFetch(input, init);
	const body = answers[url.hostname](url);
	return typeof body === "number"
		? new Response("{}", { status: body })
		: Response.json(body);
};
