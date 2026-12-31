import {
	infiniteQueryOptions,
	keepPreviousData,
	type QueryClient,
	queryOptions,
} from "@tanstack/react-query";
import {
	getGameCommunity,
	getGameDetails,
	getGameExtras,
	getPopularGames,
	searchGames,
} from "../server/games";
import { loadQuery } from "./load-query";

/* Must match page_size in the backend RawgService.searchGames */
export const SEARCH_PAGE_SIZE = 20;

export const gamesSearchQueryOptions = (searchTerm: string) =>
	infiniteQueryOptions({
		queryKey: ["games", "search", searchTerm],
		queryFn: ({ pageParam }) =>
			searchGames({ data: { query: searchTerm, page: pageParam } }),
		initialPageParam: 1,
		getNextPageParam: (lastPage, _allPages, lastPageParam) =>
			lastPage.length === SEARCH_PAGE_SIZE ? lastPageParam + 1 : undefined,
		enabled: !!searchTerm,
		placeholderData: keepPreviousData,
	});

export const popularGamesQueryOptions = () =>
	infiniteQueryOptions({
		queryKey: ["games", "popular"],
		queryFn: ({ pageParam }) => getPopularGames({ data: { page: pageParam } }),
		initialPageParam: 1,
		getNextPageParam: (lastPage, _allPages, lastPageParam) =>
			lastPage.length === SEARCH_PAGE_SIZE ? lastPageParam + 1 : undefined,
		staleTime: 1000 * 60 * 30,
	});

/* How long a page may wait for its popular games before going without */
const PRELOAD_TIMEOUT_MS = 3000;

/**
 * Loads popular games in a route loader, so their links are in the HTML that
 * crawlers read. They are never worth failing or stalling a page over: if they
 * don't arrive, the browser loads them instead. Client-side navigations don't
 * wait at all.
 */
export async function preloadPopularGames(queryClient: QueryClient) {
	const options = popularGamesQueryOptions();
	const { queryKey } = options;
	const loading = queryClient.infiniteQuery(options).catch(() => {
		// Dehydrated, a failed query would reach the browser stuck pending
		queryClient.removeQueries({ queryKey, exact: true });
	});
	if (typeof window !== "undefined") return;

	const timer = setTimeout(
		() => queryClient.cancelQueries({ queryKey, exact: true }),
		PRELOAD_TIMEOUT_MS,
	);
	await loading;
	clearTimeout(timer);
}

export const gameDetailsQueryOptions = (id: string) =>
	queryOptions({
		queryKey: ["games", "details", id],
		queryFn: () => getGameDetails({ data: { id } }),
	});

export const gameCommunityQueryOptions = (id: string) =>
	queryOptions({
		queryKey: ["games", "community", id],
		queryFn: () => getGameCommunity({ data: { id } }),
	});

/** Loads how many people have a game, or null if that fails. */
export function loadGameCommunity(queryClient: QueryClient, id: string) {
	return loadQuery(queryClient, gameCommunityQueryOptions(id)).catch(
		() => null,
	);
}

export const gameExtrasQueryOptions = (id: string) =>
	queryOptions({
		queryKey: ["games", "extras", id],
		queryFn: () => getGameExtras({ data: { id } }),
		enabled: !!id,
		staleTime: 1000 * 60 * 30,
	});
