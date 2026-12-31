import type { GameSearchResult } from "@backlogify/types";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { AlertCircle, RotateCw } from "lucide-react";
import { motion } from "motion/react";
import { Link, useHydrated } from "@tanstack/react-router";
import { GameCard } from "./GameCard";

const GRID_CLASSES =
	"grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-4 md:grid-cols-5 lg:grid-cols-6";

const grid = {
	hidden: {},
	show: { transition: { staggerChildren: 0.03 } },
};

const card = {
	hidden: { opacity: 0, y: 16 },
	show: {
		opacity: 1,
		y: 0,
		transition: { type: "spring" as const, stiffness: 300, damping: 24 },
	},
};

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

	if (isLoading) {
		return (
			<ul className={cn("mt-6", GRID_CLASSES)}>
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
			variants={grid}
			// Server-rendered games show at once, without waiting for the
			// JavaScript that would fade them in
			initial={hydrated ? "hidden" : false}
			animate="show"
			className={cn(
				"mt-6 transition-opacity duration-200",
				GRID_CLASSES,
				isFetching && "opacity-60",
			)}
		>
			{games.map((game) => (
				<motion.li key={game.id} variants={card}>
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
