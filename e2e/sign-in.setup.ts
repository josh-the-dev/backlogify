import { createClerkClient } from "@clerk/backend";
import { clerk, clerkSetup } from "@clerk/testing/playwright";
import { writeFileSync } from "node:fs";
import { expect, open, test as setup } from "./fixtures";
import { USER_ID_FILE } from "./library-data";

// Clerk never sends email to +clerk_test addresses
const EMAIL = "e2e+clerk_test@example.com";

setup("sign in the test user", async ({ page }) => {
	const { users } = createClerkClient({
		secretKey: process.env.CLERK_SECRET_KEY,
	});
	const { data } = await users.getUserList({ emailAddress: [EMAIL] });
	const user =
		data[0] ??
		(await users.createUser({
			emailAddress: [EMAIL],
			skipPasswordRequirement: true,
		}));

	await clerkSetup({ dotenv: false });
	await open(page, "/");
	await clerk.signIn({ page, emailAddress: EMAIL });
	await open(page, "/my-games");
	await expect(page.getByRole("heading", { name: "My Games" })).toBeVisible();
	await page.context().storageState({ path: "e2e/.auth/user.json" });
	writeFileSync(USER_ID_FILE, user.id);
});
