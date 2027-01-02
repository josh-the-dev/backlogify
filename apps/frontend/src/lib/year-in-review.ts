import type { UserGame, YearGame } from "@backlogify/types";
import { yearSchema } from "@backlogify/types";
import { finishDay } from "./finish-date";

// What a year in review says. Everything comes from finish dates, which are
// calendar days read as written, so a game counts for the same year everywhere.
// Anything the dates can't back up is left out.

/** Fewer finishes than this are shown one by one, without a chart. */
const ENOUGH_FOR_STATS = 3;

const HOUR_MS = 3_600_000;

export interface YearSummary<T extends YearGame = YearGame> {
	year: number;
	/** In the order they were finished. A game finished twice is there twice. */
	games: T[];
	/** Null when there are too few finishes to say anything about them */
	stats: {
		/** Finishes in each month, January first */
		months: number[];
		/** 0 for January. Null unless one month beats all the others. */
		busiestMonth: number | null;
		/** Null if other games share the day, as nothing says which was first */
		first: T | null;
		last: T | null;
	} | null;
}

const yearOf = (game: { finishedAt: string }) =>
	Number(finishDay(game.finishedAt).slice(0, 4));
const monthOf = (game: { finishedAt: string }) =>
	Number(finishDay(game.finishedAt).slice(5, 7)) - 1;

type Finished<T> = T & { finishedAt: string };

const isFinished = <T extends { finishedAt: string | null }>(
	game: T,
): game is Finished<T> => game.finishedAt !== null;

/** Sums up the games finished in a year, ignoring any others. */
export function summarizeYear<T extends { finishedAt: string | null }>(
	games: (T & Omit<YearGame, "finishedAt">)[],
	year: number,
): YearSummary<Finished<T> & YearGame> {
	const finished = games
		.filter(isFinished)
		.filter((game) => yearOf(game) === year)
		.sort((a, b) =>
			finishDay(a.finishedAt).localeCompare(finishDay(b.finishedAt)),
		);
	if (finished.length < ENOUGH_FOR_STATS) {
		return { year, games: finished, stats: null };
	}

	const months = Array.from(
		{ length: 12 },
		(_, month) => finished.filter((game) => monthOf(game) === month).length,
	);
	const most = Math.max(...months);
	const isClear =
		most > 1 && months.filter((count) => count === most).length === 1;
	const aloneOnItsDay = (game: (typeof finished)[number]) => {
		const day = finishDay(game.finishedAt);
		const sameDay = finished.filter(
			(other) => finishDay(other.finishedAt) === day,
		);
		return sameDay.length === 1 ? game : null;
	};

	return {
		year,
		games: finished,
		stats: {
			months,
			busiestMonth: isClear ? months.indexOf(most) : null,
			first: aloneOnItsDay(finished[0]),
			last: aloneOnItsDay(finished[finished.length - 1]),
		},
	};
}

/** Played games no year can count, as nobody has said when they were finished. */
export function findUndated(games: UserGame[]): UserGame[] {
	return games.filter((game) => game.status === "played" && !game.finishedAt);
}

/** Years worth a visit, newest first: this one, the last, and any with a finish. */
export function listYears(
	games: { finishedAt: string | null }[],
	currentYear: number,
): number[] {
	const dated = games.filter(isFinished).map(yearOf);
	return [...new Set([currentYear, currentYear - 1, ...dated])]
		.filter((year) => year <= currentYear)
		.sort((a, b) => b - a);
}

/** The year people look back on: in January, that is still the last one. */
export function yearToReview(today: { year: number; month: number }): number {
	return today.month === 0 ? today.year - 1 : today.year;
}

/** Whether it is the time of year to bring it up. */
export function isReviewSeason({ month }: { month: number }): boolean {
	return month === 11 || month === 0;
}

/**
 * Whether a year has ended everywhere. A picture can't know where its viewer
 * is, and the last place to reach New Year is 12 hours behind UTC.
 */
export function isOverEverywhere(year: number, now: Date): boolean {
	return now.getTime() >= Date.UTC(year + 1, 0, 1) + 12 * HOUR_MS;
}

/** A year from the URL, or null for anything else, such as one yet to start. */
export function parseYear(text: string, now = new Date()): number | null {
	if (!/^\d{4}$/.test(text)) return null;
	const year = yearSchema.safeParse(text);
	// The first place to reach New Year is 14 hours ahead of UTC
	const latest = new Date(now.getTime() + 14 * HOUR_MS).getUTCFullYear();
	return year.success && year.data <= latest ? year.data : null;
}

/** How many different games a list of finishes has. */
export const countGames = (finishes: { externalServiceId: string }[]) =>
	new Set(finishes.map((game) => game.externalServiceId)).size;

/**
 * "18 games finished", and in words while there are few. "19 finishes, 18
 * games" if any was finished more than once.
 */
export function describeFinishes(
	finishes: { externalServiceId: string }[],
): string {
	const count = finishes.length;
	const games = countGames(finishes);
	if (games < count) {
		return `${count} finishes, ${games} ${games === 1 ? "game" : "games"}`;
	}
	if (count === 1) return "One game finished";
	if (count === 2) return "Two games finished";
	return `${count} games finished`;
}

/**
 * Changes whenever the card would, so that sites which keep a copy of it fetch
 * the new one. It is no secret: the page already shows all of this.
 */
export function cardVersion(
	games: YearGame[],
	username: string | null,
	isOver: boolean,
): string {
	const text = JSON.stringify([
		username,
		isOver,
		games.map(({ name, finishedAt }) => [name, finishDay(finishedAt)]),
	]);
	// FNV-1a
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
	}
	return (hash >>> 0).toString(36);
}
