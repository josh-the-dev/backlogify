import type { GameStatus, SteamGame } from "@backlogify/types";
import { Check } from "lucide-react";
import { memo } from "react";
import { hasOtherName } from "@/lib/steam-import";
import { GameCover } from "../GameSearch/GameCover";
import { StatusPicker } from "../StatusPicker";

interface SteamGameRowProps {
	game: SteamGame;
	isOwned: boolean;
	isPicked: boolean;
	status: GameStatus;
	onPick: (id: number, isPicked: boolean) => void;
	onStatusChange: (id: number, status: GameStatus) => void;
}

/** What to say about a game under its name, if anything. */
function getDetails(game: SteamGame): string {
	return [
		game.game.releaseDate?.slice(0, 4),
		hasOtherName(game) && `${game.steamName} on Steam`,
		game.playedRecently && "played in the last two weeks",
	]
		.filter(Boolean)
		.join(", ");
}

export const SteamGameRow = memo(function SteamGameRow({
	game,
	isOwned,
	isPicked,
	status,
	onPick,
	onStatusChange,
}: SteamGameRowProps) {
	const { id, name, coverUrl, boxArtUrl } = game.game;
	const details = getDetails(game);

	return (
		<div className="border-border/60 flex items-center gap-3 border-b py-2">
			<label
				className={`flex min-w-0 flex-1 items-center gap-3 ${isOwned ? "opacity-60" : "cursor-pointer"}`}
			>
				<input
					type="checkbox"
					checked={isPicked && !isOwned}
					disabled={isOwned}
					onChange={(event) => onPick(id, event.target.checked)}
					className="accent-primary size-4 shrink-0 cursor-pointer scheme-dark disabled:cursor-default"
				/>
				<GameCover
					name=""
					coverUrl={coverUrl}
					boxArtUrl={boxArtUrl}
					size="thumb"
					className="h-13 w-10 shrink-0 rounded border border-white/10 text-[0.625rem]"
				/>
				<span className="min-w-0">
					<span className="block truncate text-sm font-medium" title={name}>
						{name}
					</span>
					{details && (
						<span
							className="text-muted-foreground block truncate text-xs"
							title={details}
						>
							{details}
						</span>
					)}
				</span>
			</label>
			{isOwned && (
				<span className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs">
					<Check className="text-status-played size-4" />
					In your library
				</span>
			)}
			{isPicked && !isOwned && (
				<StatusPicker
					value={status}
					onChange={(value) => onStatusChange(id, value)}
					label={`Status of ${name}`}
					className="shrink-0"
				/>
			)}
		</div>
	);
});
