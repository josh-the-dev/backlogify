import { GAME_GRID_CLASSES } from "@/constants/game-grid";
import { formatFinishDate } from "@/lib/finish-date";
import { cn } from "@/lib/utils";
import type { YearSummary } from "@/lib/year-in-review";
import type { YearGame } from "@backlogify/types";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { GameCover } from "../GameSearch/GameCover";
import { MonthChart, monthName } from "./MonthChart";

interface YearReviewProps<T extends YearGame> {
	summary: YearSummary<T>;
	isOver: boolean;
	/** The finish date under each game. Plain text if left out. */
	renderDate?: (game: T) => ReactNode;
}

/** The same game can be there twice, so its ID alone won't do. */
function withKeys<T extends YearGame>(games: T[]): [key: string, game: T][] {
	const seen = new Map<string, number>();
	return games.map((game) => {
		const id = game.externalServiceId;
		const times = (seen.get(id) ?? 0) + 1;
		seen.set(id, times);
		return [`${id}-${times}`, game];
	});
}

/** What someone finished in a year, for them or for visitors. */
export function YearReview<T extends YearGame>({
	summary,
	isOver,
	renderDate = (game) => (
		<p className="text-muted-foreground text-xs">
			{formatFinishDate(game.finishedAt)}
		</p>
	),
}: YearReviewProps<T>) {
	const { games, stats } = summary;

	return (
		<>
			{stats && (
				<div className="mt-8 grid gap-8 lg:grid-cols-[2fr_1fr] lg:gap-12">
					<MonthChart months={stats.months} />
					<dl className="grid content-center gap-5">
						{stats.first && <Highlight label="First" game={stats.first} />}
						{stats.last && (
							<Highlight
								label={isOver ? "Last" : "Most recent"}
								game={stats.last}
							/>
						)}
						{stats.busiestMonth !== null && (
							<div>
								<dt className="text-muted-foreground text-xs">Busiest month</dt>
								<dd className="mt-0.5 font-medium">
									{monthName(stats.busiestMonth)}, with{" "}
									{stats.months[stats.busiestMonth]}
								</dd>
							</div>
						)}
					</dl>
				</div>
			)}
			<ol
				aria-label="Finished games"
				className={cn(
					"mt-10",
					stats
						? GAME_GRID_CLASSES
						: "grid max-w-xl grid-cols-2 gap-x-4 sm:gap-x-6",
				)}
			>
				{withKeys(games).map(([key, game]) => (
					<li key={key} className="min-w-0">
						<FinishedGame game={game} isLarge={!stats} />
						{renderDate(game)}
					</li>
				))}
			</ol>
		</>
	);
}

function Highlight({ label, game }: { label: string; game: YearGame }) {
	return (
		<div>
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className="mt-0.5 font-medium">{game.name}</dd>
			<dd className="text-muted-foreground text-xs">
				{formatFinishDate(game.finishedAt)}
			</dd>
		</div>
	);
}

function FinishedGame({ game, isLarge }: { game: YearGame; isLarge: boolean }) {
	return (
		<div className="group">
			<div className="border-border/60 bg-card group-hover:border-primary/60 overflow-hidden rounded-lg border transition-colors duration-200">
				<Link
					to="/games/$id"
					params={{ id: game.externalServiceId }}
					aria-label={`View ${game.name}`}
					className="block"
				>
					<GameCover
						name={game.name}
						coverUrl={game.coverUrl}
						boxArtUrl={game.boxArtUrl}
						// RAWG's small copies are too coarse for the large ones
						size={isLarge ? undefined : "tile"}
						className="aspect-[3/4] w-full transition-transform duration-300 motion-safe:group-hover:scale-[1.04]"
					/>
				</Link>
			</div>
			<h3
				className={cn(
					"mt-2 font-medium",
					isLarge ? "text-base" : "line-clamp-1 text-sm",
				)}
				title={game.name}
			>
				{game.name}
			</h3>
		</div>
	);
}
