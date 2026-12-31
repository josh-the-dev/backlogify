import { useInfiniteQuery } from "@tanstack/react-query";
import {
	createFileRoute,
	useNavigate,
	useSearch,
} from "@tanstack/react-router";
import z from "zod";
import { Button } from "../../components/ui/button";
import { GameList } from "../../components/GameSearch/GameList";
import { GameSearchForm } from "../../components/GameSearch/GameSearchForm";
import { useRecentlyViewed } from "../../lib/recently-viewed";
import { canonicalLink, NOINDEX, pageMeta } from "../../lib/seo";
import {
	gamesSearchQueryOptions,
	popularGamesQueryOptions,
	preloadPopularGames,
} from "../../queries/games";

const searchSchema = z.object({
	// The router parses ?query=2048 as a number
	query: z.coerce.string().optional(),
});

export const Route = createFileRoute("/games/")({
	validateSearch: (search) => searchSchema.parse(search),
	loader: ({ context }) => preloadPopularGames(context.queryClient),
	head: ({ match }) => ({
		meta: [
			...pageMeta({
				title: "Find your next game",
				description:
					"See which games are popular right now, or search half a million titles, and add the ones you mean to play to your backlog.",
			}),
			...(match.search.query ? [NOINDEX] : []),
		],
		links: match.search.query ? [] : [canonicalLink("/games")],
	}),
	component: GamesPage,
});

function GamesPage() {
	const { query } = useSearch({ from: "/games/" });
	const navigate = useNavigate({ from: "/games/" });

	const searchQuery = useInfiniteQuery(gamesSearchQueryOptions(query ?? ""));
	const popularQuery = useInfiniteQuery(popularGamesQueryOptions());
	const recentlyViewed = useRecentlyViewed();

	const handleSearch = (newQuery: string) => {
		navigate({
			search: newQuery ? { query: newQuery } : {},
			replace: true,
		});
	};

	const searchResults = searchQuery.data?.pages.flat();
	const resultCount = searchResults?.length;

	return (
		<div className="mx-auto w-full max-w-6xl px-6 py-10">
			<h1 className="font-display text-3xl font-bold tracking-tight">
				Find your next game
			</h1>
			<div className="mt-5">
				<GameSearchForm defaultValue={query ?? ""} onSearch={handleSearch} />
			</div>

			{query ? (
				<>
					<div className="mt-10 flex items-baseline gap-3">
						<h2 className="text-lg font-semibold">
							Results for &ldquo;{query}&rdquo;
						</h2>
						{resultCount !== undefined && (
							<span className="text-muted-foreground text-sm tabular-nums">
								{resultCount}
								{searchQuery.hasNextPage ? "+" : ""}{" "}
								{resultCount === 1 ? "game" : "games"}
							</span>
						)}
					</div>
					<GameList
						games={searchResults}
						isLoading={searchQuery.isLoading}
						isError={searchQuery.isError}
						error={searchQuery.error}
						isFetching={
							searchQuery.isFetching && !searchQuery.isFetchingNextPage
						}
						onRetry={() => searchQuery.refetch()}
					/>
					{searchQuery.hasNextPage && (
						<div className="mt-8 flex justify-center">
							<Button
								variant="outline"
								onClick={() => searchQuery.fetchNextPage()}
								disabled={searchQuery.isFetchingNextPage}
							>
								{searchQuery.isFetchingNextPage ? "Loading..." : "Load more"}
							</Button>
						</div>
					)}
				</>
			) : (
				<>
					{recentlyViewed.length > 0 && (
						<section className="mt-10">
							<h2 className="text-lg font-semibold">Recently viewed</h2>
							<GameList
								games={recentlyViewed}
								isLoading={false}
								isError={false}
								error={null}
							/>
						</section>
					)}
					<h2 className="mt-10 text-lg font-semibold">Popular right now</h2>
					<GameList
						games={popularQuery.data?.pages.flat()}
						isLoading={popularQuery.isLoading}
						isError={popularQuery.isError}
						error={popularQuery.error}
						onRetry={() => popularQuery.refetch()}
					/>
					{popularQuery.hasNextPage && (
						<div className="mt-8 flex justify-center">
							<Button
								variant="outline"
								onClick={() => popularQuery.fetchNextPage()}
								disabled={popularQuery.isFetchingNextPage}
							>
								{popularQuery.isFetchingNextPage ? "Loading..." : "Load more"}
							</Button>
						</div>
					)}
				</>
			)}
		</div>
	);
}
