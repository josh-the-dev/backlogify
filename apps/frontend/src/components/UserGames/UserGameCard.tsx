import type { UserGame } from "@backlogify/types";
import { Link } from "@tanstack/react-router";
import { memo } from "react";
import { GameCover } from "../GameSearch/GameCover";
import {
	FinishDate,
	PinButton,
	PlayAgainButton,
	RemoveButton,
	StatusSelect,
	useGameControls,
} from "./GameControls";
import { HoursLeft } from "./HoursLeft";

const OVERLAY_BUTTON =
	"absolute top-1.5 size-7 bg-black/60 text-white/80 backdrop-blur-sm can-hover:opacity-0 can-hover:group-hover:opacity-100 can-hover:focus-visible:opacity-100";

/** A game in the grid view of My Games. */
export const UserGameCard = memo(function UserGameCard({
	game,
}: {
	game: UserGame;
}) {
	const controls = useGameControls(game);

	return (
		<div className="group">
			<div className="border-border/60 bg-card group-hover:border-primary/60 relative overflow-hidden rounded-lg border transition-colors duration-200">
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
						size="tile"
						className="aspect-[3/4] w-full transition-transform duration-300 motion-safe:group-hover:scale-[1.04]"
					/>
				</Link>
				<HoursLeft
					game={game}
					// Clicks belong to the cover beneath
					className="pointer-events-none absolute right-1.5 bottom-1.5 rounded bg-black/70 px-1.5 py-0.5 text-xs font-medium text-white/90 tabular-nums"
				/>
				<PinButton
					controls={controls}
					className={`${OVERLAY_BUTTON} hover:bg-primary hover:text-primary-foreground left-1.5`}
				/>
				<PlayAgainButton
					controls={controls}
					className={`${OVERLAY_BUTTON} hover:bg-primary hover:text-primary-foreground left-1.5`}
				/>
				<RemoveButton
					controls={controls}
					className={`${OVERLAY_BUTTON} right-1.5`}
				/>
			</div>

			<h3 className="mt-2 line-clamp-1 text-sm font-medium" title={game.name}>
				{game.name}
			</h3>
			<StatusSelect controls={controls} className="mt-0.5" />
			<FinishDate controls={controls} />
			{game.note && (
				<p
					className="text-muted-foreground line-clamp-1 text-xs italic"
					title={game.note}
				>
					{game.note}
				</p>
			)}
		</div>
	);
});
