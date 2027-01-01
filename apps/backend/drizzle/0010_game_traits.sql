CREATE TABLE "game_traits" (
	"external_service_id" varchar(255) PRIMARY KEY NOT NULL,
	"genres" text[] NOT NULL,
	"tags" text[] NOT NULL,
	"checked_at" timestamp DEFAULT now() NOT NULL
);
