import { useRouterState } from "@tanstack/react-router";

// Reached from My Games, though their addresses don't start with it
const PAGES = ["/import/", "/export", "/year-in-review/"];

/** Whether this page belongs to My Games, so the menu can say so. */
export function useIsMyGamesPage() {
	return useRouterState({
		select: ({ location }) =>
			PAGES.some((page) => location.pathname.startsWith(page)),
	});
}
