import { Button } from "@/components/ui/button";
import type { UserGame } from "@backlogify/types";
import { differenceInDays, formatDistanceToNowStrict } from "date-fns";
import { Dices, Pin, PinOff } from "lucide-react";
import { StatusSelect, useGameControls } from "./GameControls";
import { UpNextCard, UpNextSlot } from "./UpNextCard";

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
		<UpNextSlot game={game} className="border-border border-dashed">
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
		</UpNextSlot>
	);
}
