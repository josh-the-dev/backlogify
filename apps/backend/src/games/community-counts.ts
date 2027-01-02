import {
	COMMUNITY_MINIMUM,
	type GameCommunity,
	type GameStatus,
} from "@backlogify/types";

export interface StatusCount {
	/** RAWG game ID */
	id: string;
	status: GameStatus;
	people: number;
}

/** Counts by RAWG game ID. Games below the minimum are left out. */
export type CommunitySnapshot = Record<string, GameCommunity>;

export function noCommunity(): GameCommunity {
	return {
		people: 0,
		statuses: { backlog: 0, playing: 0, paused: 0, played: 0, abandoned: 0 },
	};
}

/**
 * Hides anything under the minimum. Rounding does it for the total and each
 * status alike, and stops people subtracting one number from another to find
 * what is hidden.
 */
function roundDown(people: number) {
	return people - (people % COMMUNITY_MINIMUM);
}

export function summarize(counts: StatusCount[]): CommunitySnapshot {
	const totals = new Map<string, number>();
	for (const { id, people } of counts) {
		totals.set(id, (totals.get(id) ?? 0) + people);
	}

	const snapshot: CommunitySnapshot = {};
	for (const [id, total] of totals) {
		if (total < COMMUNITY_MINIMUM) continue;
		snapshot[id] = { ...noCommunity(), people: roundDown(total) };
	}
	for (const { id, status, people } of counts) {
		if (snapshot[id]) snapshot[id].statuses[status] = roundDown(people);
	}
	return snapshot;
}
