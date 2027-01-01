import type { MatchedBy } from "../database/schema";

/** What RAWG says about a game, as far as matching needs it. */
export interface RawgFacts {
	id: string;
	slug?: string;
	name: string;
	/** YYYY-MM-DD */
	released: string | null;
}

/** A game on IGDB, with the fields in IGDB_GAME_FIELDS. */
export interface IgdbGame {
	id: number;
	name: string;
	slug: string;
	version_parent?: number;
	/** Unix time, in seconds */
	first_release_date?: number;
	release_dates?: { y?: number }[];
	cover?: { image_id: string };
}

export const IGDB_GAME_FIELDS =
	"fields name,slug,version_parent,first_release_date,release_dates.y,cover.image_id;";

export interface CoverMatch {
	igdbId: number;
	imageId: string;
	matchedBy: MatchedBy;
	/** IGDB's name, and whether both it and the year agree with RAWG */
	name: string;
	certain: boolean;
}

const ROMAN: Record<string, string> = {
	ii: "2",
	iii: "3",
	iv: "4",
	v: "5",
	vi: "6",
	vii: "7",
	viii: "8",
	ix: "9",
};

/**
 * A name without the details the two sites write differently: case, accents,
 * punctuation, "the", Roman numerals and the year RAWG adds to some names.
 */
export function comparableName(name: string): string {
	return name
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.replace(/\((19|20)\d\d\)/g, " ")
		.replace(/&/g, " and ")
		.replace(/['’.™®]/g, "")
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim()
		.split(" ")
		.map((word) => ROMAN[word] ?? word)
		.filter((word) => word !== "the")
		.join(" ");
}

export function hasSameName(game: RawgFacts, candidate: IgdbGame): boolean {
	const name = comparableName(game.name);
	return name !== "" && name === comparableName(candidate.name);
}

function hasSameYear(game: RawgFacts, candidate: IgdbGame): boolean {
	const year = Number(game.released?.slice(0, 4));
	if (!year) return false;
	const { first_release_date: first, release_dates: dates = [] } = candidate;
	return (
		dates.some(({ y }) => y === year) ||
		(first !== undefined && new Date(first * 1000).getUTCFullYear() === year)
	);
}

const isCertain = (game: RawgFacts, candidate: IgdbGame) =>
	hasSameName(game, candidate) && hasSameYear(game, candidate);

/**
 * The one candidate that is this game, or null if that isn't clear, since a
 * wrong cover is worse than a cropped one. The same name and year always will
 * do. Wikidata's links need only one of them. RAWG's Steam links need the
 * year, as some lead to a later game with the same name. Ones found by name
 * need both.
 */
export function chooseGame(
	game: RawgFacts,
	candidates: IgdbGame[],
	foundBy: MatchedBy,
): IgdbGame | null {
	const withCover = candidates.filter(({ cover }) =>
		// It becomes part of a URL
		/^\w+$/.test(cover?.image_id ?? ""),
	);
	const certain = withCover.filter((candidate) => isCertain(game, candidate));
	if (certain.length > 0 || foundBy === "name") {
		return certain.length === 1 ? certain[0] : null;
	}
	const likely = withCover.filter(
		(candidate) =>
			hasSameYear(game, candidate) ||
			(foundBy === "wikidata" && hasSameName(game, candidate)),
	);
	return likely.length === 1 ? likely[0] : null;
}

export function toMatch(
	game: RawgFacts,
	chosen: IgdbGame | null,
	matchedBy: MatchedBy,
): CoverMatch | null {
	if (!chosen?.cover) return null;
	return {
		igdbId: chosen.id,
		imageId: chosen.cover.image_id,
		matchedBy,
		name: chosen.name,
		certain: isCertain(game, chosen),
	};
}
