// Finds data left by accounts that were deleted before the webhook existed, or
// whose event never arrived. Prints totals only. Run where the backend's
// environment is set, after a build:
//   node dist/accounts/orphaned-accounts.cli.js
// Add --delete=<deletedAccounts> to remove them, which refuses if that number
// is no longer right.
import { createClerkClient } from "@clerk/backend";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../database/schema";
import { deleteAccount } from "./deleted-accounts";
import { findOrphanedAccounts } from "./orphaned-accounts";

async function main() {
	const { CLERK_SECRET_KEY, DATABASE_URL } = process.env;
	if (!CLERK_SECRET_KEY || !DATABASE_URL) {
		throw new Error("CLERK_SECRET_KEY and DATABASE_URL are required");
	}
	const clerk = createClerkClient({ secretKey: CLERK_SECRET_KEY });
	const pool = new Pool({ connectionString: DATABASE_URL });
	const db = drizzle(pool, { schema });

	try {
		const { userIds, totals } = await findOrphanedAccounts(db, async (ids) => {
			const { data } = await clerk.users.getUserList({
				userId: ids,
				limit: ids.length,
			});
			return data.map((user) => user.id);
		});
		console.log(totals);

		const flag = process.argv.find((arg) => arg.startsWith("--delete="));
		if (!flag) return;
		if (Number(flag.slice("--delete=".length)) !== userIds.length) {
			throw new Error("Not the number of deleted accounts. Nothing removed.");
		}
		for (const userId of userIds) await deleteAccount(db, userId);
		console.log(`Removed ${userIds.length} accounts`);
	} finally {
		await pool.end();
	}
}

main().catch((error: unknown) => {
	// Only the message: a failed query's stack lists its values
	console.error(error instanceof Error ? error.message.split("\n")[0] : error);
	process.exitCode = 1;
});
