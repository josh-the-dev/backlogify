import {
	formatHours,
	formatShortHours,
	getHoursLeft,
} from "@/lib/time-to-beat";
import type { UserGame } from "@backlogify/types";

/** A game's time to beat in short, if it has one and isn't finished. */
export function HoursLeft({
	game,
	className,
}: {
	game: UserGame;
	className: string;
}) {
	const hours = getHoursLeft(game);
	if (hours === null) return null;
	const label = `${formatHours(hours)} to beat`;

	return (
		<span className={className} title={label}>
			<span aria-hidden>{formatShortHours(hours)}</span>
			<span className="sr-only">{label}</span>
		</span>
	);
}
