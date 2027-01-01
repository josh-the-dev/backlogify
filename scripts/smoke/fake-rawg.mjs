// Preloaded into the backend for the smoke and browser tests (node --import),
// so they neither depend on RAWG being up nor spend its monthly quota. Stands
// in for IGDB and Wikidata too.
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

function answer({ pathname, searchParams }) {
	const id = Number(pathname.split("/")[3]);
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

// Only knows ART_GAME, so every other game keeps RAWG's picture
function findArt(hostname, body) {
	switch (hostname) {
		case "id.twitch.tv":
			return { access_token: "fake", expires_in: 5_000_000 };
		case "query.wikidata.org": {
			const link = { rawg: { value: ART_SLUG }, igdb: { value: "art-game" } };
			const asked = new URLSearchParams(body).get("query");
			return {
				results: { bindings: asked.includes(`"${ART_SLUG}"`) ? [link] : [] },
			};
		}
		case "api.igdb.com":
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
	const art = findArt(url.hostname, init?.body);
	if (art) return Response.json(art);
	if (url.hostname !== "api.rawg.io") return realFetch(input, init);
	const body = answer(url);
	return typeof body === "number"
		? new Response("{}", { status: body })
		: Response.json(body);
};
