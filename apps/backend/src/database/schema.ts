import type { Platform } from "@backlogify/types";
import { asc, sql } from "drizzle-orm";
import {
	bigint,
	pgTable,
	uuid,
	varchar,
	text,
	timestamp,
	pgEnum,
	index,
	uniqueIndex,
	boolean,
	check,
	integer,
	primaryKey,
} from "drizzle-orm/pg-core";

export const gameStatusEnum = pgEnum("game_status", [
	"backlog",
	"playing",
	"paused",
	"played",
	"abandoned",
]);

export const userGames = pgTable(
	"user_games",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		userId: varchar("user_id", { length: 255 }).notNull(),
		externalServiceId: varchar("external_service_id", {
			length: 255,
		}).notNull(),
		name: varchar("name", { length: 500 }).notNull(),
		coverUrl: text("cover_url"),
		status: gameStatusEnum("status").notNull().default("backlog"),
		addedAt: timestamp("added_at").notNull().defaultNow(),
		// A calendar day, as midnight UTC
		finishedAt: timestamp("finished_at"),
		// The finish date of a game that has left played, in case it goes back.
		// Private to its owner.
		previousFinishedAt: timestamp("previous_finished_at"),
		// Days (YYYY-MM-DD) it was finished before the latest time, in the order
		// it was played, with null for an unknown one. Private to its owner. Text,
		// as Drizzle reads a null in a list of dates as the word "NULL".
		earlierFinishes: text("earlier_finishes")
			.array()
			.$type<(string | null)[]>()
			.notNull()
			.default([]),
		note: text("note"),
		// "Up next" slot: at most one game per user carries a timestamp here
		pinnedAt: timestamp("pinned_at"),
		// What its owner has it on, in the order of PLATFORMS. Empty if they
		// haven't said, which is never guessed. Private to its owner. No check
		// constraint, so a new console needs no migration.
		platforms: text("platforms")
			.array()
			.$type<Platform[]>()
			.notNull()
			.default([]),
	},
	(table) => [
		index("user_games_user_id_idx").on(table.userId),
		uniqueIndex("user_games_user_id_external_service_id_unique").on(
			table.userId,
			table.externalServiceId,
		),
		uniqueIndex("user_games_one_pinned_per_user")
			.on(table.userId)
			.where(sql`${table.pinnedAt} IS NOT NULL`),
		// The rules in applyGameUpdate (@backlogify/types) that must always hold
		check(
			"user_games_pinned_is_unfinished",
			sql`${table.pinnedAt} IS NULL OR ${table.status} IN ('backlog', 'playing')`,
		),
		check(
			"user_games_finished_is_played",
			sql`${table.finishedAt} IS NULL OR ${table.status} = 'played'`,
		),
	],
);

// How a library is always listed. Without an order, Postgres can move games
// between pages; the id settles games added at the same moment.
export const LIBRARY_ORDER = [asc(userGames.addedAt), asc(userGames.id)];

// One row per Clerk user, created lazily when they first claim a username.
// `userId` is the Clerk subject id (the same value stored on user_games rows);
// `username` is stored lowercased so the unique constraint is effectively
// case-insensitive and slug lookups stay canonical.
export const userProfiles = pgTable("user_profiles", {
	userId: varchar("user_id", { length: 255 }).primaryKey(),
	username: varchar("username", { length: 30 }).notNull().unique(),
	isPublic: boolean("is_public").notNull().default(false),
	createdAt: timestamp("created_at").notNull().defaultNow(),
	updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Years in review that someone shares at /u/:username/:year. Only the choice is
// saved: the page is built from their library each time, and works whether or
// not their backlog is public.
export const sharedYears = pgTable(
	"shared_years",
	{
		userId: varchar("user_id", { length: 255 }).notNull(),
		year: integer("year").notNull(),
		sharedAt: timestamp("shared_at").notNull().defaultNow(),
	},
	(table) => [primaryKey({ columns: [table.userId, table.year] })],
);

// Accounts deleted in Clerk. A session token outlives its account by up to a
// minute, so writes check this first (see assertAccountExists). Rows are only
// needed that long, and are cleared after a day.
export const deletedUsers = pgTable("deleted_users", {
	userId: varchar("user_id", { length: 255 }).primaryKey(),
	deletedAt: timestamp("deleted_at").notNull().defaultNow(),
});

// Box art from IGDB, one row per RAWG game that has been looked up. It says
// nothing about who has the game.
export const gameCovers = pgTable("game_covers", {
	externalServiceId: varchar("external_service_id", {
		length: 255,
	}).primaryKey(),
	// All three are null when no match was good enough
	igdbId: integer("igdb_id"),
	imageId: varchar("image_id", { length: 64 }),
	matchedBy: varchar("matched_by", { length: 16 }).$type<MatchedBy>(),
	// The Steam step costs a RAWG request, so only games in a library get it
	steamChecked: boolean("steam_checked").notNull().default(false),
	checkedAt: timestamp("checked_at").notNull().defaultNow(),
});
export type MatchedBy = "wikidata" | "steam" | "name";

// Wikidata's links from Steam games to RAWG ones, with what RAWG says about
// each, so an import rarely has to ask either. Whether a link can be trusted
// is decided when it is used (see steam-matching.ts). It says nothing about
// who has a game.
export const steamGames = pgTable(
	"steam_games",
	{
		steamAppId: integer("steam_app_id").notNull(),
		rawgSlug: varchar("rawg_slug", { length: 255 }).notNull(),
		// When Wikidata says it came out, on any platform
		years: integer("years").array().notNull(),
		// These four are null until RAWG has been asked, and the first three stay
		// null if it has no such game
		rawgId: varchar("rawg_id", { length: 255 }),
		name: varchar("name", { length: 500 }),
		coverUrl: text("cover_url"),
		checkedAt: timestamp("checked_at"),
		// YYYY-MM-DD, if RAWG knows
		released: varchar("released", { length: 10 }),
	},
	(table) => [
		primaryKey({ columns: [table.steamAppId, table.rawgSlug] }),
		index("steam_games_rawg_id_idx").on(table.rawgId),
	],
);

// RAWG's genres and tags, one row per game that has been looked up, for
// "Pick for me". Saved as they are, so what counts as a mood can change without
// asking again (see moods.ts). It says nothing about who has the game.
export const gameTraits = pgTable("game_traits", {
	externalServiceId: varchar("external_service_id", {
		length: 255,
	}).primaryKey(),
	// Slugs, and both empty if RAWG no longer has the game
	genres: text("genres").array().notNull(),
	tags: text("tags").array().notNull(),
	checkedAt: timestamp("checked_at").notNull().defaultNow(),
});

// How long games take, from IGDB, one row per game that has been looked up.
// Saved as they are, so which ones to trust can change without asking again
// (see hours-to-beat.ts). It says nothing about who has the game.
export const gameTimes = pgTable("game_times", {
	igdbId: integer("igdb_id").primaryKey(),
	// In seconds, and null if IGDB doesn't say. Anyone can submit one, so they
	// can be too big for an integer.
	hastily: bigint("hastily", { mode: "number" }),
	normally: bigint("normally", { mode: "number" }),
	completely: bigint("completely", { mode: "number" }),
	/** How many people submitted one */
	count: integer("count"),
	checkedAt: timestamp("checked_at").notNull().defaultNow(),
});
