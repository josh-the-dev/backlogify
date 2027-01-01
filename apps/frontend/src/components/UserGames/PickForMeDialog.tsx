import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	fitsPlatform,
	fitsTime,
	getCandidates,
	getMatches,
	getReasons,
	MOOD_OPTIONS,
	pickGame,
	suggestChange,
	TIME_OPTIONS,
	type MoodChoice,
	type TimeLimit,
} from "@/lib/pick-for-me";
import {
	getPlatforms,
	inSentence,
	platformLabel,
	platformsIn,
} from "@/lib/platforms";
import { formatHours } from "@/lib/time-to-beat";
import type { BacklogMoods, Platform, UserGame } from "@backlogify/types";
import { Link } from "@tanstack/react-router";
import { differenceInDays, formatDistanceToNowStrict } from "date-fns";
import { Dices, Pin } from "lucide-react";
import { useRef, useState } from "react";
import {
	isBeingAdded,
	useBacklogMoods,
	useUpdateUserGamePin,
} from "../../queries/user-games";
import { Choice, ChoiceGroup } from "../ChoiceGroup";
import { GameCover } from "../GameSearch/GameCover";

interface PickerProps {
	games: UserGame[];
	upNext: UserGame | null;
	onDone: () => void;
}

const countGames = (count: number) =>
	`${count} ${count === 1 ? "game" : "games"}`;

/** Finds a backlog game to suit a mood and a free evening, and pins it. */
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
						We&apos;ll find something in your backlog that suits you.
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
	const [platform, setPlatform] = useState<Platform | null>(null);
	const [limit, setLimit] = useState<TimeLimit>(null);
	const [choice, setChoice] = useState<MoodChoice | null>(null);
	/** Every game shown so far, by ID. The last one is on screen. */
	const [shown, setShown] = useState<string[]>([]);
	const [hasPick, setHasPick] = useState(false);
	const actionsRef = useRef<HTMLDivElement>(null);

	const backlog = getCandidates(games).filter((game) => !isBeingAdded(game));
	const platforms = platformsIn(backlog);
	const unplaced = backlog.filter((g) => getPlatforms(g).length === 0).length;
	const candidates = backlog.filter(
		(game) => fitsPlatform(game, platform) && fitsTime(game, limit),
	);
	const untimed = backlog.filter((game) => game.hoursToBeat === null).length;
	const matchesFor = (mood: MoodChoice) =>
		getMatches(candidates, mood, moods?.games);
	const matches = choice ? matchesFor(choice) : [];
	// From the whole library, as pinning it makes it no longer a candidate
	const pick = hasPick && games.find(({ id }) => id === shown.at(-1));

	const choose = (mood: MoodChoice) => {
		const game = pickGame(matchesFor(mood), shown);
		setChoice(mood);
		setHasPick(game !== null);
		if (!game) return;
		setShown([...shown, game.id]);
		// On phones the game is below the choices, out of sight
		requestAnimationFrame(() =>
			actionsRef.current?.scrollIntoView({ block: "nearest" }),
		);
	};

	// The game on screen stays if it still fits. If not, it goes, and the next
	// one waits to be asked for.
	const chooseLimit = (newLimit: TimeLimit) => {
		setLimit(newLimit);
		if (pick && !fitsTime(pick, newLimit)) setHasPick(false);
	};
	const choosePlatform = (newPlatform: Platform | null) => {
		setPlatform(newPlatform);
		if (pick && !fitsPlatform(pick, newPlatform)) setHasPick(false);
	};

	const playNext = (game: UserGame) => {
		updatePin.mutate({ gameId: game.id, pinned: true });
		onDone();
	};

	return (
		<>
			{/* Only what the backlog is on, so nothing until someone says */}
			{platforms.length > 0 && (
				<ChoiceGroup label="What are you playing on?">
					<Choice
						isActive={platform === null}
						onClick={() => choosePlatform(null)}
					>
						Anything
					</Choice>
					{platforms.map((value) => (
						<Choice
							key={value}
							isActive={platform === value}
							onClick={() => choosePlatform(value)}
						>
							{platformLabel(value)}
						</Choice>
					))}
				</ChoiceGroup>
			)}
			{/* Without any times there is nothing to choose from */}
			{untimed < backlog.length && (
				<ChoiceGroup label="How long have you got?">
					{TIME_OPTIONS.map(({ value, label }) => (
						<Choice
							key={label}
							isActive={limit === value}
							onClick={() => chooseLimit(value)}
						>
							{label}
						</Choice>
					))}
				</ChoiceGroup>
			)}
			<ChoiceGroup label="What are you in the mood for?">
				{MOOD_OPTIONS.map(({ value, label }) => (
					<MoodButton
						key={value}
						label={label}
						count={moods && matchesFor(value).length}
						isActive={choice === value}
						onClick={() => choose(value)}
					/>
				))}
				<Choice isActive={choice === "any"} onClick={() => choose("any")}>
					<Dices className="size-4" />
					Surprise me
				</Choice>
			</ChoiceGroup>
			{platform && unplaced > 0 && (
				<p className="text-muted-foreground text-xs">
					{unplaced === 1
						? "1 game has no platform set, so it's left out."
						: `${unplaced} games have no platform set, so they're left out.`}
				</p>
			)}
			{limit !== null && untimed > 0 && (
				<p className="text-muted-foreground text-xs">
					{untimed === 1
						? "1 game has no known time, so it's left out."
						: `${untimed} games have no known time, so they're left out.`}
				</p>
			)}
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
				{choice && !pick && (
					<NothingFits
						found={matches.length}
						suggestion={suggestChange(platform, limit)}
					/>
				)}
			</div>
			{choice && pick && (
				<div ref={actionsRef} className="flex flex-wrap gap-2">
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
		<Choice
			isActive={isActive}
			disabled={count === undefined}
			onClick={onClick}
			className={count === 0 ? "text-muted-foreground" : undefined}
		>
			{label}
			<span className="text-muted-foreground text-xs tabular-nums">
				{count}
			</span>
		</Choice>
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
					{getPlatforms(game).length > 0 && (
						<p>You have it on {inSentence(getPlatforms(game))}.</p>
					)}
					{game.hoursToBeat !== null && (
						<p>{formatHours(game.hoursToBeat)}, with some extras.</p>
					)}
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

function NothingFits({
	found,
	suggestion,
}: {
	found: number;
	suggestion: string;
}) {
	return (
		<div className="border-border rounded-xl border border-dashed p-4 text-sm">
			{found > 0 ? (
				<p className="font-medium">
					{countGames(found)} {found === 1 ? "fits" : "fit"}.
				</p>
			) : (
				<>
					<p className="font-medium">Nothing in your backlog fits that.</p>
					<p className="text-muted-foreground mt-1">{suggestion}</p>
				</>
			)}
		</div>
	);
}
