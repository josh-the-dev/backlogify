import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { GameDetails } from "../../components/GameDetails/GameDetails";
import { GameDetailsLoading } from "../../components/GameDetails/GameDetailsLoading";
import { LoadError } from "../../components/LoadError";
import { MissingPage } from "../../components/MissingPage";
import { RAWG_ID_PATTERN } from "../../lib/rawg-id";
import { addRecentlyViewed } from "../../lib/recently-viewed";
import {
	canonicalLink,
	coverMeta,
	NOINDEX,
	pageMeta,
	SITE_URL,
	structuredData,
} from "../../lib/seo";
import {
	gameDetailsQueryOptions,
	loadGameCommunity,
} from "../../queries/games";
import { loadQuery } from "../../queries/load-query";

/** RAWG descriptions are HTML; flatten to plain text for meta tags. */
function toMetaDescription(html: string | null, max = 200): string | null {
	if (!html) return null;
	const text = html
		.replace(/<[^>]*>/g, " ")
		.replace(/\s+/g, " ")
		.trim();
	if (!text) return null;
	return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export const Route = createFileRoute("/games/$id")({
	// Warm the query cache, record the view for the "recently viewed" shelf, and
	// surface metadata so `head` can set the tab title and social cards
	// declaratively. A missing game is a 404 and a failed lookup a 500, so
	// search engines drop the first but come back for the second.
	loader: async ({ context, params }) => {
		if (!RAWG_ID_PATTERN.test(params.id)) throw notFound();
		const [game, community] = await Promise.all([
			loadQuery(context.queryClient, gameDetailsQueryOptions(params.id)),
			loadGameCommunity(context.queryClient, params.id),
		]);
		if (!game) throw notFound();
		addRecentlyViewed({
			id: game.id,
			name: game.name,
			coverUrl: game.coverUrl,
			boxArtUrl: game.boxArtUrl,
			releaseDate: game.releaseDate,
			metacritic: null,
		});
		return {
			id: game.id,
			title: game.name,
			description: toMetaDescription(game.description),
			// Social cards are landscape, like RAWG's pictures and unlike box art
			image: game.coverUrl,
			releaseDate: game.releaseDate,
			genres: game.genres,
			platforms: game.platforms,
			community,
		};
	},
	head: ({ loaderData }) => {
		if (!loaderData) return {};
		const { id, title, description, image, community } = loaderData;
		// Without counts the page only repeats RAWG, which Google treats as
		// scraping. Counts that failed to load are no reason to drop a page.
		const indexed = community?.people !== 0;
		const link = canonicalLink(`/games/${id}`);
		const url = link.href;
		return {
			links: indexed ? [link] : [],
			meta: [
				...pageMeta({ title, description }),
				...coverMeta(image),
				...(indexed ? [] : [NOINDEX]),
			],
			scripts: [
				structuredData(
					{
						"@type": "VideoGame",
						name: title,
						url,
						description: description ?? undefined,
						image: image ?? undefined,
						datePublished: loaderData.releaseDate ?? undefined,
						genre: loaderData.genres,
						gamePlatform: loaderData.platforms,
					},
					{
						"@type": "BreadcrumbList",
						itemListElement: [
							{
								"@type": "ListItem",
								position: 1,
								name: "Games",
								item: `${SITE_URL}/games`,
							},
							{ "@type": "ListItem", position: 2, name: title, item: url },
						],
					},
				),
			],
		};
	},
	component: GameDetailsPage,
	pendingComponent: GameDetailsLoading,
	notFoundComponent: GameNotFound,
	errorComponent: LoadError,
});

function GameDetailsPage() {
	const { id } = Route.useParams();
	const { community } = Route.useLoaderData();
	const { data: game } = useSuspenseQuery(gameDetailsQueryOptions(id));

	if (!game) return <GameNotFound />;

	return <GameDetails game={game} community={community} />;
}

function GameNotFound() {
	return (
		<MissingPage
			title="Game not found"
			message="It may have been removed, or the link may be wrong."
		/>
	);
}
