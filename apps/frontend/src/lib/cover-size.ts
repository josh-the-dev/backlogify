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

/**
 * The same cover at a size fit for where it's shown. Originals can be several
 * megabytes, which adds up in a library of hundreds. Covers from anywhere else
 * are left alone.
 */
export function coverSources(coverUrl: string, size: CoverSize) {
	const path = coverUrl.startsWith(RAWG_MEDIA)
		? coverUrl.slice(RAWG_MEDIA.length)
		: "";
	if (!/^(games|screenshots)\//.test(path)) return { src: coverUrl };

	const [normal, sharp] = WIDTHS[size];
	const at = (width: number) => `${RAWG_MEDIA}resize/${width}/-/${path}`;
	return { src: at(normal), srcSet: `${at(sharp)} 2x` };
}
