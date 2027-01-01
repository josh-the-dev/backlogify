import type { GameSearchResult } from "@backlogify/types";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
	GAME_GRID_CLASSES,
	gridVariants,
	tileVariants,
} from "@/constants/game-grid";
import { getLeavingGame } from "@/lib/cover-morph";
import { cn } from "@/lib/utils";
import { AlertCircle, RotateCw } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { Link, useHydrated } from "@tanstack/react-router";
import { GameCard } from "./GameCard";

function GameCardSkeleton() {
	return (
		<li>
			<Skeleton className="aspect-[3/4] w-full rounded-lg" />
			<Skeleton className="mt-2 h-4 w-3/4" />
			<Skeleton className="mt-1.5 h-3 w-1/3" />
		</li>
	);
}

interface GameListProps {
	games: GameSearchResult[] | undefined;
	isLoading: boolean;
	isError: boolean;
	error: Error | null;
	/* Dims the grid while a background refetch replaces its contents */
	isFetching?: boolean;
	onRetry?: () => void;
}

export function GameList({
	games,
	isLoading,
	isError,
	error,
	isFetching = false,
	onRetry,
}: GameListProps) {
	const hydrated = useHydrated();
	const [leavingGame] = useState(getLeavingGame);

	if (isLoading) {
		return (
			<ul className={cn("mt-6", GAME_GRID_CLASSES)}>
				{Array.from({ length: 12 }).map((_, i) => (
					<GameCardSkeleton key={`skeleton-${i}`} />
				))}
			</ul>
		);
	}

	if (isError) {
		return (
			<div className="mt-6">
				<Alert variant="destructive">
					<AlertCircle className="h-4 w-4" />
					<AlertDescription>
						{error?.message ?? "Something went wrong."}
					</AlertDescription>
				</Alert>
				{onRetry && (
					<Button
						variant="outline"
						size="sm"
						onClick={onRetry}
						className="mt-3"
					>
						<RotateCw className="size-4" />
						Try again
					</Button>
				)}
			</div>
		);
	}

	if (!games?.length) {
		return (
			<p className="text-muted-foreground mt-12">
				No games found. Try a different name, or fewer words.
			</p>
		);
	}

	return (
		<motion.ul
			variants={gridVariants}
			// Server-rendered games show at once, without waiting for the
			// JavaScript that would fade them in. So do those a cover is
			// shrinking back into.
			initial={hydrated && !leavingGame ? "hidden" : false}
			animate="show"
			className={cn(
				"mt-6 transition-opacity duration-200",
				GAME_GRID_CLASSES,
				isFetching && "opacity-60",
			)}
		>
			{games.map((game) => (
				<motion.li key={game.id} variants={tileVariants}>
					<Link
						to="/games/$id"
						params={{ id: game.id.toString() }}
						className="block rounded-lg"
					>
						<GameCard game={game} />
					</Link>
				</motion.li>
			))}
		</motion.ul>
	);
}
