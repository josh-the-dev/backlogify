CREATE TABLE "steam_games" (
	"steam_app_id" integer NOT NULL,
	"rawg_slug" varchar(255) NOT NULL,
	"years" integer[] NOT NULL,
	"rawg_id" varchar(255),
	"name" varchar(500),
	"cover_url" text,
	"checked_at" timestamp,
	"released" varchar(10),
	CONSTRAINT "steam_games_steam_app_id_rawg_slug_pk" PRIMARY KEY("steam_app_id","rawg_slug")
);
--> statement-breakpoint
CREATE INDEX "steam_games_rawg_id_idx" ON "steam_games" USING btree ("rawg_id");