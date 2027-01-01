import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { LoadError } from "../../components/LoadError";
import { MissingPage } from "../../components/MissingPage";
import { Page, PageHeader } from "../../components/Page";
import { StartYourOwn } from "../../components/StartYourOwn";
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
		<Page>
			<PageHeader
				label={`${username}'s ${year}${isOver ? "" : " so far"}`}
				title={describeFinishes(review.games.length)}
				isLarge
			/>
			<YearReview summary={summarizeYear(review.games, year)} isOver={isOver} />
			<StartYourOwn title="What did you finish?" />
		</Page>
	);
}
