import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { STATUS_DOT_CLASSES, STATUS_OPTIONS } from "@/constants/game-status";
import { formatFinishDate } from "@/lib/finish-date";
import { cn } from "@/lib/utils";
import { canPin, type GameStatus, type UserGame } from "@backlogify/types";
import { Pin, Trash2 } from "lucide-react";
import { useState } from "react";
import {
	isBeingAdded,
	useRemoveUserGame,
	useUpdateUserGamePin,
	useUpdateUserGameStatus,
} from "../../queries/user-games";
import { FinishDateDialog } from "../FinishDateDialog";

/** What an owner can do to a game, wherever My Games shows it. */
export function useGameControls(game: UserGame) {
	const updateStatus = useUpdateUserGameStatus();
	const updatePin = useUpdateUserGamePin();
	const removeGame = useRemoveUserGame();

	return {
		game,
		updateStatus,
		updatePin,
		removeGame,
		// One change at a time per game
		isBusy:
			isBeingAdded(game) ||
			updateStatus.isPending ||
			updatePin.isPending ||
			removeGame.isPending,
	};
}

type Controls = ReturnType<typeof useGameControls>;

interface ControlProps {
	controls: Controls;
	className?: string;
}

export function StatusSelect({ controls, className }: ControlProps) {
	const { game, updateStatus, isBusy } = controls;

	return (
		<Select
			value={game.status}
			onValueChange={(status: string) =>
				updateStatus.mutate({ game, status: status as GameStatus })
			}
			disabled={isBusy}
		>
			<SelectTrigger
				size="sm"
				aria-label={`Status of ${game.name}`}
				className={cn(
					"text-muted-foreground hover:text-foreground dark:hover:bg-accent/50 -ml-2 h-7 gap-1.5 border-0 bg-transparent px-2 text-xs shadow-none dark:bg-transparent",
					className,
				)}
			>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{STATUS_OPTIONS.map((option) => (
					<SelectItem key={option.value} value={option.value}>
						<span
							aria-hidden
							className={cn(
								"size-2 shrink-0 rounded-full",
								STATUS_DOT_CLASSES[option.value],
							)}
						/>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

export function PinButton({ controls, className }: ControlProps) {
	const { game, updatePin, isBusy } = controls;
	if (!canPin(game.status)) return null;
	const isPinned = Boolean(game.pinnedAt);

	return (
		<button
			type="button"
			onClick={() => updatePin.mutate({ gameId: game.id, pinned: !isPinned })}
			disabled={isBusy}
			aria-label={
				isPinned
					? `Unpin ${game.name} from Up next`
					: `Pin ${game.name} as Up next`
			}
			title={isPinned ? "Unpin from Up next" : "Play this next"}
			className={cn(
				"flex items-center justify-center rounded-md transition-all disabled:pointer-events-none",
				className,
				isPinned && "bg-primary text-primary-foreground can-hover:opacity-100",
			)}
		>
			<Pin className="size-3.5" />
		</button>
	);
}

export function RemoveButton({ controls, className }: ControlProps) {
	const { game, removeGame, isBusy } = controls;
	const [open, setOpen] = useState(false);

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<button
					type="button"
					disabled={isBusy}
					aria-label={`Remove ${game.name} from library`}
					title="Remove from library"
					className={cn(
						"hover:bg-destructive flex items-center justify-center rounded-md transition-all hover:text-white disabled:pointer-events-none",
						className,
					)}
				>
					<Trash2 className="size-3.5" />
				</button>
			</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Remove from library</DialogTitle>
					<DialogDescription>
						Remove &quot;{game.name}&quot; from your library? This can&apos;t be
						undone.
					</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button variant="outline" onClick={() => setOpen(false)}>
						Cancel
					</Button>
					<Button
						variant="destructive"
						onClick={() =>
							removeGame.mutate(game.id, { onSuccess: () => setOpen(false) })
						}
						disabled={removeGame.isPending}
					>
						{removeGame.isPending ? "Removing…" : "Remove"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

export function FinishDate({ controls, className }: ControlProps) {
	const { game, isBusy } = controls;
	if (game.status !== "played") return null;

	return (
		<FinishDateDialog game={game}>
			<button
				type="button"
				disabled={isBusy}
				title="Edit finish date"
				className={cn(
					"text-muted-foreground hover:text-foreground block text-left text-xs transition-colors",
					className,
				)}
			>
				{game.finishedAt
					? `Finished ${formatFinishDate(game.finishedAt)}`
					: "Add finish date"}
			</button>
		</FinishDateDialog>
	);
}
