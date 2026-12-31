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
import { finishDay, localToday } from "@/lib/finish-date";
import type { UserGame } from "@backlogify/types";
import { useState, type FormEvent, type ReactNode } from "react";
import { useUpdateUserGameFinishDate } from "../queries/user-games";

/** Edits when a played game was finished. The child is the button opening it. */
export function FinishDateDialog({
	game,
	children,
}: {
	game: UserGame;
	children: ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const updateFinishDate = useUpdateUserGameFinishDate();
	const inputId = `finish-date-${game.id}`;

	const save = (finishedAt: string | null) =>
		updateFinishDate.mutate(
			{ gameId: game.id, finishedAt },
			{ onSuccess: () => setOpen(false) },
		);

	// The browser has already checked the date is filled in and in range
	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		save(String(new FormData(event.currentTarget).get("finishedAt")));
	};

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>{children}</DialogTrigger>
			<DialogContent className="sm:max-w-sm">
				<form onSubmit={handleSubmit} className="grid gap-4">
					<DialogHeader>
						<DialogTitle>Finish date</DialogTitle>
						<DialogDescription>
							When did you finish {game.name}?
						</DialogDescription>
					</DialogHeader>
					<label htmlFor={inputId} className="sr-only">
						Finish date
					</label>
					<Input
						id={inputId}
						type="date"
						name="finishedAt"
						required
						min="1970-01-01"
						max={localToday()}
						defaultValue={game.finishedAt ? finishDay(game.finishedAt) : ""}
						className="scheme-dark"
					/>
					<DialogFooter>
						{game.finishedAt && (
							<Button
								type="button"
								variant="ghost"
								onClick={() => save(null)}
								disabled={updateFinishDate.isPending}
								className="text-muted-foreground sm:mr-auto"
							>
								Clear date
							</Button>
						)}
						<Button
							type="button"
							variant="outline"
							onClick={() => setOpen(false)}
						>
							Cancel
						</Button>
						<Button type="submit" disabled={updateFinishDate.isPending}>
							{updateFinishDate.isPending ? "Saving..." : "Save"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
