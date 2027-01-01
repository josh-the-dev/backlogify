import { createFileRoute } from "@tanstack/react-router";
import { parseYear } from "../lib/year-in-review";
import { answerWithCard } from "../server/year-card-response";
import { getMyYear } from "../server/years";

/** The signed-in user's own card, whether or not they share the year. */
export const Route = createFileRoute("/year-in-review/$year_/card.png")({
	server: {
		handlers: {
			GET: ({ params, request }) =>
				answerWithCard(request, async () => {
					const year = parseYear(params.year);
					return year ? getMyYear({ data: { year } }) : null;
				}),
		},
	},
});
