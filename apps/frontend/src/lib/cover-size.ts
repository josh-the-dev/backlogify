const RAWG_MEDIA = "https://media.rawg.io/media/";

/* Widths RAWG offers. Covers are landscape and cropped to 3:4, so the height is
   what counts: a 16:9 cover 420 wide is 236 high. */
const WIDTHS = {
	/** Grid tiles, up to about 170 x 227 */
	tile: [420, 640],
	/** List rows, about 40 x 56 */
	thumb: [200, 200],
	/** The game's own page, up to 208 x 277 */
	page: [640, 1280],
} as const;

export type CoverSize = keyof typeof WIDTHS;

export interface CoverSource {
	src: string;
	srcSet?: string;
}

/**
 * Pictures to try in turn: IGDB's box art, then RAWG's small copy, then its
 * original. Box art can vanish, and RAWG might not have a copy of every cover.
 * Without a size, RAWG's original is the only copy of it used.
 */
export function coverChoices(
	coverUrl: string | null,
	boxArtUrl: string | null | undefined,
	size?: CoverSize,
): CoverSource[] {
	const choices: CoverSource[] = [];
	if (boxArtUrl) choices.push(boxArtSources(boxArtUrl, size));
	if (coverUrl && size) choices.push(coverSources(coverUrl, size));
	if (coverUrl) choices.push({ src: coverUrl });
	return choices;
}

/* IGDB's sizes: cover_small is 90 x 128 at most, cover_big 264 x 374, and _2x
   doubles either. The backend sends cover_big. */
function boxArtSources(boxArtUrl: string, size?: CoverSize): CoverSource {
	const src =
		size === "thumb"
			? boxArtUrl.replace("/t_cover_big/", "/t_cover_small/")
			: boxArtUrl;
	const sharp = src.replace(/\/t_(cover_small|cover_big)\//, "/t_$1_2x/");
	// Both, as React preloads only what is in srcSet
	return { src, srcSet: `${src} 1x, ${sharp} 2x` };
}

/**
 * The same cover at a size fit for where it's shown. Originals can be several
 * megabytes, which adds up in a library of hundreds. Covers from anywhere else
 * are left alone.
 */
export function coverSources(coverUrl: string, size: CoverSize): CoverSource {
	const path = coverUrl.startsWith(RAWG_MEDIA)
		? coverUrl.slice(RAWG_MEDIA.length)
		: "";
	if (!/^(games|screenshots)\//.test(path)) return { src: coverUrl };

	const [normal, sharp] = WIDTHS[size];
	const at = (width: number) => `${RAWG_MEDIA}resize/${width}/-/${path}`;
	return { src: at(normal), srcSet: `${at(sharp)} 2x` };
}
