import { getPlatforms, shortNames } from "@/lib/platforms";
import { getHoursLeft } from "@/lib/time-to-beat";
import { cn } from "@/lib/utils";
import type { UserGame } from "@backlogify/types";
import { Link } from "@tanstack/react-router";
import { formatDistanceToNowStrict } from "date-fns";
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

const ICON_BUTTON = "text-muted-foreground size-9 sm:size-8";

/** A game in the list view of My Games. */
export const UserGameRow = memo(function UserGameRow({
	game,
}: {
	game: UserGame;
}) {
	const controls = useGameControls(game);
	const platforms = shortNames(getPlatforms(game));

	return (
		<div className="border-border/60 flex items-center gap-3 border-b py-2">
			<Link
				to="/games/$id"
				params={{ id: game.externalServiceId }}
				// The name beside it is the same link
				tabIndex={-1}
				aria-hidden
				className="shrink-0"
			>
				<GameCover
					name=""
					coverUrl={game.coverUrl}
					boxArtUrl={game.boxArtUrl}
					size="thumb"
					className="h-13 w-10 rounded border border-white/10 text-[0.625rem]"
				/>
			</Link>
			<div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
				<div className="min-w-0 flex-1">
					<h3 className="truncate text-sm font-medium" title={game.name}>
						<Link
							to="/games/$id"
							params={{ id: game.externalServiceId }}
							className="hover:text-primary transition-colors"
						>
							{game.name}
						</Link>
					</h3>
					{(platforms || game.note) && (
						<p
							className={cn(
								"text-muted-foreground truncate text-xs",
								!game.note && "max-sm:hidden",
							)}
							title={game.note ?? undefined}
						>
							{/* No room for it on phones, where the filter does the job */}
							{platforms && (
								<span className="max-sm:hidden">
									{platforms}
									{game.note && " · "}
								</span>
							)}
							{game.note && <i>{game.note}</i>}
						</p>
					)}
				</div>
				{/* Under the name on phones, in columns of their own elsewhere */}
				<div className="flex items-center gap-1 sm:contents">
					<StatusSelect controls={controls} className="sm:order-2 sm:w-32" />
					<div className="min-w-0 sm:order-1 sm:w-44">
						{game.status === "played" ? (
							<FinishDate controls={controls} />
						) : (
							<p className="text-muted-foreground flex gap-2 text-xs">
								<HoursLeft game={game} className="shrink-0 tabular-nums" />
								<span
									className={cn(
										"truncate",
										// There is only room for one of them on phones
										getHoursLeft(game) !== null && "max-sm:hidden",
									)}
								>
									Added {formatDistanceToNowStrict(game.addedAt)} ago
								</span>
							</p>
						)}
					</div>
				</div>
			</div>
			<div className="flex shrink-0 justify-end sm:w-16">
				<PinButton
					controls={controls}
					className={`${ICON_BUTTON} hover:bg-primary hover:text-primary-foreground`}
				/>
				<PlayAgainButton
					controls={controls}
					className={`${ICON_BUTTON} hover:bg-primary hover:text-primary-foreground`}
				/>
				<RemoveButton controls={controls} className={ICON_BUTTON} />
			</div>
		</div>
	);
});
