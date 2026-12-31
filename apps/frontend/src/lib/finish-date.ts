import { format, parseISO } from "date-fns";

// A finish date is a calendar day stored as midnight UTC (see toFinishDate in
// @backlogify/types). Reading it as an instant would show the day before to
// anyone west of UTC, so only the day part is ever used.

/** The day as YYYY-MM-DD, which is also what a date input takes. */
export function finishDay(finishedAt: string): string {
	return finishedAt.slice(0, 10);
}

export function formatFinishDate(finishedAt: string): string {
	return format(parseISO(finishDay(finishedAt)), "d MMM yyyy");
}

/** Today where the user is, as YYYY-MM-DD. */
export function localToday(now: Date = new Date()): string {
	return format(now, "yyyy-MM-dd");
}
