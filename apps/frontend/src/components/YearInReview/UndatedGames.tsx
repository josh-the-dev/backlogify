import { Button } from "@/components/ui/button";
import type { UserGame } from "@backlogify/types";
import { CalendarPlus } from "lucide-react";
import { useState } from "react";
import { isBeingAdded } from "../../queries/user-games";
import { FinishDateDialog } from "../FinishDateDialog";
import { GameCover } from "../GameSearch/GameCover";

/** Steam imports can leave hundreds */
const SHOWN_AT_FIRST = 6;

/** Played games that no year counts, with a way to fix that. */
export function UndatedGames({ games }: { games: UserGame[] }) {
	const [showAll, setShowAll] = useState(false);
	if (games.length === 0) return null;

	const shown = showAll ? games : games.slice(0, SHOWN_AT_FIRST);

	return (
		<section aria-labelledby="undated-games" className="mt-14">
			<h2 id="undated-games" className="text-lg font-semibold">
				{games.length === 1
					? "1 played game has no finish date"
					: `${games.length} played games have no finish date`}
			</h2>
			<p className="text-muted-foreground mt-1 text-sm">
				{games.length === 1 ? "It isn't" : "They aren't"} counted in any year.
				If you remember when, add it. Only you can see this list.
			</p>
			<ul className="mt-4 grid grid-cols-1 gap-x-8 sm:grid-cols-2">
				{shown.map((game) => (
					<li
						key={game.id}
						className="border-border/60 flex items-center gap-3 border-b py-2"
					>
						<GameCover
							name=""
							coverUrl={game.coverUrl}
							boxArtUrl={game.boxArtUrl}
							size="thumb"
							className="h-13 w-10 shrink-0 rounded border border-white/10 text-[0.625rem]"
						/>
						<p
							className="min-w-0 flex-1 truncate text-sm font-medium"
							title={game.name}
						>
							{game.name}
						</p>
						<FinishDateDialog game={game}>
							<Button
								variant="outline"
								size="sm"
								disabled={isBeingAdded(game)}
								aria-label={`Add a finish date to ${game.name}`}
							>
								<CalendarPlus className="size-4" />
								Add date
							</Button>
						</FinishDateDialog>
					</li>
				))}
			</ul>
			{shown.length < games.length && (
				<Button
					variant="outline"
					size="sm"
					className="mt-4"
					onClick={() => setShowAll(true)}
				>
					Show all {games.length}
				</Button>
			)}
		</section>
	);
}
