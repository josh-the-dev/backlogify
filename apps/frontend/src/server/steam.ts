import {
	importGamesSchema,
	steamProfileSchema,
	type ImportResult,
	type SteamLibrary,
	type SteamStatus,
} from "@backlogify/types";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { assertSameUser, authMiddleware } from "./auth";
import { backendApi, isBackendStatus } from "./backend-api";

// It asks Steam twice and Wikidata once, each with a timeout of its own
const LIBRARY_TIMEOUT_MS = 25_000;

export const getSteamStatus = createServerFn({ method: "GET" }).handler(() =>
	// Pages wait for this, and leave Steam out without it
	backendApi.get("steam", { timeout: 3000 }).json<SteamStatus>(),
);

// Expected outcomes, which the page explains, so they are returned rather than
// thrown (see updateMyProfile)
export type SteamLibraryResult =
	SteamLibrary | { status: "unavailable" } | { status: "too-many" };

// A POST, so the profile stays out of URLs, which servers log
export const getSteamLibrary = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator(steamProfileSchema)
	.handler(async ({ data, context }): Promise<SteamLibraryResult> => {
		try {
			return await backendApi
				.post("steam/library", {
					headers: context.authHeaders,
					json: data,
					timeout: LIBRARY_TIMEOUT_MS,
				})
				.json<SteamLibrary>();
		} catch (error) {
			if (isBackendStatus(error, 503)) return { status: "unavailable" };
			if (isBackendStatus(error, 429)) return { status: "too-many" };
			throw error;
		}
	});

export const importGames = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator(importGamesSchema.extend({ userId: z.string() }))
	.handler(({ data: { userId, games }, context }) => {
		// Hundreds of games must not land in whoever signed in since
		assertSameUser(userId, context.userId);
		return backendApi
			.post("steam/import", { headers: context.authHeaders, json: { games } })
			.json<ImportResult>();
	});
