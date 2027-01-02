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
import { Input } from "@/components/ui/input";
import { localToday } from "@/lib/finish-date";
import {
	canReplay,
	getFinishes,
	MAX_FINISHES,
	toFinishUpdate,
	type Finish,
} from "@/lib/replays";
import type { UserGame } from "@backlogify/types";
import { Plus, X } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { useUpdateUserGameFinishDate } from "../queries/user-games";

/**
 * Edits when a game was finished, each time if there were several. The child is
 * the button opening it.
 */
export function FinishDateDialog({
	game,
	children,
}: {
	game: UserGame;
	children: ReactNode;
}) {
	const [open, setOpen] = useState(false);

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>{children}</DialogTrigger>
			<DialogContent className="sm:max-w-sm">
				{/* Only there while open, so it always starts from what is saved */}
				<FinishesForm game={game} onClose={() => setOpen(false)} />
			</DialogContent>
		</Dialog>
	);
}

function FinishesForm({
	game,
	onClose,
}: {
	game: UserGame;
	onClose: () => void;
}) {
	const updateFinishDate = useUpdateUserGameFinishDate();
	const [rows, setRows] = useState(() =>
		getFinishes(game).map((day, id) => ({ id, day: day ?? "" })),
	);
	// A played game always has one, even if nobody knows when it was
	const isOnly = game.status === "played" && rows.length === 1;

	const save = (finishes: Finish[]) =>
		updateFinishDate.mutate(
			{ gameId: game.id, ...toFinishUpdate(game, finishes) },
			{ onSuccess: onClose },
		);

	// The browser has already checked the dates are complete and in range
	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		save(rows.map(({ day }) => day || null));
	};

	const addRow = () =>
		setRows([
			...rows,
			{ id: Math.max(-1, ...rows.map(({ id }) => id)) + 1, day: "" },
		]);

	return (
		<form onSubmit={handleSubmit} className="grid min-w-0 gap-4">
			<DialogHeader>
				<DialogTitle>{isOnly ? "Finish date" : "Finish dates"}</DialogTitle>
				<DialogDescription>
					When did you finish {game.name}?
					{!isOnly && " Leave a date empty if you don't remember."}
				</DialogDescription>
			</DialogHeader>
			<ul className="-m-1 grid max-h-[40vh] gap-2 overflow-y-auto p-1">
				{rows.map(({ id, day }, i) => {
					const label = isOnly ? "Finish date" : `Finish date ${i + 1}`;
					return (
						<li key={id} className="flex items-center gap-2">
							<Input
								type="date"
								aria-label={label}
								required={isOnly}
								min="1970-01-01"
								max={localToday()}
								value={day}
								onChange={({ target }) =>
									setRows(
										rows.map((row) =>
											row.id === id ? { id, day: target.value } : row,
										),
									)
								}
								className="scheme-dark"
							/>
							{!isOnly && (
								<Button
									type="button"
									variant="ghost"
									size="icon"
									onClick={() => setRows(rows.filter((row) => row.id !== id))}
									aria-label={`Remove finish ${i + 1}`}
									title="Remove this finish"
									className="text-muted-foreground shrink-0"
								>
									<X className="size-4" />
								</Button>
							)}
						</li>
					);
				})}
			</ul>
			{canReplay(game) && rows.length < MAX_FINISHES - 1 && (
				<Button
					type="button"
					variant="ghost"
					size="sm"
					onClick={addRow}
					className="text-muted-foreground justify-self-start"
				>
					<Plus className="size-4" />
					Add another finish
				</Button>
			)}
			<DialogFooter>
				{isOnly && game.finishedAt && (
					<Button
						type="button"
						variant="ghost"
						onClick={() => save([null])}
						disabled={updateFinishDate.isPending}
						className="text-muted-foreground sm:mr-auto"
					>
						Clear date
					</Button>
				)}
				<Button type="button" variant="outline" onClick={onClose}>
					Cancel
				</Button>
				<Button type="submit" disabled={updateFinishDate.isPending}>
					{updateFinishDate.isPending ? "Saving…" : "Save"}
				</Button>
			</DialogFooter>
		</form>
	);
}
