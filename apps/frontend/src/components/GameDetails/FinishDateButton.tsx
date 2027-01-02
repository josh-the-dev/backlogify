import { Button } from "@/components/ui/button";
import { formatFinishDate } from "@/lib/finish-date";
import { getFinishes } from "@/lib/replays";
import type { UserGame } from "@backlogify/types";
import { CalendarCheck } from "lucide-react";
import { useUserGames } from "../../queries/user-games";
import { FinishDateDialog } from "../FinishDateDialog";

function describe(game: UserGame): string {
	const finishes = getFinishes(game);
	const latest = finishes.at(-1);
	const on = latest ? formatFinishDate(latest) : null;
	if (game.status !== "played") {
		return on ? `Last finished ${on}` : "Finished before";
	}
	if (finishes.length > 1) {
		const times = `Finished ${finishes.length} times`;
		return on ? `${times}, last on ${on}` : times;
	}
	return on ? `Finished ${on}` : "Add finish date";
}

/**
 * Finish dates on a game's detail page, for games finished at least once.
 * Render inside <SignedIn> only.
 */
export function FinishDateButton({
	externalServiceId,
}: {
	externalServiceId: string;
}) {
	const userGamesQuery = useUserGames();

	const game = userGamesQuery.data?.find(
		(g: UserGame) => g.externalServiceId === externalServiceId,
	);

	if (!game || getFinishes(game).length === 0) return null;

	return (
		<FinishDateDialog game={game}>
			<Button variant="outline">
				<CalendarCheck className="size-4" />
				{describe(game)}
			</Button>
		</FinishDateDialog>
	);
}
