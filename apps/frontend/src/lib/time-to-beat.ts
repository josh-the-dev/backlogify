import type { UserGame } from "@backlogify/types";

const plural = (count: number, one: string, many: string) =>
	count === 1 ? one : many;

/** "About 37 hours". The backend sends 0 for less than one. */
export function formatHours(hours: number): string {
	if (hours === 0) return "Under an hour";
	// Always the same format, as the server can't know the visitor's
	return `About ${hours.toLocaleString("en")} ${plural(hours, "hour", "hours")}`;
}

/** "37h", for where there is little room. */
export function formatShortHours(hours: number): string {
	return hours === 0 ? "<1h" : `${hours}h`;
}

/** Only worth knowing about games someone has yet to finish. */
export function getHoursLeft(
	game: Pick<UserGame, "status" | "hoursToBeat">,
): number | null {
	const isUnfinished = game.status === "backlog" || game.status === "playing";
	return isUnfinished ? game.hoursToBeat : null;
}

// Adding up averages isn't exact, so a large total shouldn't look it
const roundTotal = (hours: number) =>
	hours < 100 ? hours : Math.round(hours / 10) * 10;

/**
 * How long the backlog takes, or null if no game in it has a time. Games
 * without one are never guessed at: it says how many were counted instead.
 */
export function describeBacklogHours(games: UserGame[]): string | null {
	const backlog = games.filter(({ status }) => status === "backlog");
	const times = backlog.flatMap(({ hoursToBeat }) => hoursToBeat ?? []);
	if (times.length === 0) return null;

	const total = times.reduce((sum, hours) => sum + hours, 0);
	const sentence = `${formatHours(roundTotal(total))} in your backlog`;
	const unknown = backlog.length - times.length;
	if (unknown === 0) return `${sentence}.`;
	const rest = plural(unknown, "The other one has", "The rest have");
	return `${sentence}, counting ${times.length} of ${backlog.length} games. ${rest} no known time.`;
}
