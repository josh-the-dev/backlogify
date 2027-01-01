import {
	addUserGameSchema,
	paginationSchema,
	setPlatformSchema,
	updateUserGameSchema,
	type BacklogMoods,
	type SetPlatformResult,
	type UserGame,
} from "@backlogify/types";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { assertSameUser, authMiddleware, sessionMiddleware } from "./auth";
import { backendApi, isBackendStatus, nullIfMissing } from "./backend-api";

const gameIdSchema = z.uuid();

export const listUserGames = createServerFn({ method: "GET" })
	.middleware([sessionMiddleware])
	.validator(paginationSchema.extend({ userId: z.string().optional() }))
	.handler(async ({ data: { userId, ...page }, context }) => {
		assertSameUser(userId, context.userId);
		if (!context.authHeaders) return [];
		return backendApi
			.get("user-games", { headers: context.authHeaders, searchParams: page })
			.json<UserGame[]>();
	});

export const getBacklogMoods = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.validator(z.object({ userId: z.string() }))
	.handler(({ data: { userId }, context }) => {
		assertSameUser(userId, context.userId);
		return backendApi
			.get("user-games/moods", { headers: context.authHeaders })
			.json<BacklogMoods>();
	});

// Nothing was saved because the game database didn't answer, which the page
// explains, so it is returned rather than thrown (see updateMyProfile)
type AddResult =
	| { status: "saved"; game: UserGame; created: boolean }
	| { status: "unavailable" };

export const addUserGame = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator(addUserGameSchema)
	.handler(async ({ data, context }): Promise<AddResult> => {
		try {
			const response = await backendApi.post("user-games", {
				headers: context.authHeaders,
				json: data,
			});
			// A 200 instead of a 201 means it was already in the library, for
			// example added from another tab
			return {
				status: "saved",
				game: await response.json<UserGame>(),
				created: response.status === 201,
			};
		} catch (error) {
			if (isBackendStatus(error, 503)) return { status: "unavailable" };
			throw error;
		}
	});

export const updateUserGame = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator(updateUserGameSchema.extend({ gameId: gameIdSchema }))
	.handler(({ data: { gameId, ...changes }, context }) =>
		backendApi
			.patch(`user-games/${gameId}`, {
				headers: context.authHeaders,
				json: changes,
			})
			.json<UserGame>(),
	);

/** Null if the backend can't do this yet (see nullIfMissing). */
export const setPlatform = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator(setPlatformSchema.extend({ userId: z.string() }))
	.handler(({ data: { userId, ...change }, context }) => {
		assertSameUser(userId, context.userId);
		return nullIfMissing(
			backendApi
				.post("user-games/platforms", {
					headers: context.authHeaders,
					json: change,
				})
				.json<SetPlatformResult>(),
		);
	});

export const removeUserGame = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator(z.object({ gameId: gameIdSchema }))
	.handler(async ({ data, context }) => {
		await backendApi.delete(`user-games/${data.gameId}`, {
			headers: context.authHeaders,
		});
	});
