import { Button } from "@/components/ui/button";
import { canSetPlatforms, platformLabel } from "@/lib/platforms";
import {
	idsToAdd,
	listGames,
	pick,
	withoutPlatform,
	type Listed,
} from "@/lib/set-platforms";
import { PLATFORMS, type Platform, type UserGame } from "@backlogify/types";
import { useAuth } from "@clerk/tanstack-react-start";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, RotateCw } from "lucide-react";
import { useCallback, useDeferredValue, useState } from "react";
import {
	isBeingAdded,
	useAddPlatform,
	useUserGames,
} from "../../queries/user-games";
import { Choice, ChoiceGroup } from "../ChoiceGroup";
import { GameSearchForm } from "../GameSearch/GameSearchForm";
import { PlatformGameRow } from "./PlatformGameRow";

/* Enough to fill a tall screen */
const SHOWN_AT_ONCE = 30;

const countGames = (count: number) =>
	`${count} ${count === 1 ? "game" : "games"}`;

/** Say which games you have on a platform, many at a time. */
export function SetPlatforms() {
	const { userId } = useAuth();
	const { data: games, isError, refetch } = useUserGames();

	// Signing out takes a moment, as on My Games
	if (!userId) return null;

	return (
		<div className="mx-auto w-full max-w-4xl px-6 py-10">
			<Link
				to="/my-games"
				className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors"
			>
				<ArrowLeft className="size-4" />
				My Games
			</Link>
			<h1 className="font-display mt-3 text-3xl font-bold tracking-tight">
				Set platforms
			</h1>
			<p className="text-muted-foreground mt-1 text-sm">
				Pick a platform, then the games you have on it. Do as many or as few as
				you like. Only you can see this.
			</p>
			{isError && (
				<Notice message="Couldn't load your games." onRetry={() => refetch()} />
			)}
			{!isError && games && <Content games={games} onRetry={() => refetch()} />}
		</div>
	);
}

function Content({
	games,
	onRetry,
}: {
	games: UserGame[];
	onRetry: () => void;
}) {
	if (games.length === 0) {
		return (
			<div className="mt-6">
				<p className="font-medium">Your library is empty</p>
				<p className="text-muted-foreground mt-1 text-sm">
					Once you add games, you can say what you have them on here.
				</p>
				<Button size="sm" asChild className="mt-4">
					<Link to="/games">Browse games</Link>
				</Button>
			</div>
		);
	}
	// Right after a deploy
	if (!canSetPlatforms(games)) {
		return (
			<Notice
				message="Platforms aren't ready yet. Try again in a minute."
				onRetry={onRetry}
			/>
		);
	}
	return <Picker games={games.filter((game) => !isBeingAdded(game))} />;
}

function Notice({
	message,
	onRetry,
}: {
	message: string;
	onRetry: () => void;
}) {
	return (
		<div className="mt-6" role="alert">
			<p className="text-sm">{message}</p>
			<Button variant="outline" size="sm" onClick={onRetry} className="mt-3">
				<RotateCw className="size-4" />
				Try again
			</Button>
		</div>
	);
}

function Picker({ games }: { games: UserGame[] }) {
	const addPlatform = useAddPlatform();
	const missing = withoutPlatform(games).length;
	const [platform, setPlatform] = useState<Platform | null>(null);
	const [listed, setListed] = useState<Listed>(missing > 0 ? "missing" : "all");
	const [q, setQ] = useState("");
	const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());

	// Stable, so picking one game doesn't redraw thousands of rows
	const handlePick = useCallback(
		(id: string, isPicked: boolean) =>
			setPicked((current) => pick(current, [id], isPicked)),
		[],
	);

	const shown = listGames(games, listed, q);
	const available = platform ? idsToAdd(shown, platform) : [];
	const areAllPicked =
		available.length > 0 && available.every((id) => picked.has(id));
	// Also those a search has since hidden, as the bar counts them
	const toAdd = platform
		? idsToAdd(
				games.filter(({ id }) => picked.has(id)),
				platform,
			)
		: [];

	const handleAdd = () => {
		if (!platform) return;
		addPlatform.mutate({ platform, owned: true, gameIds: toAdd });
		setPicked(new Set());
	};

	return (
		<>
			<div className="mt-6">
				<ChoiceGroup label="Which platform?">
					{PLATFORMS.map((value) => (
						<Choice
							key={value}
							isActive={platform === value}
							onClick={() => setPlatform(value)}
						>
							{platformLabel(value)}
						</Choice>
					))}
				</ChoiceGroup>
				<p className="text-muted-foreground mt-2 text-xs">
					PC includes Mac, Linux and Steam Deck. For an emulator, pick what it
					runs on.
				</p>
			</div>
			{platform && (
				<section aria-label="Your games" className="mt-8">
					<ChoiceGroup
						label={`Which games do you have on ${platformLabel(platform)}?`}
					>
						<Choice
							isActive={listed === "missing"}
							onClick={() => setListed("missing")}
						>
							No platform yet
							<Count value={missing} />
						</Choice>
						<Choice
							isActive={listed === "all"}
							onClick={() => setListed("all")}
						>
							All games
							<Count value={games.length} />
						</Choice>
					</ChoiceGroup>
					<div className="mt-4 flex flex-wrap items-center gap-3">
						<div className="w-full sm:w-80">
							<GameSearchForm
								compact
								defaultValue={q}
								onSearch={setQ}
								label="Search your games"
							/>
						</div>
						<Button
							variant="outline"
							size="sm"
							className="ml-auto"
							disabled={available.length === 0}
							onClick={() =>
								setPicked((current) => pick(current, available, !areAllPicked))
							}
						>
							{areAllPicked ? "Select none" : `Select all ${available.length}`}
						</Button>
					</div>
					{shown.length === 0 && (
						<p className="text-muted-foreground mt-12 text-center break-words">
							{q
								? `No games match “${q}”.`
								: "Every game has a platform. Nothing left to do here."}
						</p>
					)}
					<GameRows
						games={shown}
						platform={platform}
						picked={picked}
						onPick={handlePick}
					/>
					{toAdd.length > 0 && (
						<div className="bg-background/95 border-border sticky bottom-0 z-10 -mx-6 flex items-center justify-between gap-4 border-t px-6 py-3 backdrop-blur">
							<p className="text-muted-foreground text-sm tabular-nums">
								{toAdd.length} selected
							</p>
							<Button onClick={handleAdd} disabled={addPlatform.isPending}>
								Add {platformLabel(platform)} to {countGames(toAdd.length)}
							</Button>
						</div>
					)}
				</section>
			)}
		</>
	);
}

function Count({ value }: { value: number }) {
	return (
		<span className="text-muted-foreground text-xs tabular-nums">{value}</span>
	);
}

/** Shows the first screen at once, then the rest, as My Games does. */
function GameRows({
	games,
	platform,
	picked,
	onPick,
}: {
	games: UserGame[];
	platform: Platform;
	picked: ReadonlySet<string>;
	onPick: (id: string, isPicked: boolean) => void;
}) {
	const isFilled = useDeferredValue(true, false);

	return (
		<ul className="mt-3">
			{games.map((game, i) => (
				<li
					key={game.id}
					className="-mx-2 min-h-17.25 px-2 [contain-intrinsic-size:auto_4.3125rem] [content-visibility:auto]"
				>
					{(isFilled || i < SHOWN_AT_ONCE) && (
						<PlatformGameRow
							game={game}
							platform={platform}
							isPicked={picked.has(game.id)}
							onPick={onPick}
						/>
					)}
				</li>
			))}
		</ul>
	);
}
