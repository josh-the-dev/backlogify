import { Button } from "@/components/ui/button";
import { canReplay } from "@/lib/replays";
import { isReplaying, type UserGame } from "@backlogify/types";
import { RotateCcw, Undo2 } from "lucide-react";
import {
	isBeingAdded,
	useStartReplay,
	useStopReplay,
	useUserGames,
} from "../../queries/user-games";

/**
 * Starts playing a finished game again, or takes that back. Render inside
 * <SignedIn> only.
 */
export function ReplayButton({
	externalServiceId,
}: {
	externalServiceId: string;
}) {
	const userGamesQuery = useUserGames();
	const startReplay = useStartReplay();
	const stopReplay = useStopReplay();

	const game = userGamesQuery.data?.find(
		(g: UserGame) => g.externalServiceId === externalServiceId,
	);
	if (!game || !canReplay(game)) return null;

	const isBusy =
		startReplay.isPending || stopReplay.isPending || isBeingAdded(game);

	if (game.status === "played") {
		return (
			<Button
				variant="outline"
				onClick={() => startReplay.mutate(game)}
				disabled={isBusy}
			>
				<RotateCcw className="size-4" />
				Play again
			</Button>
		);
	}
	if (!isReplaying(game)) return null;

	return (
		<Button
			variant="outline"
			onClick={() => stopReplay.mutate(game)}
			disabled={isBusy}
			title="Back to Played, with its last finish"
		>
			<Undo2 className="size-4" />
			Stop replay
		</Button>
	);
}
