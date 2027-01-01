import { describe, expect, it } from "vitest";
import { coverChoices, coverSources } from "./cover-size";

describe("coverSources", () => {
	it("asks RAWG for a small copy, and a sharper one for dense screens", () => {
		expect(
			coverSources("https://media.rawg.io/media/games/456/a.jpg", "tile"),
		).toEqual({
			src: "https://media.rawg.io/media/resize/420/-/games/456/a.jpg",
			srcSet: "https://media.rawg.io/media/resize/640/-/games/456/a.jpg 2x",
		});
	});

	it("asks for sharper copies on the game's own page", () => {
		expect(
			coverSources("https://media.rawg.io/media/games/456/a.jpg", "page"),
		).toEqual({
			src: "https://media.rawg.io/media/resize/640/-/games/456/a.jpg",
			srcSet: "https://media.rawg.io/media/resize/1280/-/games/456/a.jpg 2x",
		});
	});

	it.each([
		"https://media.rawg.io/media/resize/420/-/games/456/a.jpg",
		"https://media.rawg.io/media/crop/600/400/games/456/a.jpg",
		"https://images.example.com/media/games/456/a.jpg",
	])("leaves %s alone", (url) => {
		expect(coverSources(url, "thumb")).toEqual({ src: url });
	});
});

describe("coverChoices", () => {
	const RAWG = "https://media.rawg.io/media/games/456/a.jpg";
	const SMALL = "https://media.rawg.io/media/resize/420/-/games/456/a.jpg";
	const IGDB = "https://images.igdb.com/igdb/image/upload";
	const ART = `${IGDB}/t_cover_big/co1.jpg`;
	const urls = (...args: Parameters<typeof coverChoices>) =>
		coverChoices(...args).map(({ src }) => src);

	it("tries box art, then RAWG's small copy, then its original", () => {
		expect(urls(RAWG, ART, "tile")).toEqual([ART, SMALL, RAWG]);
	});

	it("is RAWG alone without box art, as from an older backend", () => {
		for (const none of [null, undefined]) {
			expect(urls(RAWG, none, "tile")).toEqual([SMALL, RAWG]);
			expect(urls(RAWG, none)).toEqual([RAWG]);
		}
	});

	it("copes with either or both missing", () => {
		expect(urls(null, ART, "tile")).toEqual([ART]);
		expect(urls(null, null, "tile")).toEqual([]);
	});

	it("fits box art to its place, with a sharper copy", () => {
		expect(coverChoices(null, ART, "page")).toEqual([
			{ src: ART, srcSet: `${ART} 1x, ${IGDB}/t_cover_big_2x/co1.jpg 2x` },
		]);
		expect(coverChoices(null, ART, "thumb")).toEqual([
			{
				src: `${IGDB}/t_cover_small/co1.jpg`,
				srcSet: `${IGDB}/t_cover_small/co1.jpg 1x, ${IGDB}/t_cover_small_2x/co1.jpg 2x`,
			},
		]);
	});
});
