import type { AddUserGame, GameStatus, SteamLibrary } from "@backlogify/types";
import {
	type Dispatch,
	type SetStateAction,
	useCallback,
	useState,
} from "react";
import { Button } from "@/components/ui/button";
import {
	chosenStatus,
	type ImportChoices,
	pick,
	searchSteamGames,
	setStatus,
	toImport,
} from "@/lib/steam-import";
import { MAX_LIBRARY } from "../../queries/user-games";
import { GameSearchForm } from "../GameSearch/GameSearchForm";
import { SteamGameRow } from "./SteamGameRow";
import { PendingGames, UnmatchedGames } from "./SteamLeftOut";

const games = (count: number) => `${count} ${count === 1 ? "game" : "games"}`;

interface SteamGameListProps {
	library: SteamLibrary;
	/** RAWG IDs of games already in the library */
	owned: ReadonlySet<string>;
	choices: ImportChoices;
	onChoose: Dispatch<SetStateAction<ImportChoices>>;
	onImport: (games: AddUserGame[]) => void;
	isImporting: boolean;
	onCheckAgain: () => void;
	isChecking: boolean;
}

export function SteamGameList({
	library,
	owned,
	choices,
	onChoose,
	onImport,
	isImporting,
	onCheckAgain,
	isChecking,
}: SteamGameListProps) {
	const [q, setQ] = useState("");

	// Stable, so picking one game doesn't redraw hundreds of rows
	const handlePick = useCallback(
		(id: number, isPicked: boolean) =>
			onChoose((current) => pick(current, [id], isPicked)),
		[onChoose],
	);
	const handleStatus = useCallback(
		(id: number, status: GameStatus) =>
			onChoose((current) => setStatus(current, id, status)),
		[onChoose],
	);

	const shown = searchSteamGames(library.games, q);
	const available = shown
		.map(({ game }) => game.id)
		.filter((id) => !owned.has(String(id)));
	const areAllPicked =
		available.length > 0 && available.every((id) => choices.picked.has(id));
	const toAdd = toImport(library.games, choices, owned);
	const tooMany = owned.size + toAdd.length - MAX_LIBRARY;

	return (
		<section aria-label="Your Steam games" className="mt-8">
			<div className="flex flex-wrap items-center gap-3">
				<div className="w-full sm:w-80">
					<GameSearchForm
						compact
						defaultValue={q}
						onSearch={setQ}
						label="Search your Steam games"
					/>
				</div>
				<p className="text-muted-foreground text-sm tabular-nums">
					{games(shown.length)}
				</p>
				<Button
					variant="outline"
					size="sm"
					className="ml-auto"
					disabled={available.length === 0}
					onClick={() =>
						onChoose((current) => pick(current, available, !areAllPicked))
					}
				>
					{areAllPicked ? "Select none" : `Select all ${available.length}`}
				</Button>
			</div>

			<PendingGames
				names={library.pending}
				onCheckAgain={onCheckAgain}
				isChecking={isChecking}
			/>

			{shown.length === 0 && q && (
				<p className="text-muted-foreground mt-12 text-center">
					No games match &ldquo;{q}&rdquo;.
				</p>
			)}
			<ul className="mt-3">
				{shown.map((game) => (
					<li
						key={game.game.id}
						// Skips drawing rows that are off screen, as My Games does
						className="-mx-2 min-h-17.25 px-2 [contain-intrinsic-size:auto_4.3125rem] [content-visibility:auto]"
					>
						<SteamGameRow
							game={game}
							isOwned={owned.has(String(game.game.id))}
							isPicked={choices.picked.has(game.game.id)}
							status={chosenStatus(choices, game)}
							onPick={handlePick}
							onStatusChange={handleStatus}
						/>
					</li>
				))}
			</ul>

			{toAdd.length > 0 && (
				<div className="bg-background/95 border-border sticky bottom-0 z-10 -mx-6 flex items-center justify-between gap-4 border-t px-6 py-3 backdrop-blur">
					<p className="text-muted-foreground text-sm tabular-nums">
						{tooMany > 0
							? `My Games holds ${MAX_LIBRARY.toLocaleString("en")} games. Pick ${tooMany} fewer.`
							: `${toAdd.length} selected`}
					</p>
					<Button
						onClick={() => onImport(toAdd)}
						disabled={isImporting || tooMany > 0}
					>
						{isImporting ? "Adding..." : `Add ${games(toAdd.length)}`}
					</Button>
				</div>
			)}

			<UnmatchedGames names={library.unmatched} />
		</section>
	);
}
