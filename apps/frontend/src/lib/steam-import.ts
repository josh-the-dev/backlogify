import type { AddUserGame, GameStatus, SteamGame } from "@backlogify/types";

/** What someone has picked so far, by RAWG ID. */
export interface ImportChoices {
	picked: ReadonlySet<number>;
	/** Only those that differ from the suggestion */
	statuses: ReadonlyMap<number, GameStatus>;
}

export const NO_CHOICES: ImportChoices = {
	picked: new Set(),
	statuses: new Map(),
};

/** Playtime says nothing about finishing a game, so that is never suggested. */
export const suggestedStatus = (game: SteamGame): GameStatus =>
	game.playedRecently ? "playing" : "backlog";

export const chosenStatus = (choices: ImportChoices, game: SteamGame) =>
	choices.statuses.get(game.game.id) ?? suggestedStatus(game);

export function pick(
	choices: ImportChoices,
	ids: number[],
	isPicked: boolean,
): ImportChoices {
	const picked = new Set(choices.picked);
	for (const id of ids) {
		if (isPicked) picked.add(id);
		else picked.delete(id);
	}
	return { ...choices, picked };
}

export function setStatus(
	choices: ImportChoices,
	id: number,
	status: GameStatus,
): ImportChoices {
	return { ...choices, statuses: new Map(choices.statuses).set(id, status) };
}

/** What to send. Leaves out games that joined the library in the meantime. */
export function toImport(
	games: SteamGame[],
	choices: ImportChoices,
	owned: ReadonlySet<string>,
): AddUserGame[] {
	return games
		.map((game) => ({
			id: game.game.id,
			externalServiceId: String(game.game.id),
			status: chosenStatus(choices, game),
		}))
		.filter(
			({ id, externalServiceId }) =>
				choices.picked.has(id) && !owned.has(externalServiceId),
		)
		.map(({ externalServiceId, status }) => ({ externalServiceId, status }));
}

const comparable = (name: string) =>
	name
		.normalize("NFD")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]/gu, "");

/** Whether Steam's name is different enough to show both. */
export const hasOtherName = ({ steamName, game }: SteamGame) =>
	comparable(steamName) !== comparable(game.name);

/** Games whose name on either site contains the search. */
export function searchSteamGames(games: SteamGame[], q: string): SteamGame[] {
	const wanted = comparable(q);
	return games.filter(
		({ steamName, game }) =>
			comparable(steamName).includes(wanted) ||
			comparable(game.name).includes(wanted),
	);
}
