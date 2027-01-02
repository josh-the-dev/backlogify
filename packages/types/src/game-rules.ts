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
	/**
	 * Days (YYYY-MM-DD) it was finished before the latest time, in the order it
	 * was played, for its owner only. Null is a finish nobody knows the date of.
	 * Kept whatever the status.
	 */
	earlierFinishes: (string | null)[];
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
	earlierFinishes: [],
	pinnedAt: null,
	platforms: [],
};

/** The most earlier finishes a game can have. */
export const MAX_EARLIER_FINISHES = 50;

/** A change the rules don't allow. The message is safe to show. */
export class GameRuleError extends Error {
	override name = "GameRuleError";
}

export function canPin(status: GameStatus): boolean {
	return status === "backlog" || status === "playing";
}

/**
 * Whether a finished game is being played again. One that left played by way of
 * its status has its date kept aside instead, and isn't a replay.
 */
export function isReplaying(
	game: Pick<GameProgress, "status" | "previousFinishedAt" | "earlierFinishes">,
): boolean {
	return (
		game.status !== "played" &&
		!game.previousFinishedAt &&
		// Missing for a minute after a deploy, from a backend without replays
		game.earlierFinishes?.length > 0
	);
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
	if (update.replay !== undefined) {
		const { replay, ...rest } = update;
		if (rest.status || rest.earlierFinishes) {
			throw new GameRuleError("A replay can't be combined with that change");
		}
		return applyGameUpdate(
			replay ? startReplay(game) : stopReplay(game),
			rest,
			now,
		);
	}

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
		earlierFinishes: update.earlierFinishes ?? game.earlierFinishes,
		...finishDates(game, update, status, now),
	};
}

/** Files the finish away, so the next one gets a date of its own. */
function startReplay(game: GameProgress): GameProgress {
	if (game.status !== "played") {
		throw new GameRuleError("Only played games can be played again");
	}
	if (game.earlierFinishes.length >= MAX_EARLIER_FINISHES) {
		throw new GameRuleError("That game has too many finishes");
	}
	const finish = game.finishedAt && game.finishedAt.slice(0, 10);
	return {
		...game,
		status: "playing",
		finishedAt: null,
		earlierFinishes: [...game.earlierFinishes, finish],
	};
}

/** Back to how the game was before the replay. */
function stopReplay(game: GameProgress): GameProgress {
	if (!isReplaying(game)) {
		throw new GameRuleError("That game isn't being replayed");
	}
	const finish = game.earlierFinishes[game.earlierFinishes.length - 1];
	return {
		...game,
		status: "played",
		finishedAt: finish && toFinishDate(finish),
		earlierFinishes: game.earlierFinishes.slice(0, -1),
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
