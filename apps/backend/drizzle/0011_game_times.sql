CREATE TABLE "game_times" (
	"igdb_id" integer PRIMARY KEY NOT NULL,
	"hastily" bigint,
	"normally" bigint,
	"completely" bigint,
	"count" integer,
	"checked_at" timestamp DEFAULT now() NOT NULL
);
