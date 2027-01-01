import { createFileRoute, notFound } from "@tanstack/react-router";
import { MissingPage } from "../components/MissingPage";
import { MyYear } from "../components/YearInReview/MyYear";
import { NOINDEX, pageMeta } from "../lib/seo";
import { parseYear } from "../lib/year-in-review";
import { requireSignIn } from "../server/session";

export const Route = createFileRoute("/year-in-review/$year")({
	beforeLoad: ({ location }) => requireSignIn(location),
	loader: ({ params }) => {
		const year = parseYear(params.year);
		if (!year) throw notFound();
		return { year };
	},
	head: ({ loaderData }) => ({
		meta: [
			...pageMeta({
				title: loaderData ? `Your ${loaderData.year}` : "Year in review",
				description: "The games you finished this year, month by month.",
			}),
			NOINDEX,
		],
	}),
	component: MyYearPage,
	notFoundComponent: () => (
		<MissingPage
			title="No such year"
			message="There is no year in review at this address."
		/>
	),
});

function MyYearPage() {
	return <MyYear year={Route.useLoaderData().year} />;
}
