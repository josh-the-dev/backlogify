import { z } from "zod";
import { MAX_EARLIER_FINISHES } from "./game-rules.js";
import { PLATFORMS, platformSchema } from "./platforms.js";
import { parseSteamProfile } from "./steam.js";

// Zod schemas are the single source of truth for API shapes: the backend
// validates requests and serializes responses with them (and Swagger is
// generated from them), and the frontend imports the inferred types.

// Dates travel as ISO strings. The input side accepts the Date objects
// Drizzle returns, so the backend serializer can encode them for the wire.
const isoDateTime = z.codec(z.date(), z.iso.datetime(), {
	decode: (date) => date.toISOString(),
	encode: (iso) => new Date(iso),
});

// Game types
const boxArtUrlSchema = z.string().nullable().meta({
	example: "https://images.igdb.com/igdb/image/upload/t_cover_big/co1rs4.jpg",
	description:
		"Portrait cover from IGDB, or null if there is only the landscape coverUrl",
});

const hoursToBeatSchema = z.number().int().nonnegative().nullable().meta({
	example: 37,
	description:
		"Hours to finish the game with some of its extras, from IGDB. 0 is less than one, and null is not known well enough to say",
});

export const gameSearchResultSchema = z
	.object({
		id: z.number().int().meta({ example: 3498 }),
		name: z.string().meta({ example: "Grand Theft Auto V" }),
		coverUrl: z
			.string()
			.nullable()
			.meta({ example: "https://media.rawg.io/media/games/456/cover.jpg" }),
		boxArtUrl: boxArtUrlSchema,
		releaseDate: z.string().nullable().meta({ example: "2013-09-17" }),
		metacritic: z.number().nullable().meta({ example: 92 }),
	})
	.meta({ id: "GameSearchResult" });
export type GameSearchResult = z.output<typeof gameSearchResultSchema>;

export const gameDetailsSchema = z
	.object({
		id: z.number().int().meta({ example: 3498 }),
		name: z.string().meta({ example: "Grand Theft Auto V" }),
		description: z
			.string()
			.meta({ example: "An open world action-adventure game." }),
		releaseDate: z.string().nullable().meta({ example: "2013-09-17" }),
		coverUrl: z
			.string()
			.nullable()
			.meta({ example: "https://media.rawg.io/media/games/456/cover.jpg" }),
		boxArtUrl: boxArtUrlSchema,
		genres: z.array(z.string()).meta({ example: ["Action", "Adventure"] }),
		platforms: z.array(z.string()).meta({ example: ["PC", "PlayStation 5"] }),
		hoursToBeat: hoursToBeatSchema,
	})
	.meta({ id: "GameDetails" });
export type GameDetails = z.output<typeof gameDetailsSchema>;

export const storeLinkSchema = z
	.object({
		storeId: z.number().int().meta({ example: 1 }),
		name: z.string().meta({ example: "Steam" }),
		url: z.string().meta({
			example: "https://store.steampowered.com/app/271590/Grand_Theft_Auto_V/",
		}),
	})
	.meta({ id: "StoreLink" });
export type StoreLink = z.output<typeof storeLinkSchema>;

export const gameExtrasSchema = z
	.object({
		screenshots: z
			.array(z.string())
			.meta({ example: ["https://media.rawg.io/media/screenshots/abc.jpg"] }),
		stores: z.array(storeLinkSchema),
		similar: z.array(gameSearchResultSchema),
	})
	.meta({ id: "GameExtras" });
export type GameExtras = z.output<typeof gameExtrasSchema>;

export const GAME_STATUSES = [
	"backlog",
	"playing",
	"paused",
	"played",
	"abandoned",
] as const;
export const gameStatusSchema = z.enum(GAME_STATUSES).meta({
	example: "backlog",
});
export type GameStatus = z.output<typeof gameStatusSchema>;

// How many people have a game. Numbers are rounded down to a multiple of the
// minimum, so 0 means "too few to say" and never "nobody".
export const COMMUNITY_MINIMUM = 5;
const roundedCount = z.number().int().multipleOf(COMMUNITY_MINIMUM);
export const gameCommunitySchema = z
	.object({
		people: roundedCount.meta({ example: 20 }),
		statuses: z.record(gameStatusSchema, roundedCount).meta({
			example: {
				backlog: 10,
				playing: 0,
				paused: 0,
				played: 5,
				abandoned: 0,
			},
		}),
	})
	.meta({ id: "GameCommunity" });
export type GameCommunity = z.output<typeof gameCommunitySchema>;

export const communityGameIdsSchema = z
	.object({ ids: z.array(z.number().int()).meta({ example: [3498] }) })
	.meta({ id: "CommunityGameIds" });
export type CommunityGameIds = z.output<typeof communityGameIdsSchema>;

// User game types
export const userGameSchema = z
	.object({
		id: z.uuid().meta({ example: "550e8400-e29b-41d4-a716-446655440000" }),
		userId: z.string().meta({ example: "user_2abc123def456" }),
		externalServiceId: z.string().meta({ example: "3498" }),
		name: z.string().meta({ example: "Grand Theft Auto V" }),
		coverUrl: z
			.string()
			.nullable()
			.meta({ example: "https://media.rawg.io/media/games/456/cover.jpg" }),
		boxArtUrl: boxArtUrlSchema,
		hoursToBeat: hoursToBeatSchema,
		status: gameStatusSchema,
		addedAt: isoDateTime.meta({ example: "2024-01-15T10:30:00.000Z" }),
		finishedAt: isoDateTime.nullable().meta({
			example: "2026-06-12T00:00:00.000Z",
			description:
				"A calendar day, as midnight UTC. Only played games have one",
		}),
		previousFinishedAt: isoDateTime.nullable().meta({
			example: null,
			description:
				"The finish date a game had before it left played, restored if it goes back",
		}),
		earlierFinishes: z.array(z.iso.date().nullable()).meta({
			example: ["2019-08-03", null],
			description:
				"Days it was finished before the latest time, in the order it was played. Null is a finish without a known date. Only its owner can see them",
		}),
		note: z
			.string()
			.nullable()
			.meta({ example: "Stopped at the water temple." }),
		pinnedAt: isoDateTime
			.nullable()
			.meta({ example: "2026-06-12T18:00:00.000Z" }),
		platforms: z.array(platformSchema).meta({
			example: ["pc", "switch"],
			description:
				"What its owner has it on, which only they can see. Empty if they haven't said",
		}),
	})
	.meta({ id: "UserGame" });
export type UserGame = z.output<typeof userGameSchema>;

// The backend looks up the name and cover itself. Not a strict object, because
// tabs opened before the frontend stopped sending both must still work.
export const addUserGameSchema = z
	.object({
		externalServiceId: z
			.string()
			// One spelling per game: RAWG also answers to "03498" and to slugs
			.regex(/^[1-9]\d{0,8}$/, "Not a RAWG game ID")
			.meta({ example: "3498" }),
		status: gameStatusSchema,
	})
	.meta({ id: "AddUserGame" });
export type AddUserGame = z.output<typeof addUserGameSchema>;

export const updateUserGameSchema = z
	.strictObject({
		status: gameStatusSchema.optional(),
		note: z.string().max(500).nullable().optional().meta({
			example: "Stopped at the water temple. We all know why.",
		}),
		finishedAt: z
			.union([z.iso.datetime({ offset: true }), z.iso.date()])
			.nullable()
			.optional()
			.meta({
				example: "2026-06-12",
				description:
					"A calendar day, for played games only. Set automatically when status moves to played; send explicitly to backdate or clear",
			}),
		replay: z.boolean().optional().meta({
			example: true,
			description:
				"true starts playing a played game again, keeping its finish as an earlier one; false stops a replay, and the game is played again with that finish",
		}),
		earlierFinishes: z
			.array(z.iso.date().nullable())
			.max(MAX_EARLIER_FINISHES)
			.optional()
			.meta({ description: "Replaces the whole list. Empty clears it" }),
		pinned: z.boolean().optional().meta({
			example: true,
			description:
				"true pins this game as the single Up next slot (any other pinned game is unpinned); false clears the pin",
		}),
		platforms: z.array(platformSchema).max(PLATFORMS.length).optional().meta({
			description: "Replaces the whole list. Empty clears it",
		}),
	})
	.meta({ id: "UpdateUserGame" });
export type UpdateUserGame = z.output<typeof updateUserGameSchema>;

/** The most games one request to set a platform takes. Repeat it for more. */
export const MAX_PLATFORM_GAMES = 1000;

export const setPlatformSchema = z
	.strictObject({
		platform: platformSchema,
		owned: z.boolean().meta({
			description: "true adds the platform to the games, false takes it off",
		}),
		gameIds: z.array(z.uuid()).min(1).max(MAX_PLATFORM_GAMES),
	})
	.meta({ id: "SetPlatform" });
export type SetPlatform = z.output<typeof setPlatformSchema>;

export const setPlatformResultSchema = z
	.object({
		gameIds: z.array(z.uuid()).meta({
			description: "The games that changed. The others already were that way",
		}),
	})
	.meta({ id: "SetPlatformResult" });
export type SetPlatformResult = z.output<typeof setPlatformResultSchema>;

// "Pick for me" types

export const MOODS = [
	"story",
	"relaxing",
	"intense",
	"explore",
	"think",
	"scary",
	"funny",
	"friends",
] as const;
export const moodSchema = z.enum(MOODS).meta({ example: "story" });
export type Mood = z.output<typeof moodSchema>;

export const backlogMoodsSchema = z
	.object({
		games: z
			.record(
				z.string(),
				z.partialRecord(moodSchema, z.array(z.string()).min(1)),
			)
			.meta({
				example: { "3498": { explore: ["open world"] } },
				description:
					"The moods each backlog game fits, by RAWG ID, and the tags that say so. Games that fit none have no moods",
			}),
		pending: z.number().int().meta({
			example: 0,
			description: "Backlog games nobody has looked up yet",
		}),
		sorting: z.boolean().meta({
			example: false,
			description:
				"Whether games are being looked up now, so asking again soon may show more",
		}),
	})
	.meta({ id: "BacklogMoods" });
export type BacklogMoods = z.output<typeof backlogMoodsSchema>;

export const paginationSchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(50),
	offset: z.coerce.number().int().min(0).default(0),
});
export type Pagination = z.output<typeof paginationSchema>;

// Steam import types

/** The most games one import request takes. Repeat it for more. */
export const MAX_IMPORT = 1000;

export const importGamesSchema = z
	.object({ games: z.array(addUserGameSchema).min(1).max(MAX_IMPORT) })
	.meta({ id: "ImportGames" });
export type ImportGames = z.output<typeof importGamesSchema>;

export const importResultSchema = z
	.object({
		added: z.number().int().meta({ example: 42 }),
		alreadyOwned: z.number().int().meta({
			example: 3,
			description: "Already in the library, and left unchanged",
		}),
		unknown: z.number().int().meta({
			example: 0,
			description: "Not games this import offers, so not added",
		}),
	})
	.meta({ id: "ImportResult" });
export type ImportResult = z.output<typeof importResultSchema>;

export const steamStatusSchema = z
	.object({ enabled: z.boolean().meta({ example: true }) })
	.meta({ id: "SteamStatus" });
export type SteamStatus = z.output<typeof steamStatusSchema>;

export const steamProfileSchema = z
	.object({
		profile: z
			.string()
			.max(200)
			.refine((text) => parseSteamProfile(text) !== null, {
				message: "Not a Steam profile",
			})
			.meta({ example: "https://steamcommunity.com/id/gabelogannewell" }),
	})
	.meta({ id: "SteamProfile" });

export const steamGameSchema = z
	.object({
		steamName: z.string().meta({ example: "Portal 2" }),
		playedRecently: z.boolean().meta({
			example: false,
			description: "Whether it was played in the last two weeks",
		}),
		game: gameSearchResultSchema
			.omit({ metacritic: true })
			.meta({ id: "SteamGameMatch" }),
	})
	.meta({ id: "SteamGame" });
export type SteamGame = z.output<typeof steamGameSchema>;

export const steamLibrarySchema = z
	.object({
		status: z.enum(["found", "private", "no-profile"]).meta({
			description:
				"private means Steam shared no games, usually because of the profile's privacy settings",
		}),
		games: z.array(steamGameSchema),
		pending: z.array(z.string()).meta({
			description: "Steam names of games still being matched",
		}),
		unmatched: z.array(z.string()).meta({
			description: "Steam names of games left out, as no match was certain",
		}),
	})
	.meta({ id: "SteamLibrary" });
export type SteamLibrary = z.output<typeof steamLibrarySchema>;

// Public sharing types

// 3-30 chars, starts and ends alphanumeric, allows - and _ in the middle.
// Case-insensitive here; the backend lowercases before storing.
export const USERNAME_PATTERN = /^[a-z0-9](?:[a-z0-9_-]{1,28})[a-z0-9]$/i;

// Usernames we won't hand out: app route segments (avoids confusing
// /u/<name> with real surfaces) and impersonation-prone words. Compared
// against the lowercased username.
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
	"u",
	"api",
	"games",
	"my-games",
	"sign-in",
	"sign-up",
	"signin",
	"signup",
	"settings",
	"profile",
	"profiles",
	"me",
	"admin",
	"administrator",
	"root",
	"support",
	"help",
	"about",
	"contact",
	"backlogify",
	"official",
	"staff",
	"mod",
	"moderator",
	"system",
	"null",
	"undefined",
	"anonymous",
	"www",
	"mail",
	"assets",
	"static",
	"favicon",
]);

export const userProfileSchema = z
	.object({
		username: z.string().meta({ example: "ada-lovelace" }),
		isPublic: z.boolean().meta({ example: true }),
	})
	.meta({ id: "UserProfile" });
export type UserProfile = z.output<typeof userProfileSchema>;

export const updateProfileSchema = z
	.strictObject({
		username: z
			.string()
			.regex(
				USERNAME_PATTERN,
				"Username must be 3-30 characters: letters, numbers, hyphens or underscores, starting and ending with a letter or number",
			)
			.meta({
				example: "ada-lovelace",
				description:
					"3-30 chars, letters/numbers/hyphen/underscore, must start and end alphanumeric. Stored lowercased.",
			}),
		isPublic: z.boolean().meta({
			example: true,
			description: "Whether the backlog is visible at /u/:username",
		}),
	})
	.meta({ id: "UpdateProfile" });
export type UpdateProfile = z.output<typeof updateProfileSchema>;

// Deliberately omits userId (the Clerk subject id), note, previousFinishedAt,
// earlierFinishes and platforms (private to their owner, and they say what someone owns): none has any business on a
// public surface. The serializer strips them because the schema leaves them out.
export const publicGameSchema = userGameSchema
	.omit({
		userId: true,
		note: true,
		previousFinishedAt: true,
		earlierFinishes: true,
		hoursToBeat: true,
		platforms: true,
	})
	.meta({ id: "PublicGame" });
export type PublicGame = z.output<typeof publicGameSchema>;

export const publicBacklogSchema = z
	.object({
		username: z.string().meta({ example: "ada-lovelace" }),
		games: z.array(publicGameSchema),
	})
	.meta({ id: "PublicBacklog" });
export type PublicBacklog = z.output<typeof publicBacklogSchema>;

// Year in review types

/** In a path, so it arrives as text. The earliest year a finish date can have. */
export const yearSchema = z.coerce
	.number()
	.int()
	.min(1970)
	.max(2999)
	.meta({ example: 2026 });

// Only what a shared year shows. Nothing else about a game, such as when it
// was added, belongs on a page its owner may share without their backlog.
export const yearGameSchema = userGameSchema
	.pick({
		externalServiceId: true,
		name: true,
		coverUrl: true,
		boxArtUrl: true,
	})
	.extend({
		finishedAt: isoDateTime.meta({
			example: "2026-06-12T00:00:00.000Z",
			description: "A calendar day, as midnight UTC",
		}),
	})
	.meta({ id: "YearGame" });
export type YearGame = z.output<typeof yearGameSchema>;

export const yearReviewSchema = z
	.object({
		username: z.string().nullable().meta({
			example: "ada-lovelace",
			description: "Null while the year isn't shared, for its owner only",
		}),
		year: z.number().int().meta({ example: 2026 }),
		games: z.array(yearGameSchema).min(1).meta({
			description: "Games finished that year, in the order they were finished",
		}),
	})
	.meta({ id: "YearReview" });
export type YearReview = z.output<typeof yearReviewSchema>;

export const sharedYearsSchema = z
	.object({ years: z.array(z.number().int()).meta({ example: [2026] }) })
	.meta({ id: "SharedYears" });
export type SharedYears = z.output<typeof sharedYearsSchema>;

// Library export types

/**
 * Everything someone has put in, for their own export. What the files look
 * like is up to the frontend (src/lib/library-export.ts). Never add anything
 * from IGDB: its data can't be passed on.
 */
export const libraryExportSchema = z
	.object({
		profile: userProfileSchema.nullable().meta({
			description: "Null if they never claimed a username",
		}),
		sharedYears: z.array(z.number().int()).meta({ example: [2026] }),
		games: z.array(
			userGameSchema
				.pick({
					externalServiceId: true,
					name: true,
					status: true,
					addedAt: true,
					finishedAt: true,
					previousFinishedAt: true,
					earlierFinishes: true,
					note: true,
					pinnedAt: true,
					platforms: true,
				})
				.meta({ id: "ExportedGame" }),
		),
	})
	.meta({ id: "LibraryExport" });
export type LibraryExport = z.output<typeof libraryExportSchema>;

export * from "./game-rules.js";
export * from "./platforms.js";
export * from "./steam.js";

// API error type
export interface ApiError {
	statusCode: number;
	message: string;
	error?: string;
}
