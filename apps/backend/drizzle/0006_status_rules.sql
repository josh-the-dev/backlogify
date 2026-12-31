-- Give up instead of making the live site queue behind this
SET LOCAL lock_timeout = '5s';--> statement-breakpoint
ALTER TABLE "user_games" ADD COLUMN "previous_finished_at" timestamp;--> statement-breakpoint
-- Production had none of these when this was written. Any that turn up keep
-- their date in the new column. A pinned finished game would instead fail the
-- constraint and undo the whole migration.
UPDATE "user_games" SET "previous_finished_at" = "finished_at", "finished_at" = NULL
WHERE "finished_at" IS NOT NULL AND "status" <> 'played';--> statement-breakpoint
ALTER TABLE "user_games" ADD CONSTRAINT "user_games_pinned_is_unfinished" CHECK ("user_games"."pinned_at" IS NULL OR "user_games"."status" IN ('backlog', 'playing'));--> statement-breakpoint
ALTER TABLE "user_games" ADD CONSTRAINT "user_games_finished_is_played" CHECK ("user_games"."finished_at" IS NULL OR "user_games"."status" = 'played');