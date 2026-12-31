import { auth } from "@clerk/tanstack-react-start/server";
import { createMiddleware } from "@tanstack/react-start";

/**
 * Resolves the Clerk session, handing handlers the backend auth header, or
 * null for a signed-out visitor.
 */
export const sessionMiddleware = createMiddleware({ type: "function" }).server(
	async ({ next }) => {
		const { userId, getToken } = await auth();
		const token = userId ? await getToken() : null;

		return next({
			context: {
				userId,
				authHeaders: token ? { Authorization: `Bearer ${token}` } : null,
			},
		});
	},
);

/**
 * Refuses to answer for anyone but the user the browser asked about. Its idea
 * of who is signed in can differ from the cookie's for a moment around a
 * switch, and the answer is cached under the ID it sent. Pages loaded before
 * this existed send none.
 */
export function assertSameUser(
	expected: string | undefined,
	actual: string | null,
) {
	if (expected && expected !== actual) throw new Error("Session changed");
}

/** Like sessionMiddleware, but rejects signed-out callers. */
export const authMiddleware = createMiddleware({ type: "function" })
	.middleware([sessionMiddleware])
	.server(({ next, context }) => {
		if (!context.authHeaders) {
			throw new Error("Unauthorized");
		}

		return next({ context: { authHeaders: context.authHeaders } });
	});
