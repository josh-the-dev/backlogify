import { createFileRoute } from "@tanstack/react-router";
import { parseYear } from "../../lib/year-in-review";
import { answerWithCard } from "../../server/year-card-response";
import { getPublicYear } from "../../server/years";

/** The picture link previews show. Gone as soon as the year isn't shared. */
export const Route = createFileRoute("/u/$username_/$year_/card.png")({
	server: {
		handlers: {
			GET: ({ params: { username, year: text }, request }) =>
				answerWithCard(request, async () => {
					const year = parseYear(text);
					return year ? getPublicYear({ data: { username, year } }) : null;
				}),
		},
	},
});
