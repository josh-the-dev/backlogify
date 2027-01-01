import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { sharedYears, userGames, userProfiles } from "../database/schema";
import type * as schema from "../database/schema";

/** Which of these user IDs Clerk still has. At most 100 are asked at a time. */
export type FindInClerk = (userIds: string[]) => Promise<string[]>;

const CLERK_PAGE = 100;

/** User IDs with saved data whose Clerk account is gone, with what they have. */
export async function findOrphanedAccounts(
	db: NodePgDatabase<typeof schema>,
	findInClerk: FindInClerk,
) {
	const games = await db.select({ userId: userGames.userId }).from(userGames);
	const profiles = await db
		.select({ userId: userProfiles.userId, isPublic: userProfiles.isPublic })
		.from(userProfiles);
	const years = await db
		.select({ userId: sharedYears.userId })
		.from(sharedYears);
	const saved = [
		...new Set([...games, ...profiles, ...years].map((row) => row.userId)),
	];

	const existing = new Set<string>();
	for (let i = 0; i < saved.length; i += CLERK_PAGE) {
		const found = await findInClerk(saved.slice(i, i + CLERK_PAGE));
		for (const id of found) existing.add(id);
	}
	// Far likelier to be the keys of another Clerk instance than everyone gone
	if (saved.length > 0 && existing.size === 0) {
		throw new Error("Clerk knows none of our users. Is this the right key?");
	}

	const orphans = new Set(saved.filter((id) => !existing.has(id)));
	const isOrphaned = ({ userId }: { userId: string }) => orphans.has(userId);
	const orphanedProfiles = profiles.filter(isOrphaned);
	return {
		userIds: [...orphans],
		totals: {
			usersWithData: saved.length,
			deletedAccounts: orphans.size,
			theirGames: games.filter(isOrphaned).length,
			theirProfiles: orphanedProfiles.length,
			theirPublicPages: orphanedProfiles.filter((p) => p.isPublic).length,
			theirSharedYears: years.filter(isOrphaned).length,
		},
	};
}
