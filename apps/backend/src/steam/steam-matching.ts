import { comparableName } from "../covers/cover-matching";

/** A link from a Steam game to one on RAWG, and what RAWG says about it. */
export interface RawgLink {
	rawgId: string | null;
	/** When RAWG was asked about it. Without a RAWG ID, it has no such game. */
	checkedAt: Date | null;
	name: string | null;
	/** YYYY-MM-DD */
	released: string | null;
	/** When Wikidata says the game came out */
	years: number[];
}

/**
 * How far apart the two years may be when the names agree. Early access, ports
 * and remasters explain a few years. More is often a later game with the same
 * name, as with Trackmania (2020) and TrackMania (2010).
 */
const MAX_YEARS_APART = 3;

function hasSameName(steamName: string, link: RawgLink): boolean {
	const name = comparableName(steamName);
	return name !== "" && name === comparableName(link.name ?? "");
}

/** Null if either side doesn't know the year. */
function yearsApart({ released, years }: RawgLink): number | null {
	const year = Number(released?.slice(0, 4));
	if (!year || years.length === 0) return null;
	return Math.min(...years.map((other) => Math.abs(other - year)));
}

/** Good enough for the only game Wikidata links to. */
function isLikely(steamName: string, link: RawgLink): boolean {
	const apart = yearsApart(link);
	if (apart === 0) return true;
	return hasSameName(steamName, link) && (apart ?? 0) <= MAX_YEARS_APART;
}

const isCertain = (steamName: string, link: RawgLink) =>
	hasSameName(steamName, link) && yearsApart(link) === 0;

/**
 * The RAWG game that a Steam game is, or null if that isn't clear, since a
 * wrong game is worse than a missing one. Some of Wikidata's links are wrong,
 * so the name or the year has to agree as well. If it links to several games,
 * only one may agree on both.
 */
export function chooseRawgGame<T extends RawgLink>(
	steamName: string,
	links: T[],
): T | null {
	// Nobody can tell yet if it is the right one of several
	if (links.some(({ rawgId, checkedAt }) => !rawgId && !checkedAt)) return null;
	const byId = new Map(links.map((link) => [link.rawgId, link]));
	// Games RAWG doesn't have still count as other candidates
	const agrees = byId.size === 1 ? isLikely : isCertain;
	const games = [...byId.values()].filter(({ rawgId }) => rawgId);
	const chosen = games.filter((game) => agrees(steamName, game));
	return chosen.length === 1 ? chosen[0] : null;
}
