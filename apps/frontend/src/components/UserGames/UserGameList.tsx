import { Button } from "@/components/ui/button";
import {
	GAME_GRID_CLASSES,
	gridVariants,
	tileVariants,
} from "@/constants/game-grid";
import { STATUS_OPTIONS } from "@/constants/game-status";
import { getLeavingGame } from "@/lib/cover-morph";
import {
	describePlatform,
	type LibraryResults,
	type LibraryView,
	type StatusFilterOption,
} from "@/lib/library-view";
import { cn } from "@/lib/utils";
import type { UserGame } from "@backlogify/types";
import { AnimatePresence, motion } from "motion/react";
import { useDeferredValue, useState } from "react";
import { UserGameCard } from "./UserGameCard";
import { UserGameRow } from "./UserGameRow";

const EMPTY_COPY: Record<StatusFilterOption, string> = {
	all: "Your library is empty.",
	backlog: "Nothing in your backlog. Go queue something up.",
	playing: "You're not playing anything right now.",
	paused: "Nothing paused. Games you mean to come back to go here.",
	played: "No finished games yet. One day.",
	abandoned: "Nothing abandoned. Either great taste or great stubbornness.",
};

/* Measuring every tile to animate it takes too long in longer lists */
const MAX_ANIMATED = 60;
/* Enough to fill a tall screen */
const SHOWN_AT_ONCE = 30;

interface UserGameListProps {
	results: LibraryResults;
	view: LibraryView;
	/** Lists the matches of every status */
	onShowAll: () => void;
}

export function UserGameList({ results, view, onShowAll }: UserGameListProps) {
	const { games, counts } = results;
	const [leavingGame] = useState(getLeavingGame);

	if (games.length === 0) {
		return <NoGames view={view} matches={counts.all} onShowAll={onShowAll} />;
	}

	const isGrid = view.view === "grid";
	const Game = isGrid ? UserGameCard : UserGameRow;
	const className = isGrid ? cn("mt-6", GAME_GRID_CLASSES) : "mt-3";

	if (games.length > MAX_ANIMATED) {
		return (
			<LongList
				key={`${view.view} ${view.status}`}
				games={games}
				isGrid={isGrid}
				className={className}
			/>
		);
	}

	return (
		<motion.ul
			// Switching view replaces every game, so let them arrive together
			key={view.view}
			variants={gridVariants}
			initial={leavingGame ? false : "hidden"}
			animate="show"
			className={className}
		>
			<AnimatePresence>
				{games.map((game) => (
					<motion.li key={game.id} variants={tileVariants} exit="exit" layout>
						<Game game={game} />
					</motion.li>
				))}
			</AnimatePresence>
		</motion.ul>
	);
}

/** Shows the first screens at once, then fills in the rest in the background. */
function LongList({
	games,
	isGrid,
	className,
}: {
	games: UserGame[];
	isGrid: boolean;
	className: string;
}) {
	const isFilled = useDeferredValue(true, false);
	const [leavingGame] = useState(getLeavingGame);
	const Game = isGrid ? UserGameCard : UserGameRow;

	return (
		<ul className={className}>
			{games.map((game, i) => (
				<li
					key={game.id}
					// Skips drawing games that are off screen. That also clips what
					// sticks out, so leave room for focus rings. The height keeps a
					// game's place until it is filled in, so Back can scroll to it.
					// Even a pixel off adds up over hundreds of rows.
					className={cn(
						"-mx-2 px-2",
						// A cover can't shrink into a tile that isn't drawn
						game.externalServiceId !== leavingGame &&
							"[content-visibility:auto]",
						isGrid
							? "min-h-48 [contain-intrinsic-size:auto_13rem] sm:min-h-64 sm:[contain-intrinsic-size:auto_18rem]"
							: "min-h-17.25 [contain-intrinsic-size:auto_4.3125rem]",
					)}
				>
					{(isFilled ||
						i < SHOWN_AT_ONCE ||
						game.externalServiceId === leavingGame) && <Game game={game} />}
				</li>
			))}
		</ul>
	);
}

function NoGames({
	view: { q, status, platform },
	matches,
	onShowAll,
}: {
	view: LibraryView;
	matches: number;
	onShowAll: () => void;
}) {
	const label = STATUS_OPTIONS.find((o) => o.value === status)?.label;
	const isFiltered = q !== "" || platform !== "any";
	const kind = `No ${label ? `${label.toLowerCase()} ` : ""}games${describePlatform(platform)}`;
	const filteredCopy = q ? `${kind} match “${q}”.` : `${kind}.`;

	return (
		<div className="text-muted-foreground mt-12 flex flex-col items-center gap-4 text-center">
			<p className="max-w-full break-words">
				{isFiltered ? filteredCopy : EMPTY_COPY[status]}
			</p>
			{isFiltered && matches > 0 && (
				<Button variant="outline" size="sm" onClick={onShowAll}>
					Show {matches} in other lists
				</Button>
			)}
		</div>
	);
}
