import { formatHours } from "@/lib/time-to-beat";
import type {
	GameCommunity as GameCommunityType,
	GameDetails as GameDetailsType,
} from "@backlogify/types";
import { Show } from "@clerk/tanstack-react-start";
import { format, parseISO } from "date-fns";
import { AddToBacklogButton } from "../AddToBacklogButton";
import { GameCover } from "../GameSearch/GameCover";
import { FinishDateButton } from "./FinishDateButton";
import { GameCommunity } from "./GameCommunity";
import { GameExtras } from "./GameExtras";
import { GameNote } from "./GameNote";
import { PlatformsButton } from "./PlatformsButton";
import { PlayNextButton } from "./PlayNextButton";
import { ReplayButton } from "./ReplayButton";

export interface GameDetailsProps {
	game: GameDetailsType;
	/** null when the counts could not be loaded */
	community: GameCommunityType | null;
}

export function GameDetailsContent({ game, community }: GameDetailsProps) {
	// parseISO reads a date without a time as local, so the day never shifts
	const formattedDate = game.releaseDate
		? format(parseISO(game.releaseDate), "d MMM yyyy")
		: null;

	const metaLine = [formattedDate, ...(game.genres ?? [])]
		.filter(Boolean)
		.join(" · ");

	return (
		<div className="mx-auto w-full max-w-6xl px-6 pt-12 pb-16 sm:pt-24">
			<div className="flex flex-col gap-8 sm:flex-row sm:items-end">
				<GameCover
					// A new picture, rather than the last game's until it loads
					key={game.id}
					name={game.name}
					coverUrl={game.coverUrl}
					boxArtUrl={game.boxArtUrl}
					size="page"
					className="aspect-[3/4] w-40 shrink-0 rounded-xl border border-white/10 bg-cover bg-center shadow-2xl sm:w-52"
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
							boxArtUrl={game.boxArtUrl}
						/>
						<Show when="signed-in">
							<PlayNextButton externalServiceId={game.id.toString()} />
							<FinishDateButton externalServiceId={game.id.toString()} />
							<ReplayButton externalServiceId={game.id.toString()} />
							<PlatformsButton
								externalServiceId={game.id.toString()}
								rawgPlatforms={game.platforms}
							/>
						</Show>
					</div>
				</div>
			</div>

			<div className="mt-10 space-y-3 empty:hidden">
				{game.platforms?.length > 0 && (
					<p className="text-sm">
						<span className="font-medium">Platforms</span>{" "}
						<span className="text-muted-foreground">
							{game.platforms.join(", ")}
						</span>
					</p>
				)}
				{game.hoursToBeat !== null && (
					<p className="text-sm">
						<span className="font-medium">Time to beat</span>{" "}
						<span className="text-muted-foreground">
							{`${formatHours(game.hoursToBeat)}, with some extras. From `}
							<a
								href="https://www.igdb.com"
								target="_blank"
								rel="noopener noreferrer"
								className="hover:text-foreground underline underline-offset-4 transition-colors"
							>
								IGDB
							</a>
						</span>
					</p>
				)}
				{community && community.people > 0 && (
					<GameCommunity community={community} />
				)}
			</div>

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
