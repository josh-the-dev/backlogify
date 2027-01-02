import type { GameStatus, UpdateUserGame } from "./index.js";
import { toPlatforms, type Platform } from "./platforms.js";

/** The parts of a library entry that the rules below decide. */
export interface GameProgress {
	status: GameStatus;
	note: string | null;
	/** Only played games have one, and even they may not */
	finishedAt: string | null;
	/** A finish date kept aside while the game isn't played, for its owner only */
	previousFinishedAt: string | null;
	/** Only backlog and playing games can hold the Up next slot */
	pinnedAt: string | null;
	/** In the order of PLATFORMS. Kept whatever the status, for its owner only */
	platforms: Platform[];
}

/** How every game starts out, before its first status is applied. */
export const NEW_GAME: Readonly<GameProgress> = {
	status: "backlog",
	note: null,
	finishedAt: null,
	previousFinishedAt: null,
	pinnedAt: null,
	platforms: [],
};

/** A change the rules don't allow. The message is safe to show. */
export class GameRuleError extends Error {
	override name = "GameRuleError";
}

export function canPin(status: GameStatus): boolean {
	return status === "backlog" || status === "playing";
}

/**
 * Finish dates are calendar days, stored as midnight UTC and always read as
 * UTC. An instant would be a different day depending on who is looking.
 * Takes the day as written, so an offset can't move it.
 */
export function toFinishDate(date: string): string {
	return `${date.slice(0, 10)}T00:00:00.000Z`;
}

/**
 * The one place that decides what an update does to a game. The backend saves
 * the result and the frontend shows it before the backend answers. Database
 * check constraints back up the pin and finish date rules.
 *
 * Pinning also takes the slot from the user's other games, which is up to the
 * caller.
 */
export function applyGameUpdate(
	game: GameProgress,
	update: UpdateUserGame,
	now: Date,
): GameProgress {
	const status = update.status ?? game.status;

	if (update.pinned && !canPin(status)) {
		throw new GameRuleError("Only backlog and playing games can be pinned");
	}
	if (update.finishedAt && status !== "played") {
		throw new GameRuleError("Only played games can have a finish date");
	}

	return {
		status,
		note: update.note === undefined ? game.note : update.note,
		pinnedAt: pinnedAt(game, update, status, now),
		platforms: update.platforms
			? toPlatforms(update.platforms)
			: game.platforms,
		...finishDates(game, update, status, now),
	};
}

function pinnedAt(
	game: GameProgress,
	update: UpdateUserGame,
	status: GameStatus,
	now: Date,
): string | null {
	// Pausing, finishing or abandoning a game frees the Up next slot
	if (!canPin(status) || update.pinned === false) return null;
	if (update.pinned) return game.pinnedAt ?? now.toISOString();
	return game.pinnedAt;
}

function finishDates(
	game: GameProgress,
	update: UpdateUserGame,
	status: GameStatus,
	now: Date,
): Pick<GameProgress, "finishedAt" | "previousFinishedAt"> {
	const wasPlayed = game.status === "played";

	if (status !== "played") {
		// Kept aside, so moving a game off Played by accident loses nothing
		return {
			finishedAt: null,
			previousFinishedAt: wasPlayed ? game.finishedAt : game.previousFinishedAt,
		};
	}

	let finishedAt: string | null;
	if (update.finishedAt !== undefined) {
		finishedAt = update.finishedAt && toFinishDate(update.finishedAt);
	} else if (wasPlayed) {
		finishedAt = game.finishedAt;
	} else {
		finishedAt = game.previousFinishedAt ?? toFinishDate(now.toISOString());
	}
	return { finishedAt, previousFinishedAt: null };
}
