import {
	yearSchema,
	type SharedYears,
	type YearReview,
} from "@backlogify/types";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { assertSameUser, authMiddleware, sessionMiddleware } from "./auth";
import { backendApi, nullIfMissing } from "./backend-api";

/** Null if the backend can't share years yet (see nullIfMissing). */
export const getSharedYears = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator(z.object({ userId: z.string() }))
	.handler(async ({ data: { userId }, context }) => {
		assertSameUser(userId, context.userId);
		return nullIfMissing(
			backendApi
				.get("profiles/me/years", { headers: context.authHeaders })
				.json<SharedYears>(),
		);
	});

export const setYearShared = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator(z.object({ year: yearSchema, isShared: z.boolean() }))
	.handler(({ data: { year, isShared }, context }) =>
		backendApi(`profiles/me/years/${year}`, {
			method: isShared ? "put" : "delete",
			headers: context.authHeaders,
		}).json<SharedYears>(),
	);

/** For the user's own card. Null if they finished nothing that year. */
export const getMyYear = createServerFn({ method: "GET" })
	.middleware([sessionMiddleware])
	.validator(z.object({ year: yearSchema }))
	.handler(async ({ data: { year }, context }) => {
		if (!context.authHeaders) return null;
		return nullIfMissing(
			backendApi
				.get(`profiles/me/years/${year}`, { headers: context.authHeaders })
				.json<YearReview>(),
		);
	});

// Public, like getPublicBacklog. Unknown names, years that aren't shared and
// ones without finishes all come back as null.
export const getPublicYear = createServerFn({ method: "GET" })
	.validator(z.object({ username: z.string().min(1), year: yearSchema }))
	.handler(({ data: { username, year } }) =>
		nullIfMissing(
			backendApi
				.get(`profiles/${encodeURIComponent(username)}/years/${year}`)
				.json<YearReview>(),
		),
	);
