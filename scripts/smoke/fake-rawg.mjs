// Preloaded into the backend for the smoke test (node --import), so page
// checks neither depend on RAWG being up nor spend its monthly quota.
const realFetch = globalThis.fetch;

export const GAME = 3498;
export const QUIET_GAME = 1000;
export const MISSING_GAME = 404404;
export const OUTAGE_GAME = 503503;

const popular = (page) =>
	Array.from({ length: 20 }, (_, i) => ({
		id: page * 1000 + i,
		name: `Popular ${page}-${i}`,
		background_image: "https://media.rawg.io/media/games/cover.jpg",
		released: "2026-01-02",
	}));

function answer({ pathname, searchParams }) {
	switch (pathname) {
		case "/api/games":
			return { results: popular(Number(searchParams.get("page"))) };
		case `/api/games/${GAME}`:
			return {
				id: GAME,
				name: "Grand Theft </script> Auto",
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

globalThis.fetch = async (input, init) => {
	const url = new URL(input instanceof Request ? input.url : input);
	if (url.hostname !== "api.rawg.io") return realFetch(input, init);
	const body = answer(url);
	return typeof body === "number"
		? new Response("{}", { status: body })
		: Response.json(body);
};
