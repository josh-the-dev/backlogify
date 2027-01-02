import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentYear } from "@/lib/current-year";
import { formatFinishDate } from "@/lib/finish-date";
import { toDatedFinishes } from "@/lib/replays";
import {
	describeFinishes,
	findUndated,
	listYears,
	summarizeYear,
} from "@/lib/year-in-review";
import type { UserGame } from "@backlogify/types";
import { useAuth } from "@clerk/tanstack-react-start";
import { Link } from "@tanstack/react-router";
import { RotateCw } from "lucide-react";
import { isBeingAdded, useUserGames } from "../../queries/user-games";
import { FinishDateDialog } from "../FinishDateDialog";
import { Page, PageHeader } from "../Page";
import { ShareYear } from "./ShareYear";
import { UndatedGames } from "./UndatedGames";
import { YearReview } from "./YearReview";

/** The signed-in user's year, which only they see unless they share it. */
export function MyYear({ year }: { year: number }) {
	const { userId } = useAuth();
	const currentYear = useCurrentYear();
	const { data: games, isError, dataUpdatedAt, refetch } = useUserGames();
	const isOver = year < currentYear;
	const name = isOver ? `Your ${year}` : `Your ${year} so far`;
	const finishes = games
		? summarizeYear(toDatedFinishes(games), year).games
		: [];

	// Signing out takes a moment, as on My Games
	if (!userId) return null;

	return (
		<Page>
			{finishes.length > 0 ? (
				<PageHeader
					label={name}
					title={describeFinishes(finishes)}
					isLarge
					backToMyGames
				/>
			) : (
				<PageHeader title={name} backToMyGames />
			)}
			{isError && !games && (
				<div className="mt-6">
					<p className="text-muted-foreground text-sm">
						Couldn&apos;t load your games.
					</p>
					<Button
						variant="outline"
						size="sm"
						onClick={() => refetch()}
						className="mt-3"
					>
						<RotateCw className="size-4" />
						Try again
					</Button>
				</div>
			)}
			{!isError && !games && <Skeleton className="mt-8 h-64 rounded-xl" />}
			{games && (
				<>
					<YearLinks years={listYears(toDatedFinishes(games), currentYear)} />
					<Review
						games={games}
						year={year}
						isOver={isOver}
						version={dataUpdatedAt}
					/>
				</>
			)}
		</Page>
	);
}

function YearLinks({ years }: { years: number[] }) {
	return (
		<nav aria-label="Years" className="mt-4 flex flex-wrap gap-1">
			{years.map((year) => (
				<Button
					key={year}
					variant="ghost"
					size="sm"
					asChild
					className="text-muted-foreground data-[status=active]:bg-accent/60 data-[status=active]:text-foreground tabular-nums"
				>
					<Link to="/year-in-review/$year" params={{ year: String(year) }}>
						{year}
					</Link>
				</Button>
			))}
		</nav>
	);
}

function Review({
	games,
	year,
	isOver,
	version,
}: {
	games: UserGame[];
	year: number;
	isOver: boolean;
	version: number;
}) {
	const summary = summarizeYear(toDatedFinishes(games), year);
	const finishes = summary.games;

	return (
		<>
			{finishes.length > 0 ? (
				<>
					<YearReview
						summary={summary}
						isOver={isOver}
						renderDate={({ game, finishedAt }) => (
							<EditableDate game={game} finishedAt={finishedAt} />
						)}
					/>
					<p className="text-muted-foreground mt-6 text-sm">
						Games you add as Played get that day&apos;s date. If one is wrong,
						select the date to change it.
					</p>
				</>
			) : (
				<div className="mt-8">
					<p className="font-medium">No finish dates in {year}</p>
					<p className="text-muted-foreground mt-1 text-sm">
						Games show up here once they&apos;re marked Played, with a finish
						date in {year}.
					</p>
				</div>
			)}
			<ShareYear key={year} year={year} finishes={finishes} version={version} />
			<UndatedGames games={findUndated(games)} />
		</>
	);
}

function EditableDate({
	game,
	finishedAt,
}: {
	game: UserGame;
	finishedAt: string;
}) {
	const date = formatFinishDate(finishedAt);

	return (
		<FinishDateDialog game={game}>
			<button
				type="button"
				disabled={isBeingAdded(game)}
				aria-label={`Finished ${date}. Change the date for ${game.name}`}
				className="text-muted-foreground hover:text-foreground text-xs underline decoration-dotted underline-offset-4 transition-colors"
			>
				{date}
			</button>
		</FinishDateDialog>
	);
}
