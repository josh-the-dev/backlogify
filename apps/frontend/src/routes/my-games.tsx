import { createFileRoute } from "@tanstack/react-router";
import { Library } from "../components/UserGames/Library";
import {
	librarySearchSchema,
	toLibrarySearch,
	toLibraryView,
	type LibraryView,
} from "../lib/library-view";
import { pageMeta } from "../lib/seo";
import { requireSignIn } from "../server/session";

export const Route = createFileRoute("/my-games")({
	validateSearch: librarySearchSchema,
	beforeLoad: async ({ cause, location }) => {
		// Searching and sorting change the URL, which needs no new check
		if (cause === "stay") return;
		await requireSignIn(location);
	},
	head: () => ({ meta: pageMeta({ title: "My Games" }) }),
	component: MyGamesPage,
});

function MyGamesPage() {
	const view = toLibraryView(Route.useSearch());
	const navigate = Route.useNavigate();

	const changeView = (change: Partial<LibraryView>) =>
		navigate({
			search: (search) =>
				toLibrarySearch({ ...toLibraryView(search), ...change }),
			// Back leaves the page, rather than undoing one filter at a time
			replace: true,
			resetScroll: false,
			viewTransition: false,
		});

	return <Library view={view} onViewChange={changeView} />;
}
