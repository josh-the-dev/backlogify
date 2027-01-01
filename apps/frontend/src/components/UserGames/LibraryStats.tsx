import type { PublicGame } from "@backlogify/types";
import { formatDistanceToNowStrict } from "date-fns";
import { useCurrentYear } from "../../lib/current-year";
import { computeLibraryStats } from "../../lib/library-stats";

function StatTile({
	label,
	value,
	sub,
}: {
	label: string;
	value: string;
	sub?: string;
}) {
	return (
		<div className="bg-card flex flex-col rounded px-3 py-2.5 sm:px-4 sm:py-3">
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className="font-display mt-auto pt-1 text-lg font-bold tracking-tight sm:text-2xl">
				{value}
			</dd>
			{sub && (
				<dd className="text-muted-foreground mt-0.5 hidden text-xs sm:block">
					{sub}
				</dd>
			)}
		</div>
	);
}

/** Stats on a public backlog, so they speak to visitors, not its owner. */
export function LibraryStats({ games }: { games: PublicGame[] }) {
	const year = useCurrentYear();
	if (games.length === 0) return null;

	const stats = computeLibraryStats(games, year);

	return (
		<dl className="mt-6 grid grid-cols-3 gap-1.5 sm:gap-3">
			<StatTile
				label="Completion rate"
				value={`${stats.completionRate}%`}
				sub={`${stats.played} of ${stats.total} played`}
			/>
			<StatTile
				label={`Finished in ${year}`}
				value={String(stats.finishedThisYear)}
				sub={stats.finishedThisYear === 0 ? "None yet." : undefined}
			/>
			{stats.oldestBacklog && (
				<StatTile
					label="Longest wait"
					value={formatDistanceToNowStrict(stats.oldestBacklog.addedAt)}
					sub={`${stats.oldestBacklog.name} has waited longest`}
				/>
			)}
		</dl>
	);
}
