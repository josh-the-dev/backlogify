import { libraryExportSchema, type LibraryExport } from "@backlogify/types";
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { assertSameUser, authMiddleware } from "./auth";
import { backendApi, nullIfMissing } from "./backend-api";

// A whole library can be a few megabytes
const EXPORT_TIMEOUT_MS = 30_000;

/**
 * Everything the signed-in user has saved. Null if the backend can't do this
 * yet (see nullIfMissing). A POST, so no user ID ends up in a URL and nothing
 * on the way keeps a copy.
 */
export const getLibraryExport = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator(z.object({ userId: z.string() }))
	.handler(async ({ data: { userId }, context }) => {
		assertSameUser(userId, context.userId);
		setResponseHeader("Cache-Control", "no-store");
		const library = await nullIfMissing(
			backendApi
				.get("user-games/export", {
					headers: context.authHeaders,
					timeout: EXPORT_TIMEOUT_MS,
				})
				.json<LibraryExport>(),
		);
		// A file with something missing is worse than none. The schema's own
		// message would list every game that is wrong.
		if (library && !libraryExportSchema.safeEncode(library).success) {
			throw new Error("The export is incomplete");
		}
		return library;
	});
