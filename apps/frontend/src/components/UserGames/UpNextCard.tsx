import { Button } from "@/components/ui/button";
import { STATUS_DOT_CLASSES, STATUS_OPTIONS } from "@/constants/game-status";
import { getLeavingGame } from "@/lib/cover-morph";
import { cn } from "@/lib/utils";
import type { PublicGame, UserGame } from "@backlogify/types";
import { Link } from "@tanstack/react-router";
import { differenceInDays, formatDistanceToNowStrict } from "date-fns";
import { Dices, Pin, PinOff } from "lucide-react";
import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { GameCover } from "../GameSearch/GameCover";
import { StatusSelect, useGameControls } from "./GameControls";

function Slot({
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
		<motion.section
			initial={leavingGame ? false : { opacity: 0, y: 12 }}
			animate={{ opacity: 1, y: 0 }}
			transition={{ type: "spring", stiffness: 300, damping: 26 }}
			aria-label="Up next"
			className={cn("relative overflow-hidden rounded-xl border", className)}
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
					<p className="text-primary text-xs font-semibold tracking-widest uppercase">
						Up next
					</p>
					{children}
				</div>
			</div>
		</motion.section>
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
		<Slot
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
		</Slot>
	);
}

function PickForMeButton({ onClick }: { onClick: () => void }) {
	return (
		<Button variant="outline" size="sm" onClick={onClick}>
			<Dices className="size-4" />
			Pick for me
		</Button>
	);
}

interface PickProps {
	game: UserGame;
	/** Left out if there is no other game to pick */
	onPickForMe?: () => void;
}

/** The pinned game on My Games, with what its owner can do to it. */
export function MyUpNextCard({ game, onPickForMe }: PickProps) {
	const controls = useGameControls(game);

	return (
		<UpNextCard
			game={game}
			note={game.note}
			status={<StatusSelect controls={controls} className="mt-1 text-sm" />}
			actions={
				onPickForMe && (
					<div className="mt-3">
						<PickForMeButton onClick={onPickForMe} />
					</div>
				)
			}
			unpin={
				<button
					type="button"
					onClick={() =>
						controls.updatePin.mutate({ gameId: game.id, pinned: false })
					}
					disabled={controls.isBusy}
					aria-label={`Unpin ${game.name} from Up next`}
					title="Unpin from Up next"
					className="text-muted-foreground hover:bg-accent hover:text-foreground absolute top-3 right-3 flex size-8 items-center justify-center rounded-md transition-colors disabled:pointer-events-none"
				>
					<PinOff className="size-4" />
				</button>
			}
		/>
	);
}

/** Fills the empty Up next slot with the backlog game that has waited longest. */
export function UpNextSuggestion({ game, onPickForMe }: PickProps) {
	const { updatePin, isBusy } = useGameControls(game);
	const isNew = differenceInDays(new Date(), game.addedAt) < 1;

	return (
		<Slot game={game} className="border-border border-dashed">
			<h2 className="font-display mt-1.5 text-2xl font-bold tracking-tight">
				Nothing picked yet
			</h2>
			<p className="text-muted-foreground mt-1.5 text-sm break-words">
				{isNew
					? `How about ${game.name}?`
					: `${game.name} has waited longest: ${formatDistanceToNowStrict(game.addedAt)}.`}
			</p>
			<div className="mt-3 flex flex-wrap gap-2">
				<Button
					size="sm"
					onClick={() => updatePin.mutate({ gameId: game.id, pinned: true })}
					disabled={isBusy}
				>
					<Pin className="size-4" />
					Play it next
				</Button>
				{onPickForMe && <PickForMeButton onClick={onPickForMe} />}
			</div>
		</Slot>
	);
}
