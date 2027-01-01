CREATE TABLE "game_covers" (
	"external_service_id" varchar(255) PRIMARY KEY NOT NULL,
	"igdb_id" integer,
	"image_id" varchar(64),
	"matched_by" varchar(16),
	"steam_checked" boolean DEFAULT false NOT NULL,
	"checked_at" timestamp DEFAULT now() NOT NULL
);
