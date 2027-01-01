import { STATUS_OPTIONS } from "@/constants/game-status";
import { getPlatforms, shortNames } from "@/lib/platforms";
import type { Platform, UserGame } from "@backlogify/types";
import { memo } from "react";
import { GameCover } from "../GameSearch/GameCover";

/** A game to tick, unless it is on the platform already. */
export const PlatformGameRow = memo(function PlatformGameRow({
	game,
	platform,
	isPicked,
	onPick,
}: {
	game: UserGame;
	platform: Platform;
	isPicked: boolean;
	onPick: (id: string, isPicked: boolean) => void;
}) {
	const platforms = getPlatforms(game);
	const isOn = platforms.includes(platform);
	const status = STATUS_OPTIONS.find(({ value }) => value === game.status);

	return (
		<label
			className={`border-border/60 flex items-center gap-3 border-b py-2 ${isOn ? "opacity-60" : "cursor-pointer"}`}
		>
			<input
				type="checkbox"
				checked={isOn || isPicked}
				disabled={isOn}
				onChange={(event) => onPick(game.id, event.target.checked)}
				className="accent-primary size-4 shrink-0 cursor-pointer scheme-dark disabled:cursor-default"
			/>
			<GameCover
				name=""
				coverUrl={game.coverUrl}
				boxArtUrl={game.boxArtUrl}
				size="thumb"
				className="h-13 w-10 shrink-0 rounded border border-white/10 text-[0.625rem]"
			/>
			<span className="min-w-0">
				<span className="block truncate text-sm font-medium" title={game.name}>
					{game.name}
				</span>
				<span className="text-muted-foreground block truncate text-xs">
					{[status?.label, shortNames(platforms)].filter(Boolean).join(" · ")}
				</span>
			</span>
		</label>
	);
});
