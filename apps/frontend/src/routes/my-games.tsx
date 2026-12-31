import { auth } from "@clerk/tanstack-react-start/server";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Library } from "../components/UserGames/Library";
import {
	librarySearchSchema,
	toLibrarySearch,
	toLibraryView,
	type LibraryView,
} from "../lib/library-view";

const isSignedInFn = createServerFn({ method: "GET" }).handler(
	async () => (await auth()).isAuthenticated,
);

export const Route = createFileRoute("/my-games")({
	validateSearch: librarySearchSchema,
	beforeLoad: async ({ cause, location }) => {
		// Searching and sorting change the URL, which needs no new check
		if (cause === "stay") return;
		if (await isSignedInFn()) return;
		throw redirect({ to: "/sign-in", search: { redirect: location.href } });
	},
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
