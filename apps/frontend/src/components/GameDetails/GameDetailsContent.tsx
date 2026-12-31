import type { GameDetails as GameDetailsType } from "@backlogify/types";
import { Show } from "@clerk/tanstack-react-start";
import { format, parseISO } from "date-fns";
import { AddToBacklogButton } from "../AddToBacklogButton";
import { GameCover } from "../GameSearch/GameCover";
import { GameExtras } from "./GameExtras";
import { GameNote } from "./GameNote";
import { PlayNextButton } from "./PlayNextButton";

export function GameDetailsContent({ game }: { game: GameDetailsType }) {
	// parseISO reads a date without a time as local, so the day never shifts
	const formattedDate = game.releaseDate
		? format(parseISO(game.releaseDate), "d MMM yyyy")
		: null;

	const metaLine = [formattedDate, ...(game.genres ?? [])]
		.filter(Boolean)
		.join(" · ");

	return (
		<div className="mx-auto w-full max-w-5xl px-6 pt-12 pb-16 sm:pt-24">
			<div className="flex flex-col gap-8 sm:flex-row sm:items-end">
				<GameCover
					name={game.name}
					coverUrl={game.coverUrl}
					className="aspect-[3/4] w-40 shrink-0 rounded-xl border border-white/10 shadow-2xl sm:w-52"
				/>
				<div className="min-w-0 flex-1 pb-1">
					<h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">
						{game.name}
					</h1>
					{metaLine && (
						<p className="text-muted-foreground mt-3 text-sm">{metaLine}</p>
					)}
					<div className="mt-6 flex flex-wrap items-center gap-2">
						<AddToBacklogButton
							externalServiceId={game.id.toString()}
							name={game.name}
							coverUrl={game.coverUrl}
						/>
						<Show when="signed-in">
							<PlayNextButton externalServiceId={game.id.toString()} />
						</Show>
					</div>
				</div>
			</div>

			{game.platforms?.length > 0 && (
				<p className="mt-10 text-sm">
					<span className="font-medium">Platforms</span>{" "}
					<span className="text-muted-foreground">
						{game.platforms.join(", ")}
					</span>
				</p>
			)}

			<div
				className="game-description text-muted-foreground mt-6 max-w-3xl text-[15px] leading-relaxed"
				// Sanitized by the getGameDetails server function
				dangerouslySetInnerHTML={{ __html: game.description }}
			/>

			<Show when="signed-in">
				<GameNote externalServiceId={game.id.toString()} />
			</Show>

			<GameExtras gameId={game.id.toString()} />
		</div>
	);
}
