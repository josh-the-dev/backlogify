import { createClerkClient } from "@clerk/backend";
import { clerk, clerkSetup } from "@clerk/testing/playwright";
import { expect, open, test as setup } from "./fixtures";

// Clerk never sends email to +clerk_test addresses
const EMAIL = "e2e+clerk_test@example.com";

setup("sign in the test user", async ({ page }) => {
	const { users } = createClerkClient({
		secretKey: process.env.CLERK_SECRET_KEY,
	});
	const { totalCount } = await users.getUserList({ emailAddress: [EMAIL] });
	if (totalCount === 0) {
		await users.createUser({
			emailAddress: [EMAIL],
			skipPasswordRequirement: true,
		});
	}

	await clerkSetup({ dotenv: false });
	await open(page, "/");
	await clerk.signIn({ page, emailAddress: EMAIL });
	await open(page, "/my-games");
	await expect(page.getByRole("heading", { name: "My Games" })).toBeVisible();
	await page.context().storageState({ path: "e2e/.auth/user.json" });
});
