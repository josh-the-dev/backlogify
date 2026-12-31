import type { GameStatus } from "@backlogify/types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { LoadError } from "../../components/LoadError";
import { MissingPage } from "../../components/MissingPage";
import { PublicGameList } from "../../components/PublicBacklog/PublicGameList";
import { LibraryStats } from "../../components/UserGames/LibraryStats";
import { StatusFilter } from "../../components/UserGames/StatusFilter";
import { UpNextCard } from "../../components/UserGames/UpNextCard";
import { canonicalLink } from "../../lib/seo";
import { loadQuery } from "../../queries/load-query";
import { publicBacklogQueryOptions } from "../../queries/profiles";

type FilterOption = GameStatus | "all";

export const Route = createFileRoute("/u/$username")({
	// Warm the cache and surface metadata for the tab title + social cards.
	// Missing and private backlogs both 404, so visitors can't tell them apart.
	loader: async ({ context, params }) => {
		const backlog = await loadQuery(
			context.queryClient,
			publicBacklogQueryOptions(params.username),
		);
		if (!backlog) throw notFound();
		const cover =
			backlog.games.find((g) => g.pinnedAt)?.coverUrl ??
			backlog.games[0]?.coverUrl ??
			null;
		return { username: backlog.username, image: cover };
	},
	head: ({ loaderData }) => {
		if (!loaderData) return {};
		const title = `${loaderData.username}'s backlog - Backlogify`;
		const description = `See the games ${loaderData.username} is playing, has finished, and means to get to.`;
		const { image } = loaderData;
		return {
			links: [canonicalLink(`/u/${loaderData.username}`)],
			meta: [
				{ title },
				{ property: "og:title", content: title },
				{ property: "og:type", content: "website" },
				{ name: "description", content: description },
				{ property: "og:description", content: description },
				{ name: "twitter:description", content: description },
				...(image
					? [
							{ property: "og:image", content: image },
							{ name: "twitter:image", content: image },
						]
					: []),
				{
					name: "twitter:card",
					content: image ? "summary_large_image" : "summary",
				},
				{ name: "twitter:title", content: title },
			],
		};
	},
	component: PublicBacklogPage,
	pendingComponent: PublicBacklogLoading,
	notFoundComponent: PublicBacklogNotFound,
	errorComponent: LoadError,
});

function PublicBacklogLoading() {
	return (
		<div className="mx-auto w-full max-w-6xl px-6 py-10">
			<p className="text-muted-foreground">Loading backlog…</p>
		</div>
	);
}

function PublicBacklogNotFound() {
	return (
		<MissingPage
			title="No public backlog here"
			message="This backlog doesn't exist or isn't shared."
		/>
	);
}

function PublicBacklogPage() {
	const { username } = Route.useParams();
	const [statusFilter, setStatusFilter] = useState<FilterOption>("all");
	const { data: backlog } = useSuspenseQuery(
		publicBacklogQueryOptions(username),
	);

	if (!backlog) return <PublicBacklogNotFound />;

	const { games } = backlog;
	const upNext = games.find((g) => g.pinnedAt);
	const counts: Record<FilterOption, number> = {
		all: games.length,
		backlog: games.filter((g) => g.status === "backlog").length,
		playing: games.filter((g) => g.status === "playing").length,
		played: games.filter((g) => g.status === "played").length,
		abandoned: games.filter((g) => g.status === "abandoned").length,
	};

	return (
		<div className="mx-auto w-full max-w-6xl px-6 py-10">
			<div>
				<p className="text-primary text-xs font-semibold tracking-widest uppercase">
					Public backlog
				</p>
				<h1 className="font-display mt-1 text-3xl font-bold tracking-tight">
					{backlog.username}
				</h1>
				<p className="text-muted-foreground mt-1 text-sm">
					{games.length === 1 ? "1 game" : `${games.length} games`}
				</p>
			</div>

			{games.length === 0 ? (
				<p className="text-muted-foreground mt-16 text-center">
					This backlog is empty.
				</p>
			) : (
				<>
					{upNext && <UpNextCard game={upNext} readOnly />}
					<LibraryStats games={games} />
					<div className="mt-6">
						<StatusFilter
							value={statusFilter}
							onChange={setStatusFilter}
							counts={counts}
						/>
					</div>
					<PublicGameList games={games} statusFilter={statusFilter} />
				</>
			)}
		</div>
	);
}
