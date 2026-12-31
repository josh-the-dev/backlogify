import { describe, expect, it } from "vitest";
import { coverSources } from "./cover-size";

describe("coverSources", () => {
	it("asks RAWG for a small copy, and a sharper one for dense screens", () => {
		expect(
			coverSources("https://media.rawg.io/media/games/456/a.jpg", "tile"),
		).toEqual({
			src: "https://media.rawg.io/media/resize/420/-/games/456/a.jpg",
			srcSet: "https://media.rawg.io/media/resize/640/-/games/456/a.jpg 2x",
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
