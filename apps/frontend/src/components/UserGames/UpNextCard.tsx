import { STATUS_DOT_CLASSES, STATUS_OPTIONS } from "@/constants/game-status";
import { getLeavingGame } from "@/lib/cover-morph";
import { cn } from "@/lib/utils";
import type { PublicGame } from "@backlogify/types";
import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { GameCover } from "../GameSearch/GameCover";

// The home page shows this too, so it must not import Motion or the controls
// in MyUpNextCard.tsx, which would make that page much slower to open.

/** The frame around whatever is, or could be, up next. */
export function UpNextSlot({
	game,
	className,
	children,
}: {
	game: PublicGame;
	className: string;
	children: ReactNode;
}) {
	const [leavingGame] = useState(getLeavingGame);

	return (
		<section
			aria-label="Up next"
			className={cn(
				"relative overflow-hidden rounded-xl border",
				!leavingGame &&
					"animate-in fade-in slide-in-from-bottom-3 duration-300",
				className,
			)}
		>
			<div className="flex gap-4 p-4 sm:gap-6">
				<Link
					to="/games/$id"
					params={{ id: game.externalServiceId }}
					aria-label={`View ${game.name}`}
					className="shrink-0 self-center"
				>
					<GameCover
						name={game.name}
						coverUrl={game.coverUrl}
						boxArtUrl={game.boxArtUrl}
						size="tile"
						className="aspect-[3/4] w-24 rounded-lg border border-white/10 shadow-lg transition-transform duration-300 motion-safe:hover:scale-[1.03] sm:w-32"
					/>
				</Link>
				<div className="min-w-0 flex-1 self-center py-1">
					<p className="text-primary text-sm font-semibold">Up next</p>
					{children}
				</div>
			</div>
		</section>
	);
}

/**
 * The single pinned game, as shown on the public /u/:username page. My Games
 * passes its controls in.
 */
export function UpNextCard({
	game,
	note,
	status,
	unpin,
	actions,
	className,
}: {
	game: PublicGame;
	note?: string | null;
	status?: ReactNode;
	unpin?: ReactNode;
	actions?: ReactNode;
	className?: string;
}) {
	return (
		<UpNextSlot
			game={game}
			className={cn(
				"border-primary/40 from-primary/10 via-card to-card bg-gradient-to-r",
				className,
			)}
		>
			<h2
				className={cn(
					"font-display mt-1.5 text-2xl font-bold tracking-tight break-words sm:text-3xl",
					unpin && "pr-6",
				)}
			>
				<Link
					to="/games/$id"
					params={{ id: game.externalServiceId }}
					className="hover:text-primary transition-colors"
				>
					{game.name}
				</Link>
			</h2>
			{status ?? (
				<p className="text-muted-foreground mt-2 flex items-center gap-1.5 text-sm">
					<span
						aria-hidden
						className={cn(
							"size-2 rounded-full",
							STATUS_DOT_CLASSES[game.status],
						)}
					/>
					{STATUS_OPTIONS.find((o) => o.value === game.status)?.label}
				</p>
			)}
			{note && (
				<p
					className="text-muted-foreground mt-2 line-clamp-2 max-w-xl text-sm italic"
					title={note}
				>
					{note}
				</p>
			)}
			{actions}
			{unpin}
		</UpNextSlot>
	);
}
