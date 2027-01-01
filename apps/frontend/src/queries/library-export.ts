import { useAuth } from "@clerk/tanstack-react-start";
import { useIsMutating, useMutation } from "@tanstack/react-query";
import { toExportFile, type ExportFormat } from "../lib/library-export";
import { getLibraryExport } from "../server/library-export";
import { userGamesQueryOptions } from "./user-games";

export type ExportResult =
	{ status: "ready"; file: File; games: number } | { status: "unavailable" };

/**
 * Makes a file of everything the signed-in user has saved. It is a mutation so
 * the data never enters the query cache, and it is forgotten when the page
 * closes. Save the file from the `onSuccess` of `mutate`, which isn't called
 * once the page is gone, as it is when someone else signs in.
 */
export function useExportLibrary() {
	const { userId } = useAuth();

	return useMutation({
		mutationKey: ["library-export", userId ?? null],
		mutationFn: async (format: ExportFormat): Promise<ExportResult> => {
			const library = await getLibraryExport({
				data: { userId: userId ?? "" },
			});
			if (!library) return { status: "unavailable" };
			return {
				status: "ready",
				file: toExportFile(library, format, new Date()),
				games: library.games.length,
			};
		},
		gcTime: 0,
		// Say so when offline, rather than saving a file whenever it is back
		networkMode: "always",
	});
}

/** Whether changes to the library are still on their way to the backend. */
export function useIsSavingLibrary(): boolean {
	const { userId } = useAuth();
	const { queryKey } = userGamesQueryOptions(userId);
	return useIsMutating({ mutationKey: queryKey }) > 0;
}
