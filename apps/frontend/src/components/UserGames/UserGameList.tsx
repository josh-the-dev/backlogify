import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
	GAME_GRID_CLASSES,
	gridVariants,
	tileVariants,
} from "@/constants/game-grid";
import { STATUS_ORDER } from "@/constants/game-status";
import type { GameStatus, UserGame } from "@backlogify/types";
import { AlertCircle, Gamepad2, RotateCw, Search } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type { UseQueryResult } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { UserGameCard } from "./UserGameCard";

const EMPTY_FILTER_COPY: Record<GameStatus, string> = {
	backlog: "Nothing in your backlog. Go queue something up.",
	playing: "You're not playing anything right now.",
	played: "No finished games yet. One day.",
	abandoned: "Nothing abandoned. Either great taste or great stubbornness.",
};

function UserGameCardSkeleton() {
	return (
		<li>
			<Skeleton className="aspect-[3/4] w-full rounded-lg" />
			<Skeleton className="mt-2 h-4 w-3/4" />
			<Skeleton className="mt-1.5 h-3 w-1/2" />
		</li>
	);
}

interface UserGameListProps {
	query: UseQueryResult<UserGame[], Error>;
	statusFilter: GameStatus | "all";
}

export function UserGameList({ query, statusFilter }: UserGameListProps) {
	if (query.isLoading) {
		return (
			<ul className={`mt-6 ${GAME_GRID_CLASSES}`}>
				{Array.from({ length: 10 }).map((_, i) => (
					<UserGameCardSkeleton key={`skeleton-${i}`} />
				))}
			</ul>
		);
	}

	if (query.isError) {
		return (
			<div className="mt-6">
				<Alert variant="destructive">
					<AlertCircle className="h-4 w-4" />
					<AlertDescription>{query.error.message}</AlertDescription>
				</Alert>
				<Button
					variant="outline"
					size="sm"
					onClick={() => query.refetch()}
					className="mt-3"
				>
					<RotateCw className="size-4" />
					Try again
				</Button>
			</div>
		);
	}

	const games = query.data ?? [];
	const filteredGames =
		statusFilter === "all"
			? [...games].sort(
					(a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status],
				)
			: games.filter((g) => g.status === statusFilter);

	if (games.length === 0) {
		return (
			<div className="mt-16 flex flex-col items-center gap-5 text-center">
				<div className="border-border bg-card flex size-14 items-center justify-center rounded-2xl border">
					<Gamepad2 className="text-muted-foreground size-7" />
				</div>
				<div>
					<p className="font-medium">Your library is empty</p>
					<p className="text-muted-foreground mt-1 text-sm">
						Find the games you keep meaning to play and queue them up.
					</p>
				</div>
				<Button size="sm" asChild>
					<Link to="/games">
						<Search className="size-4" />
						Browse games
					</Link>
				</Button>
			</div>
		);
	}

	if (filteredGames.length === 0 && statusFilter !== "all") {
		return (
			<p className="text-muted-foreground mt-12 text-center">
				{EMPTY_FILTER_COPY[statusFilter]}
			</p>
		);
	}

	return (
		<motion.ul
			variants={gridVariants}
			initial="hidden"
			animate="show"
			className={`mt-6 ${GAME_GRID_CLASSES}`}
		>
			<AnimatePresence>
				{filteredGames.map((game) => (
					<motion.li key={game.id} variants={tileVariants} exit="exit" layout>
						<UserGameCard game={game} />
					</motion.li>
				))}
			</AnimatePresence>
		</motion.ul>
	);
}
