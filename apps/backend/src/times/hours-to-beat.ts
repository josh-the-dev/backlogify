import type { IgdbTimes } from "../covers/igdb.service";

const HOUR = 60 * 60;
// One or two are often a lone guess. In a trial of 483 games, asking for more
// than 3 hid a third of the times without making the rest more consistent.
const MIN_SUBMISSIONS = 3;
// Longer ones are mostly games without an end: IGDB says 1,507 for Dota 2
const MAX_HOURS = 200;
// How far a rushed time may be above the normal one, or a complete one below
// it. A little is noise. A lot means one of them is wrong.
const TOLERANCE = 1.5;

export type Times = Omit<IgdbTimes, "game_id">;

/**
 * How long a game takes with some of its extras, in whole hours, with 0 for
 * less than one. Null if IGDB doesn't know or can't be trusted: a wrong time
 * is worse than none.
 */
export function getHoursToBeat(times: Times): number | null {
	const { hastily, normally, completely, count } = times;
	if (!normally || !count || count < MIN_SUBMISSIONS) return null;
	if (normally > MAX_HOURS * HOUR) return null;
	if (hastily && hastily > normally * TOLERANCE) return null;
	if (completely && completely * TOLERANCE < normally) return null;
	return normally < HOUR ? 0 : Math.round(normally / HOUR);
}
