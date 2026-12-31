import { Button } from "@/components/ui/button";
import { formatFinishDate } from "@/lib/finish-date";
import type { UserGame } from "@backlogify/types";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck } from "lucide-react";
import { userGamesQueryOptions } from "../../queries/user-games";
import { FinishDateDialog } from "../FinishDateDialog";

/**
 * Finish date on a game's detail page, shown for played games in the spot
 * PlayNextButton takes for unfinished ones. Render inside <SignedIn> only.
 */
export function FinishDateButton({
	externalServiceId,
}: {
	externalServiceId: string;
}) {
	const userGamesQuery = useQuery(userGamesQueryOptions());

	const game = userGamesQuery.data?.find(
		(g: UserGame) => g.externalServiceId === externalServiceId,
	);

	if (game?.status !== "played") return null;

	return (
		<FinishDateDialog game={game}>
			<Button variant="outline">
				<CalendarCheck className="size-4" />
				{game.finishedAt
					? `Finished ${formatFinishDate(game.finishedAt)}`
					: "Add finish date"}
			</Button>
		</FinishDateDialog>
	);
}
