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
import { Link, linkOptions } from "@tanstack/react-router";
import {
	AlertCircle,
	Download,
	Plus,
	RotateCw,
	Search,
	Share2,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { steamStatusQueryOptions } from "../../queries/steam";
import { useUserGames } from "../../queries/user-games";
import { CurrentlyPlaying } from "./CurrentlyPlaying";
import { Page, PageHeader } from "../Page";
import { LibraryToolbar } from "./LibraryToolbar";
import { MORE_ITEM_CLASSES, MoreMenu } from "./MoreMenu";
import { PickForMeDialog } from "./PickForMeDialog";
import { ShareBacklogDialog } from "./ShareBacklogDialog";
import { YearBanner } from "../YearInReview/YearBanner";
import { StatusFilter } from "./StatusFilter";
import { MyUpNextCard, UpNextSuggestion } from "./MyUpNextCard";
import { UserGameList } from "./UserGameList";

interface LibraryProps {
	view: LibraryView;
	onViewChange: (change: Partial<LibraryView>) => void;
}

/** My Games: what to play now, then everything else. */
export function Library({ view, onViewChange }: LibraryProps) {
	const { userId } = useAuth();
	const { data: games, isError, refetch } = useUserGames();

	// Clerk signs people out a moment before it takes them to the home page.
	// An empty library in between would look like their games were gone.
	if (!userId) return null;

	if (isError) {
		return (
			<Frame>
				<div className="mt-6">
					<Alert variant="destructive">
						<AlertCircle className="h-4 w-4" />
						<AlertDescription>Couldn&apos;t load your games.</AlertDescription>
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
			</Frame>
		);
	}

	if (!games) {
		return (
			<Frame subtitle={"\u00a0"}>
				<LibrarySkeleton />
			</Frame>
		);
	}

	if (games.length === 0) {
		return (
			<Frame>
				<EmptyLibrary />
			</Frame>
		);
	}

	return (
		<Frame
			subtitle={<StatsLine games={games} />}
			actions={<Actions games={games} />}
		>
			<YearBanner games={games} />
			<Games games={games} view={view} onViewChange={onViewChange} />
		</Frame>
	);
}

function Frame({
	subtitle,
	actions,
	children,
}: {
	subtitle?: ReactNode;
	actions?: ReactNode;
	children: ReactNode;
}) {
	return (
		<Page>
			<PageHeader title="My Games" actions={actions}>
				{subtitle}
			</PageHeader>
			{children}
		</Page>
	);
}

/** Links to the pages about the whole library. */
function useLibraryLinks(games: UserGame[]) {
	const today = useCurrentMonth();
	const hasPlayed = games.some(({ status }) => status === "played");

	return [
		hasPlayed && {
			label: "Year in review",
			link: linkOptions({
				to: "/year-in-review/$year",
				params: { year: String(yearToReview(today)) },
			}),
		},
		{ label: "Export", link: linkOptions({ to: "/export" }) },
		canSetPlatforms(games) && {
			label: "Set platforms",
			link: linkOptions({ to: "/my-games/platforms" }),
		},
	].filter((item) => item !== false);
}

function Actions({ games }: { games: UserGame[] }) {
	const [shareOpen, setShareOpen] = useState(false);
	const links = useLibraryLinks(games);

	return (
		<div className="flex flex-wrap items-center gap-2">
			<Button
				variant="outline"
				size="sm"
				onClick={() => setShareOpen(true)}
				className="max-sm:hidden"
			>
				<Share2 className="size-4" />
				Share
			</Button>
			<Button variant="outline" size="sm" asChild>
				<Link to="/games">
					<Plus className="size-4 max-sm:hidden" />
					Add games
				</Link>
			</Button>
			<SteamImportButton />
			<MoreMenu>
				<li>
					<button
						type="button"
						onClick={(event) => {
							// Two open at once would fight over the focus
							event.currentTarget
								.closest<HTMLElement>("[popover]")
								?.hidePopover();
							setShareOpen(true);
						}}
						className={MORE_ITEM_CLASSES}
					>
						Share
					</button>
				</li>
				{links.map(({ label, link }) => (
					<li key={label}>
						<Link {...link} className={MORE_ITEM_CLASSES}>
							{label}
						</Link>
					</li>
				))}
			</MoreMenu>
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
				<Download className="size-4 max-sm:hidden" />
				Import from Steam
			</Link>
		</Button>
	);
}

const STATS_LINK_CLASSES =
	"hover:text-foreground underline underline-offset-4 transition-colors";

function StatsLine({ games }: { games: UserGame[] }) {
	const { year } = useCurrentMonth();
	const links = useLibraryLinks(games);
	const { total, played, completionRate, finishedThisYear, hasRepeats } =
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
						, {strong(finishedThisYear)} {hasRepeats ? "finishes" : "of them"}{" "}
						in {year}
					</>
				)}
			</p>
			{backlogHours && <p>{backlogHours}</p>}
			<p className="flex flex-wrap gap-x-4 gap-y-0.5 max-sm:hidden">
				{links.map(({ label, link }) => (
					<Link key={label} {...link} className={STATS_LINK_CLASSES}>
						{label}
					</Link>
				))}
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
		<div className="mt-10">
			<h2 className="text-2xl font-bold tracking-tight">Nothing here yet</h2>
			<p className="text-muted-foreground mt-1">
				Add the first game you swore you&apos;d get to.
			</p>
			<div className="mt-5 flex flex-wrap gap-2">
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
