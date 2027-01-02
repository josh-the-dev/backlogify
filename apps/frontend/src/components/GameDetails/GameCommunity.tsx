import type {
	GameCommunity as GameCommunityType,
	GameStatus,
} from "@backlogify/types";
import { STATUS_DOT_CLASSES } from "@/constants/game-status";
import { cn } from "@/lib/utils";

const STATUSES: { value: GameStatus; label: string }[] = [
	{ value: "backlog", label: "queued" },
	{ value: "playing", label: "playing" },
	{ value: "paused", label: "paused" },
	{ value: "played", label: "finished" },
	{ value: "abandoned", label: "abandoned" },
];

/**
 * How many people have the game. A status at 0 has too few to mention, and one
 * the backend doesn't know yet is missing.
 */
export function GameCommunity({ community }: { community: GameCommunityType }) {
	const shown = STATUSES.filter(({ value }) => community.statuses[value] > 0);

	return (
		<div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
			<p>
				<span className="font-medium">On Backlogify</span>{" "}
				<span className="text-muted-foreground">
					{`${community.people}+ people have this game`}
				</span>
			</p>
			{shown.length > 0 && (
				<ul className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-2">
					{shown.map(({ value, label }) => (
						<li key={value} className="flex items-center gap-2">
							<span
								aria-hidden
								className={cn("size-2 rounded-full", STATUS_DOT_CLASSES[value])}
							/>
							{`${community.statuses[value]}+ ${label}`}
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
