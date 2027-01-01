import type { GameDetails, PublicGame } from "@backlogify/types";

/** The pile on the home page. Only names are kept here, as the rest is IGDB's. */
export const EXAMPLE_GAMES = [
	{ id: "4200", name: "Portal 2" },
	{ id: "1004298", name: "007 First Light" },
	{ id: "9767", name: "Hollow Knight" },
	{ id: "10419", name: "Subnautica" },
	{ id: "28", name: "Red Dead Redemption 2" },
	{ id: "3498", name: "Grand Theft Auto V" },
] as const;

export type ExampleId = (typeof EXAMPLE_GAMES)[number]["id"];

/** Already pulled out of the pile when the page opens */
export const FIRST_PICK: ExampleId = "9767";

/** What the backend knows about a game in the pile. */
export type ExampleDetails = Pick<
	GameDetails,
	"coverUrl" | "boxArtUrl" | "hoursToBeat"
>;

/** By game ID. Games whose lookup failed or took too long are missing. */
export type ExamplePile = Partial<Record<string, ExampleDetails>>;

export interface PileGame {
	id: string;
	name: string;
	hoursToBeat: number | null;
}

/** All the times or none, as a pile with gaps would be wrong about its size. */
export function stackPile(details: ExamplePile): PileGame[] {
	const games = EXAMPLE_GAMES.map(({ id, name }) => ({
		id,
		name,
		// An old backend may leave it out
		hoursToBeat: details[id]?.hoursToBeat ?? null,
	}));
	const isComplete = games.every(({ hoursToBeat }) => hoursToBeat !== null);
	return isComplete
		? games
		: games.map((game) => ({ ...game, hoursToBeat: null }));
}

/** To the nearest ten, or null if the times aren't known. */
export function totalHours(pile: PileGame[]): number | null {
	let total = 0;
	for (const { hoursToBeat } of pile) {
		if (hoursToBeat === null) return null;
		total += hoursToBeat;
	}
	return Math.round(total / 10) * 10;
}

/** In pixels: longer games are thicker. All the same without times. */
export function caseHeight(hours: number | null): number {
	return hours === null ? 58 : Math.round(30 + Math.min(hours, 200) * 0.52);
}

/**
 * A game from the pile as My Games would show it, or null if there is no cover
 * to show.
 */
export function toExampleGame(
	details: ExamplePile,
	id: ExampleId,
	status: PublicGame["status"],
): PublicGame | null {
	const game = EXAMPLE_GAMES.find((example) => example.id === id);
	const { coverUrl = null, boxArtUrl = null } = details[id] ?? {};
	if (!game || (!coverUrl && !boxArtUrl)) return null;
	return {
		id,
		externalServiceId: id,
		name: game.name,
		status,
		coverUrl,
		boxArtUrl,
		pinnedAt: null,
		finishedAt: null,
		addedAt: "2026-01-01T00:00:00.000Z",
	};
}
