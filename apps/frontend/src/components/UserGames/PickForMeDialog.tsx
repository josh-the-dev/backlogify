import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	getCandidates,
	getMatches,
	getReasons,
	MOOD_OPTIONS,
	pickGame,
	type MoodChoice,
} from "@/lib/pick-for-me";
import { cn } from "@/lib/utils";
import type { BacklogMoods, UserGame } from "@backlogify/types";
import { Link } from "@tanstack/react-router";
import { differenceInDays, formatDistanceToNowStrict } from "date-fns";
import { Dices, Pin } from "lucide-react";
import { useState } from "react";
import {
	isBeingAdded,
	useBacklogMoods,
	useUpdateUserGamePin,
} from "../../queries/user-games";
import { GameCover } from "../GameSearch/GameCover";

interface PickerProps {
	games: UserGame[];
	upNext: UserGame | null;
	onDone: () => void;
}

const countGames = (count: number) =>
	`${count} ${count === 1 ? "game" : "games"}`;

/** Finds a game in the backlog to suit a mood, and pins it as Up next. */
export function PickForMeDialog({
	open,
	onOpenChange,
	...props
}: Omit<PickerProps, "onDone"> & {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
				<DialogHeader>
					<DialogTitle>Pick for me</DialogTitle>
					<DialogDescription>
						What are you in the mood for? We&apos;ll find it in your backlog.
					</DialogDescription>
				</DialogHeader>
				{/* Only there while open, so it starts afresh each time */}
				<Picker {...props} onDone={() => onOpenChange(false)} />
			</DialogContent>
		</Dialog>
	);
}

function Picker({ games, upNext, onDone }: PickerProps) {
	const { data: moods, isError } = useBacklogMoods();
	const updatePin = useUpdateUserGamePin();
	const [choice, setChoice] = useState<MoodChoice | null>(null);
	/** Every game shown so far, by ID. The last one is on screen. */
	const [shown, setShown] = useState<string[]>([]);
	const [hasPick, setHasPick] = useState(false);

	const candidates = getCandidates(games).filter((game) => !isBeingAdded(game));
	const matchesFor = (mood: MoodChoice) =>
		getMatches(candidates, mood, moods?.games);
	const matches = choice ? matchesFor(choice) : [];
	// From the whole library, as pinning it makes it no longer a candidate
	const pick = hasPick && games.find(({ id }) => id === shown.at(-1));

	const choose = (mood: MoodChoice) => {
		const game = pickGame(matchesFor(mood), shown);
		setChoice(mood);
		setHasPick(game !== null);
		if (game) setShown([...shown, game.id]);
	};

	const playNext = (game: UserGame) => {
		updatePin.mutate({ gameId: game.id, pinned: true });
		onDone();
	};

	return (
		<>
			<div role="group" aria-label="Mood" className="flex flex-wrap gap-2">
				{MOOD_OPTIONS.map(({ value, label }) => (
					<MoodButton
						key={value}
						label={label}
						count={moods && matchesFor(value).length}
						isActive={choice === value}
						onClick={() => choose(value)}
					/>
				))}
				<Button
					variant="outline"
					size="sm"
					aria-pressed={choice === "any"}
					onClick={() => choose("any")}
					className={cn(
						"rounded-full",
						choice === "any" &&
							"border-primary dark:border-primary text-primary hover:text-primary",
					)}
				>
					<Dices className="size-4" />
					Surprise me
				</Button>
			</div>
			<SortingNote moods={moods} isError={isError} />
			<div aria-live="polite">
				{choice && pick && (
					<Pick
						key={pick.id}
						game={pick}
						reasons={getReasons(pick, choice, moods?.games)}
						replaces={upNext === pick ? null : upNext}
					/>
				)}
				{choice && !pick && <NothingFits found={matches.length} />}
			</div>
			{choice && pick && (
				<div className="flex flex-wrap gap-2">
					<Button onClick={() => playNext(pick)}>
						<Pin className="size-4" />
						Play it next
					</Button>
					{matches.length > 1 && (
						<Button variant="outline" onClick={() => choose(choice)}>
							Another one
						</Button>
					)}
				</div>
			)}
			{choice && !pick && matches.length > 0 && (
				<Button className="justify-self-start" onClick={() => choose(choice)}>
					Show me
				</Button>
			)}
		</>
	);
}

function MoodButton({
	label,
	count,
	isActive,
	onClick,
}: {
	label: string;
	/** Left out until it is known */
	count?: number;
	isActive: boolean;
	onClick: () => void;
}) {
	return (
		<Button
			variant="outline"
			size="sm"
			aria-pressed={isActive}
			disabled={count === undefined}
			onClick={onClick}
			className={cn(
				"rounded-full",
				count === 0 && "text-muted-foreground",
				isActive &&
					"border-primary dark:border-primary text-primary hover:text-primary",
			)}
		>
			{label}
			<span className="text-muted-foreground text-xs tabular-nums">
				{count}
			</span>
		</Button>
	);
}

/** Says so when the counts aren't the whole story. */
function SortingNote({
	moods,
	isError,
}: {
	moods?: BacklogMoods;
	isError: boolean;
}) {
	const note = getSortingNote(moods, isError);
	if (!note) return null;
	return <p className="text-muted-foreground text-xs">{note}</p>;
}

function getSortingNote(moods: BacklogMoods | undefined, isError: boolean) {
	if (!moods) {
		return isError
			? "We couldn't sort your games by mood just now. Surprise me still works."
			: "Sorting your games by mood…";
	}
	if (moods.pending === 0) return null;
	return moods.sorting
		? `Still sorting ${countGames(moods.pending)}, so more may turn up.`
		: `${countGames(moods.pending)} couldn't be sorted just now. Surprise me includes them.`;
}

function Pick({
	game,
	reasons,
	replaces,
}: {
	game: UserGame;
	reasons: string[];
	replaces: UserGame | null;
}) {
	const isNew = differenceInDays(new Date(), game.addedAt) < 1;

	return (
		<div className="border-border/60 bg-card flex gap-4 rounded-xl border p-4">
			<Link
				to="/games/$id"
				params={{ id: game.externalServiceId }}
				// The name beside it is the same link
				tabIndex={-1}
				aria-hidden
				className="shrink-0 self-center"
			>
				<GameCover
					name=""
					coverUrl={game.coverUrl}
					boxArtUrl={game.boxArtUrl}
					size="tile"
					className="aspect-[3/4] w-24 rounded-lg border border-white/10 shadow-lg"
				/>
			</Link>
			<div className="min-w-0 flex-1 self-center">
				<h3 className="font-display text-xl font-bold tracking-tight break-words">
					<Link
						to="/games/$id"
						params={{ id: game.externalServiceId }}
						className="hover:text-primary transition-colors"
					>
						{game.name}
					</Link>
				</h3>
				<div className="text-muted-foreground mt-1.5 space-y-1 text-sm">
					{reasons.length > 0 && <p>Tagged on RAWG: {reasons.join(", ")}.</p>}
					<p>
						{isNew
							? "Added to your backlog today."
							: `In your backlog for ${formatDistanceToNowStrict(game.addedAt)}.`}
					</p>
					{replaces && (
						<p>
							Takes the Up next spot from {replaces.name}, which stays in your
							library.
						</p>
					)}
				</div>
			</div>
		</div>
	);
}

function NothingFits({ found }: { found: number }) {
	return (
		<div className="border-border rounded-xl border border-dashed p-4 text-sm">
			{found > 0 ? (
				<p className="font-medium">Found {countGames(found)} for that mood.</p>
			) : (
				<>
					<p className="font-medium">Nothing in your backlog fits that.</p>
					<p className="text-muted-foreground mt-1">
						Try another mood, or let us surprise you.
					</p>
				</>
			)}
		</div>
	);
}
