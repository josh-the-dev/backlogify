import { Button } from "@/components/ui/button";
import { useCurrentMonth } from "@/lib/current-year";
import { toDatedFinishes } from "@/lib/replays";
import {
	describeFinishes,
	findUndated,
	isReviewSeason,
	summarizeYear,
	yearToReview,
} from "@/lib/year-in-review";
import type { UserGame } from "@backlogify/types";
import { Link } from "@tanstack/react-router";

/** Points to the year in review around New Year, if there is one to see. */
export function YearBanner({ games }: { games: UserGame[] }) {
	const today = useCurrentMonth();
	if (!isReviewSeason(today)) return null;

	const year = yearToReview(today);
	const finishes = summarizeYear(toDatedFinishes(games), year).games;
	if (finishes.length === 0 && findUndated(games).length === 0) return null;

	const isOver = year < today.year;

	return (
		<section
			aria-label="Year in review"
			className="border-primary/40 bg-card mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border px-5 py-4"
		>
			<div>
				<p className="font-display text-lg font-bold tracking-tight">
					Your {year}
					{!isOver && " so far"}
				</p>
				<p className="text-muted-foreground text-sm">
					{finishes.length > 0
						? `${describeFinishes(finishes)}.`
						: "Add a few finish dates to see it."}
				</p>
			</div>
			<Button size="sm" asChild>
				<Link to="/year-in-review/$year" params={{ year: String(year) }}>
					See your {year}
				</Link>
			</Button>
		</section>
	);
}
