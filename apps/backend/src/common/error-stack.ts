import { DrizzleQueryError } from "drizzle-orm";
import { DatabaseError } from "pg";

/**
 * An error's stack, for the logs. A failed query's message lists its values,
 * which can be private notes and user IDs, and Postgres can quote them too, so
 * those errors are described without them.
 */
export function errorStack(error: unknown): string {
	if (!(error instanceof Error)) return String(error);
	if (!(error instanceof DrizzleQueryError))
		return error.stack ?? error.message;

	const { cause, message, query, stack = "" } = error;
	const reason =
		cause instanceof DatabaseError
			? `Postgres error ${cause.code}${cause.constraint ? ` (${cause.constraint})` : ""}`
			: (cause?.message ?? "unknown reason");
	// Cut by the message's length, since a note could look like a stack
	const at = stack.indexOf(message);
	const frames = at === -1 ? "" : stack.slice(at + message.length);
	return `Failed query: ${query}\n${reason}${frames}`;
}
