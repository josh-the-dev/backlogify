import {
	addUserGameSchema,
	paginationSchema,
	updateUserGameSchema,
	type UserGame,
} from "@backlogify/types";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { assertSameUser, authMiddleware, sessionMiddleware } from "./auth";
import { backendApi, isBackendStatus } from "./backend-api";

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

// The backend looks these up itself. The browser needs them to show the game
// before it is saved, and they are passed on for the backend from before the
// lookup, which requires them and may be live for a while around a deploy.
const newGameSchema = addUserGameSchema.extend({
	name: z.string().min(1),
	coverUrl: z.string().optional(),
});
export type NewGame = z.output<typeof newGameSchema>;

// Nothing was saved because the game database didn't answer, which the page
// explains, so it is returned rather than thrown (see updateMyProfile)
type AddResult =
	| { status: "saved"; game: UserGame; created: boolean }
	| { status: "unavailable" };

export const addUserGame = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator(newGameSchema)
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

export const removeUserGame = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator(z.object({ gameId: gameIdSchema }))
	.handler(async ({ data, context }) => {
		await backendApi.delete(`user-games/${data.gameId}`, {
			headers: context.authHeaders,
		});
	});
