import { Button } from "@/components/ui/button";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { LoadError } from "../../components/LoadError";
import { MissingPage } from "../../components/MissingPage";
import { YearReview } from "../../components/YearInReview/YearReview";
import { useCurrentYear } from "../../lib/current-year";
import { cardMeta, NOINDEX, pageMeta, SITE_URL } from "../../lib/seo";
import {
	cardVersion,
	describeFinishes,
	isOverEverywhere,
	parseYear,
	summarizeYear,
} from "../../lib/year-in-review";
import { loadQuery } from "../../queries/load-query";
import { publicYearQueryOptions } from "../../queries/years";

export const Route = createFileRoute("/u/$username_/$year")({
	// Unknown names and years that aren't shared both 404, so visitors can't
	// tell them apart
	loader: async ({ context, params }) => {
		const year = parseYear(params.year);
		if (!year) throw notFound();
		const review = await loadQuery(
			context.queryClient,
			publicYearQueryOptions(params.username, year),
		);
		if (!review?.username) throw notFound();
		const { username, games } = review;
		const version = cardVersion(
			games,
			username,
			isOverEverywhere(year, new Date()),
		);
		return {
			username,
			year,
			finishes: games.length,
			card: `${SITE_URL}/u/${username}/${year}/card.png?v=${version}`,
		};
	},
	head: ({ loaderData }) => {
		if (!loaderData) return {};
		const { username, year, finishes, card } = loaderData;
		const description = `${describeFinishes(finishes)} in ${year}. See what ${username} got through.`;
		return {
			meta: [
				...pageMeta({ title: `${username}'s ${year} in games`, description }),
				...cardMeta(card, description),
				// Shared with friends, not with search engines, like the backlog
				NOINDEX,
			],
		};
	},
	component: PublicYearPage,
	notFoundComponent: PublicYearNotFound,
	errorComponent: LoadError,
});

function PublicYearNotFound() {
	return (
		<MissingPage
			title="No year in review here"
			message="This page doesn't exist or isn't shared."
		/>
	);
}

function PublicYearPage() {
	const { username, year } = Route.useLoaderData();
	const { data: review } = useSuspenseQuery(
		publicYearQueryOptions(username, year),
	);
	const isOver = year < useCurrentYear();

	if (!review) return <PublicYearNotFound />;

	return (
		<div className="mx-auto w-full max-w-6xl px-6 py-10">
			<p className="text-primary text-xs font-semibold tracking-widest uppercase">
				Year in review
			</p>
			<h1 className="font-display mt-1 text-3xl font-bold tracking-tight break-words">
				{username}&apos;s {year}
				{!isOver && " so far"}
			</h1>
			<YearReview summary={summarizeYear(review.games, year)} isOver={isOver} />
			<div className="border-border/60 bg-card mt-14 flex flex-wrap items-center justify-between gap-4 rounded-xl border p-5 sm:p-6">
				<div>
					<p className="font-display text-lg font-bold tracking-tight">
						What did you finish?
					</p>
					<p className="text-muted-foreground mt-1 text-sm">
						Backlogify keeps track of the games you mean to play, and the ones
						you actually finish.
					</p>
				</div>
				<Button asChild>
					<Link to="/">Start your own</Link>
				</Button>
			</div>
		</div>
	);
}
