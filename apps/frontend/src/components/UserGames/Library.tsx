import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { GAME_GRID_CLASSES } from "@/constants/game-grid";
import { useCurrentMonth } from "@/lib/current-year";
import { computeLibraryStats } from "@/lib/library-stats";
import {
	platformFilters,
	searchLibrary,
	whatNow,
	type LibraryView,
} from "@/lib/library-view";
import { getCandidates } from "@/lib/pick-for-me";
import { canSetPlatforms } from "@/lib/platforms";
import { describeBacklogHours } from "@/lib/time-to-beat";
import { yearToReview } from "@/lib/year-in-review";
import type { UserGame } from "@backlogify/types";
import { useAuth } from "@clerk/tanstack-react-start";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
	AlertCircle,
	Download,
	Gamepad2,
	Plus,
	RotateCw,
	Search,
	Share2,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { steamStatusQueryOptions } from "../../queries/steam";
import { useUserGames } from "../../queries/user-games";
import { CurrentlyPlaying } from "./CurrentlyPlaying";
import { LibraryToolbar } from "./LibraryToolbar";
import { PickForMeDialog } from "./PickForMeDialog";
import { ShareBacklogDialog } from "./ShareBacklogDialog";
import { YearBanner } from "../YearInReview/YearBanner";
import { StatusFilter } from "./StatusFilter";
import { MyUpNextCard, UpNextSuggestion } from "./UpNextCard";
import { UserGameList } from "./UserGameList";

interface LibraryProps {
	view: LibraryView;
	onViewChange: (change: Partial<LibraryView>) => void;
}

/** My Games: what to play now, then everything else. */
export function Library({ view, onViewChange }: LibraryProps) {
	const { userId } = useAuth();
	const { data: games, isError, error, refetch } = useUserGames();

	// Clerk signs people out a moment before it takes them to the home page.
	// An empty library in between would look like their games were gone.
	if (!userId) return null;

	if (isError) {
		return (
			<Page>
				<div className="mt-6">
					<Alert variant="destructive">
						<AlertCircle className="h-4 w-4" />
						<AlertDescription>{error.message}</AlertDescription>
					</Alert>
					<Button
						variant="outline"
						size="sm"
						onClick={() => refetch()}
						className="mt-3"
					>
						<RotateCw className="size-4" />
						Try again
					</Button>
				</div>
			</Page>
		);
	}

	if (!games) {
		return (
			<Page subtitle={"\u00a0"}>
				<LibrarySkeleton />
			</Page>
		);
	}

	if (games.length === 0) {
		return (
			<Page>
				<EmptyLibrary />
			</Page>
		);
	}

	return (
		<Page subtitle={<StatsLine games={games} />} actions={<Actions />}>
			<YearBanner games={games} />
			<Games games={games} view={view} onViewChange={onViewChange} />
		</Page>
	);
}

function Page({
	subtitle,
	actions,
	children,
}: {
	subtitle?: ReactNode;
	actions?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="mx-auto w-full max-w-6xl px-6 py-10">
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div>
					<h1 className="font-display text-3xl font-bold tracking-tight">
						My Games
					</h1>
					{subtitle && (
						<div className="text-muted-foreground mt-1 space-y-0.5 text-sm">
							{subtitle}
						</div>
					)}
				</div>
				{actions}
			</div>
			{children}
		</div>
	);
}

function Actions() {
	const [shareOpen, setShareOpen] = useState(false);

	return (
		<div className="flex flex-wrap items-center gap-2">
			<Button variant="outline" size="sm" onClick={() => setShareOpen(true)}>
				<Share2 className="size-4" />
				Share
			</Button>
			<Button variant="outline" size="sm" asChild>
				<Link to="/games">
					<Plus className="size-4" />
					Add games
				</Link>
			</Button>
			<SteamImportButton />
			<ShareBacklogDialog open={shareOpen} onOpenChange={setShareOpen} />
		</div>
	);
}

/** Only there if Steam import is on. */
function SteamImportButton() {
	const { data: steam } = useQuery(steamStatusQueryOptions());
	if (!steam?.enabled) return null;

	return (
		<Button variant="outline" size="sm" asChild>
			<Link to="/import/steam">
				<Download className="size-4" />
				Import from Steam
			</Link>
		</Button>
	);
}

const STATS_LINK_CLASSES =
	"hover:text-foreground underline underline-offset-4 transition-colors";

function StatsLine({ games }: { games: UserGame[] }) {
	const today = useCurrentMonth();
	const { year } = today;
	const { total, played, completionRate, finishedThisYear } =
		computeLibraryStats(games, year);
	const backlogHours = describeBacklogHours(games);
	const strong = (value: number) => (
		<span className="text-foreground font-semibold">{value}</span>
	);

	return (
		<>
			<p>
				{strong(total)} {total === 1 ? "game" : "games"}
				{played > 0 && (
					<>
						, {strong(played)} finished ({completionRate}%)
					</>
				)}
				{finishedThisYear > 0 && (
					<>
						, {strong(finishedThisYear)} of them in {year}
					</>
				)}
			</p>
			{backlogHours && <p>{backlogHours}</p>}
			<p className="flex flex-wrap gap-x-4 gap-y-0.5">
				{played > 0 && (
					<Link
						to="/year-in-review/$year"
						params={{ year: String(yearToReview(today)) }}
						className={STATS_LINK_CLASSES}
					>
						Year in review
					</Link>
				)}
				<Link to="/export" className={STATS_LINK_CLASSES}>
					Export
				</Link>
				{canSetPlatforms(games) && (
					<Link to="/my-games/platforms" className={STATS_LINK_CLASSES}>
						Set platforms
					</Link>
				)}
			</p>
		</>
	);
}

function Games({
	games,
	view,
	onViewChange,
}: LibraryProps & { games: UserGame[] }) {
	const listRef = useRef<HTMLDivElement>(null);
	const { upNext, playing, suggestion } = whatNow(games);
	const results = searchLibrary(games, view);
	const hasSlot = Boolean(upNext ?? suggestion);
	const [isPicking, setIsPicking] = useState(false);
	// The suggestion is one of them, so it takes another to have a choice
	const hasChoice = getCandidates(games).length > (suggestion ? 1 : 0);
	const pickForMe = hasChoice ? () => setIsPicking(true) : undefined;

	const seeAllPlaying = () => {
		onViewChange({ status: "playing", platform: "any", q: "" });
		// On phones the list is below the screen
		listRef.current?.scrollIntoView();
	};

	return (
		<>
			{(hasSlot || playing.length > 0) && (
				<div
					className={
						hasSlot && playing.length > 0
							? "mt-6 grid gap-4 lg:grid-cols-2"
							: "mt-6 grid gap-4"
					}
				>
					{upNext && (
						<MyUpNextCard
							key={upNext.id}
							game={upNext}
							onPickForMe={pickForMe}
						/>
					)}
					{suggestion && (
						<UpNextSuggestion game={suggestion} onPickForMe={pickForMe} />
					)}
					{playing.length > 0 && (
						<CurrentlyPlaying games={playing} onSeeAll={seeAllPlaying} />
					)}
				</div>
			)}
			<PickForMeDialog
				games={games}
				upNext={upNext}
				open={isPicking}
				onOpenChange={setIsPicking}
			/>
			{/* Clears the sticky header when scrolled to */}
			<div ref={listRef} className="mt-7 scroll-mt-20">
				<StatusFilter
					backlogFirst
					value={view.status}
					onChange={(status) => onViewChange({ status })}
					counts={results.counts}
				/>
			</div>
			<LibraryToolbar
				view={view}
				platforms={platformFilters(games, view.platform)}
				onChange={onViewChange}
			/>
			<UserGameList
				results={results}
				view={view}
				onShowAll={() => onViewChange({ status: "all" })}
			/>
		</>
	);
}

function EmptyLibrary() {
	return (
		<div className="mt-16 flex flex-col items-center gap-5 text-center">
			<div className="border-border bg-card flex size-14 items-center justify-center rounded-2xl border">
				<Gamepad2 className="text-muted-foreground size-7" />
			</div>
			<div>
				<p className="font-medium">Your library is empty</p>
				<p className="text-muted-foreground mt-1 text-sm">
					Find the games you keep meaning to play and queue them up.
				</p>
			</div>
			<div className="flex flex-wrap justify-center gap-2">
				<Button size="sm" asChild>
					<Link to="/games">
						<Search className="size-4" />
						Browse games
					</Link>
				</Button>
				<SteamImportButton />
			</div>
		</div>
	);
}

function LibrarySkeleton() {
	return (
		<>
			<div className="mt-6 grid gap-4 lg:grid-cols-2">
				<Skeleton className="h-44 rounded-xl sm:h-52" />
				<Skeleton className="h-44 rounded-xl sm:h-52" />
			</div>
			<ul className={`mt-10 ${GAME_GRID_CLASSES}`}>
				{Array.from({ length: 6 }, (_, i) => (
					<li key={i}>
						<Skeleton className="aspect-[3/4] w-full rounded-lg" />
						<Skeleton className="mt-2 h-4 w-3/4" />
						<Skeleton className="mt-1.5 h-3 w-1/2" />
					</li>
				))}
			</ul>
		</>
	);
}
