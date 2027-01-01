import { createFileRoute, notFound } from "@tanstack/react-router";
import { LoadError } from "../components/LoadError";
import { MissingPage } from "../components/MissingPage";
import { SteamImport } from "../components/SteamImport/SteamImport";
import { NOINDEX, pageMeta } from "../lib/seo";
import { loadQuery } from "../queries/load-query";
import { steamStatusQueryOptions } from "../queries/steam";
import { requireSignIn } from "../server/session";

export const Route = createFileRoute("/import/steam")({
	beforeLoad: ({ location }) => requireSignIn(location),
	loader: async ({ context }) => {
		const { enabled } = await loadQuery(
			context.queryClient,
			steamStatusQueryOptions(),
		);
		if (!enabled) throw notFound();
	},
	head: () => ({
		meta: [
			...pageMeta({
				title: "Import from Steam",
				description: "Add games from your Steam library to your backlog.",
			}),
			NOINDEX,
		],
	}),
	component: SteamImport,
	errorComponent: LoadError,
	notFoundComponent: () => (
		<MissingPage
			title="Steam import isn't available"
			message="You can still search for your games and add them one by one."
		/>
	),
});
