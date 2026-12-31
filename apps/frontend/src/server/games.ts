import type {
	CommunityGameIds,
	GameCommunity,
	GameDetails,
	GameExtras,
	GameSearchResult,
} from "@backlogify/types";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { RAWG_ID_PATTERN } from "../lib/rawg-id";
import { backendApi, isBackendStatus } from "./backend-api";
import { sanitizeDescription } from "./sanitize-description";

const pageSchema = z.number().int().min(1);
const rawgIdSchema = z.object({ id: z.string().regex(RAWG_ID_PATTERN) });

export const searchGames = createServerFn({ method: "GET" })
	.validator(z.object({ query: z.string().trim().min(1), page: pageSchema }))
	.handler(({ data }) =>
		backendApi
			.get("games/search", { searchParams: data })
			.json<GameSearchResult[]>(),
	);

export const getPopularGames = createServerFn({ method: "GET" })
	.validator(z.object({ page: pageSchema }))
	.handler(({ data }) =>
		backendApi
			.get("games/popular", { searchParams: data })
			.json<GameSearchResult[]>(),
	);

// null means RAWG has no such game, as opposed to a failed lookup
export const getGameDetails = createServerFn({ method: "GET" })
	.validator(rawgIdSchema)
	.handler(async ({ data }): Promise<GameDetails | null> => {
		try {
			const game = await backendApi.get(`games/${data.id}`).json<GameDetails>();
			return { ...game, description: sanitizeDescription(game.description) };
		} catch (error) {
			if (isBackendStatus(error, 404)) return null;
			throw error;
		}
	});

export const getCommunityGameIds = createServerFn({ method: "GET" }).handler(
	() => backendApi.get("games/community").json<CommunityGameIds>(),
);

export const getGameCommunity = createServerFn({ method: "GET" })
	.validator(rawgIdSchema)
	.handler(({ data }) =>
		backendApi
			// The page waits for this, and is fine without it
			.get(`games/${data.id}/community`, { timeout: 3000 })
			.json<GameCommunity>(),
	);

export const getGameExtras = createServerFn({ method: "GET" })
	.validator(rawgIdSchema)
	.handler(({ data }) =>
		backendApi.get(`games/${data.id}/extras`).json<GameExtras>(),
	);
