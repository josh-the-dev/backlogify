import type { UserGame } from "@backlogify/types";
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import { GameCover } from "../GameSearch/GameCover";
import { StatusSelect, useGameControls } from "./GameControls";

const MAX_ON_PHONES = 3;
const MAX = 4;

function PlayingGame({
	game,
	className,
}: {
	game: UserGame;
	className?: string;
}) {
	const controls = useGameControls(game);

	return (
		<li className={cn("flex min-w-0 items-center gap-3", className)}>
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
					className="h-14 w-10.5 rounded border border-white/10 text-[0.625rem]"
				/>
			</Link>
			<div className="min-w-0">
				<h3 className="truncate text-sm font-medium" title={game.name}>
					<Link
						to="/games/$id"
						params={{ id: game.externalServiceId }}
						className="hover:text-primary transition-colors"
					>
						{game.name}
					</Link>
				</h3>
				<StatusSelect controls={controls} />
			</div>
		</li>
	);
}

/** The games in play, newest first. The rest are a tab away. */
export function CurrentlyPlaying({
	games,
	onSeeAll,
}: {
	games: UserGame[];
	onSeeAll: () => void;
}) {
	return (
		<section
			aria-label="Currently playing"
			className="border-border/60 bg-card rounded-xl border p-4"
		>
			<div className="flex items-baseline justify-between gap-4">
				<h2 className="font-semibold">Currently playing</h2>
				{games.length > MAX_ON_PHONES && (
					<button
						type="button"
						onClick={onSeeAll}
						className={cn(
							"text-muted-foreground hover:text-foreground text-sm underline underline-offset-4 transition-colors",
							games.length <= MAX && "sm:hidden",
						)}
					>
						See all {games.length}
					</button>
				)}
			</div>
			<ul className="mt-3 grid gap-x-5 gap-y-3 sm:grid-cols-2">
				{games.slice(0, MAX).map((game, i) => (
					<PlayingGame
						key={game.id}
						game={game}
						className={i >= MAX_ON_PHONES ? "hidden sm:flex" : undefined}
					/>
				))}
			</ul>
		</section>
	);
}
