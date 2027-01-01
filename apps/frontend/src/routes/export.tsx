import { createFileRoute } from "@tanstack/react-router";
import { LibraryExport } from "../components/LibraryExport/LibraryExport";
import { NOINDEX, pageMeta } from "../lib/seo";
import { requireSignIn } from "../server/session";

export const Route = createFileRoute("/export")({
	beforeLoad: ({ location }) => requireSignIn(location),
	head: () => ({
		meta: [
			...pageMeta({
				title: "Export your library",
				description:
					"Download your games, dates, platforms and notes as a spreadsheet or JSON.",
			}),
			NOINDEX,
		],
	}),
	component: LibraryExport,
});
