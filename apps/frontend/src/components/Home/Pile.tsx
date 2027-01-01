import { Choice } from "@/components/ChoiceGroup";
import { Button } from "@/components/ui/button";
import {
	caseHeight,
	FIRST_PICK,
	totalHours,
	type PileGame,
} from "@/lib/example-pile";
import {
	fitsTime,
	pickGame,
	TIME_OPTIONS,
	type TimeLimit,
} from "@/lib/pick-for-me";
import { formatHours, formatShortHours } from "@/lib/time-to-beat";
import { cn } from "@/lib/utils";
import { useState } from "react";

// Only one of these games could fit "Up to 10h", which is no choice
const LIMITS = TIME_OPTIONS.filter(({ value }) => value !== 10);

/** An example backlog, which picks a game the way the real one does. */
export function Pile({ games }: { games: PileGame[] }) {
	const [limit, setLimit] = useState<TimeLimit>(null);
	const [pickedId, setPickedId] = useState<string | null>(FIRST_PICK);
	const total = totalHours(games);
	const fitting = games.filter((game) => fitsTime(game, limit));
	const picked = fitting.find(({ id }) => id === pickedId);

	const handlePick = () => {
		// Never the same one twice in a row
		const next = pickGame(fitting, pickedId ? [pickedId] : []);
		setPickedId(next?.id ?? null);
	};
	const handleLimit = (value: TimeLimit) => {
		setLimit(value);
		if (picked && !fitsTime(picked, value)) setPickedId(null);
	};

	return (
		<div className="min-w-0">
			<ul aria-label="An example pile of games" className="space-y-1">
				{games.map((game) => (
					<PileCase
						key={game.id}
						game={game}
						isPicked={game === picked}
						isOut={!fitting.includes(game)}
					/>
				))}
			</ul>

			<div className="mt-5 flex flex-wrap items-center gap-2">
				<Button size="sm" onClick={handlePick} className="mr-1">
					Pick for me
				</Button>
				{total !== null &&
					LIMITS.map(({ value, label }) => (
						<Choice
							key={label}
							isActive={limit === value}
							onClick={() => handleLimit(value)}
						>
							{label}
						</Choice>
					))}
			</div>
			<p aria-live="polite" className="text-muted-foreground mt-3 text-sm">
				<Verdict picked={picked} fitting={fitting.length} />
			</p>
			<p className="text-muted-foreground mt-3 text-xs text-pretty">
				{total === null
					? "An example pile. Yours will be taller."
					: `An example pile, about ${total} hours deep. Thicker games take longer. Times from IGDB.`}
			</p>
		</div>
	);
}

function Verdict({
	picked,
	fitting,
}: {
	picked: PileGame | undefined;
	fitting: number;
}) {
	if (!picked) return `${fitting} games fit. Press Pick for me.`;
	return (
		<>
			<strong className="text-foreground font-semibold">{picked.name}.</strong>{" "}
			{picked.hoursToBeat === null
				? "That's tonight sorted."
				: `${formatHours(picked.hoursToBeat)}, with some extras.`}
		</>
	);
}

function PileCase({
	game,
	isPicked,
	isOut,
}: {
	game: PileGame;
	isPicked: boolean;
	isOut: boolean;
}) {
	return (
		<li
			style={{ height: caseHeight(game.hoursToBeat) }}
			className={cn(
				"pile-case bg-secondary font-display flex items-center justify-between gap-3 rounded-[3px] px-4 font-semibold sm:text-lg",
				isOut && "bg-card text-muted-foreground",
				isPicked && "pile-case-out bg-primary text-primary-foreground",
			)}
		>
			<span className="truncate">{game.name}</span>
			{game.hoursToBeat !== null && (
				<span
					className={cn(
						"font-sans text-sm font-medium tabular-nums",
						!isPicked && "text-muted-foreground",
					)}
				>
					{formatShortHours(game.hoursToBeat)}
				</span>
			)}
		</li>
	);
}
