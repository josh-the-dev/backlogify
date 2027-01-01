import {
	GAME_GRID_CLASSES,
	gridVariants,
	tileVariants,
} from "@/constants/game-grid";
import { STATUS_ORDER } from "@/constants/game-status";
import { getLeavingGame } from "@/lib/cover-morph";
import type { GameStatus, PublicGame } from "@backlogify/types";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { PublicGameCard } from "./PublicGameCard";

interface PublicGameListProps {
	games: PublicGame[];
	statusFilter: GameStatus | "all";
}

export function PublicGameList({ games, statusFilter }: PublicGameListProps) {
	const [leavingGame] = useState(getLeavingGame);
	const filteredGames =
		statusFilter === "all"
			? [...games].sort(
					(a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status],
				)
			: games.filter((g) => g.status === statusFilter);

	if (filteredGames.length === 0) {
		return (
			<p className="text-muted-foreground mt-12 text-center">
				Nothing here under this filter.
			</p>
		);
	}

	return (
		<motion.ul
			variants={gridVariants}
			initial={leavingGame ? false : "hidden"}
			animate="show"
			className={`mt-6 ${GAME_GRID_CLASSES}`}
		>
			<AnimatePresence>
				{filteredGames.map((game) => (
					<motion.li key={game.id} variants={tileVariants} exit="exit" layout>
						<PublicGameCard game={game} />
					</motion.li>
				))}
			</AnimatePresence>
		</motion.ul>
	);
}
