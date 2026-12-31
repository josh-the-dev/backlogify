-- No new duplicates can arrive between the delete and the index
LOCK TABLE "user_games" IN SHARE ROW EXCLUSIVE MODE;--> statement-breakpoint
-- Removes copies that hold nothing of the user's own. If two copies both do,
-- creating the index fails and the whole migration is undone, so that nothing
-- is lost without someone deciding which to keep.
DELETE FROM "user_games" AS "copy"
WHERE "copy"."status" = 'backlog'
	AND "copy"."note" IS NULL
	AND "copy"."finished_at" IS NULL
	AND "copy"."pinned_at" IS NULL
	AND EXISTS (
		SELECT 1 FROM "user_games" AS "kept"
		WHERE "kept"."user_id" = "copy"."user_id"
			AND "kept"."external_service_id" = "copy"."external_service_id"
			AND "kept"."id" <> "copy"."id"
			AND (
				"kept"."status" <> 'backlog'
				OR "kept"."note" IS NOT NULL
				OR "kept"."finished_at" IS NOT NULL
				OR "kept"."pinned_at" IS NOT NULL
				OR ("kept"."added_at", "kept"."id") < ("copy"."added_at", "copy"."id")
			)
	);--> statement-breakpoint
CREATE UNIQUE INDEX "user_games_user_id_external_service_id_unique" ON "user_games" USING btree ("user_id","external_service_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_games_one_pinned_per_user" ON "user_games" USING btree ("user_id") WHERE "user_games"."pinned_at" IS NOT NULL;
