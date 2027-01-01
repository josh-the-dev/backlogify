import type { YearReview } from "@backlogify/types";
import { isOverEverywhere } from "../lib/year-in-review";

type CardSize = "wide" | "tall";

/** Enough for the cards people are passing around at the moment */
const MAX_CACHED = 100;
const drawn = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();

/**
 * Draws each card once, since drawing holds up other requests. What is on it is
 * part of the key, so a changed library gets a new one.
 */
function drawOnce(review: YearReview, size: CardSize) {
	const isOver = isOverEverywhere(review.year, new Date());
	// The whole of it rather than a hash, or two people's cards could be mixed up
	const key = JSON.stringify([size, isOver, review]);

	// Put back at the end, so the one unused the longest goes first
	const card =
		drawn.get(key) ??
		import("./year-card").then(({ drawYearCard }) =>
			drawYearCard(review, { size, isOver }),
		);
	drawn.delete(key);
	drawn.set(key, card);
	card.catch(() => drawn.delete(key));
	if (drawn.size > MAX_CACHED) drawn.delete(drawn.keys().next().value!);
	return card;
}

/** Who may see the year is checked by `load` every time, cached card or not. */
export async function answerWithCard(
	request: Request,
	load: () => Promise<YearReview | null>,
): Promise<Response> {
	// Nobody may keep a copy, or it would outlive the decision to share it
	const headers = { "Cache-Control": "no-store" };
	try {
		const review = await load();
		if (!review) return new Response("Not found", { status: 404, headers });

		const isTall = new URL(request.url).searchParams.get("size") === "tall";
		const card = await drawOnce(review, isTall ? "tall" : "wide");
		return new Response(card, {
			headers: { ...headers, "Content-Type": "image/png" },
		});
	} catch (error) {
		// Only the kind of error: its message could name someone's games
		console.error(
			"Year card failed:",
			error instanceof Error ? error.name : "unknown error",
		);
		return new Response("Card unavailable", { status: 503, headers });
	}
}
