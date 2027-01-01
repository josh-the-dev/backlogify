import { UnauthorizedException } from "@nestjs/common";
import { eq, lt, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
	deletedUsers,
	sharedYears,
	userGames,
	userProfiles,
} from "../database/schema";
import type * as schema from "../database/schema";

type Database = NodePgDatabase<typeof schema>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** The key of the advisory lock that makes changes to one user's data queue. */
export const userLockKey = (userId: string) =>
	sql`hashtextextended(${userId}, 0)`;

/**
 * Removes everything saved for an account. Safe to repeat, and once it is
 * done nothing more can be saved for that account.
 */
export async function deleteAccount(
	db: Database,
	userId: string,
): Promise<{ games: number; profiles: number }> {
	return db.transaction(async (tx) => {
		// Waits for a write that has passed assertAccountExists, so its row is
		// there to be deleted
		await tx.execute(sql`SELECT pg_advisory_xact_lock(${userLockKey(userId)})`);
		await tx.insert(deletedUsers).values({ userId }).onConflictDoNothing();
		const games = await tx
			.delete(userGames)
			.where(eq(userGames.userId, userId));
		const profiles = await tx
			.delete(userProfiles)
			.where(eq(userProfiles.userId, userId));
		await tx.delete(sharedYears).where(eq(sharedYears.userId, userId));
		// Their session tokens expired long ago
		await tx
			.delete(deletedUsers)
			.where(lt(deletedUsers.deletedAt, sql`now() - interval '1 day'`));
		return { games: games.rowCount ?? 0, profiles: profiles.rowCount ?? 0 };
	});
}

/**
 * Call in the transaction that creates a row for a user. Tokens are verified
 * without asking Clerk, so one still works for up to a minute after its
 * account is deleted, and could bring back data nobody can remove.
 */
export async function assertAccountExists(tx: Transaction, userId: string) {
	// Shared, so a user's own writes don't hold each other up
	await tx.execute(
		sql`SELECT pg_advisory_xact_lock_shared(${userLockKey(userId)})`,
	);
	const [deleted] = await tx
		.select()
		.from(deletedUsers)
		.where(eq(deletedUsers.userId, userId));
	if (deleted) throw new UnauthorizedException("Account deleted");
}
