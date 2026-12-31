import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	canSortBy,
	type LibraryLayout,
	type LibrarySort,
	type LibraryView,
} from "@/lib/library-view";
import { cn } from "@/lib/utils";
import { LayoutGrid, List } from "lucide-react";
import { GameSearchForm } from "../GameSearch/GameSearchForm";

const SORT_OPTIONS: { value: LibrarySort; label: string }[] = [
	{ value: "added", label: "Recently added" },
	{ value: "oldest", label: "Waiting longest" },
	{ value: "name", label: "Name, A to Z" },
	{ value: "finished", label: "Recently finished" },
];

const LAYOUTS: { value: LibraryLayout; label: string; Icon: typeof List }[] = [
	{ value: "grid", label: "Grid view", Icon: LayoutGrid },
	{ value: "list", label: "List view", Icon: List },
];

export function LibraryToolbar({
	view,
	onChange,
}: {
	view: LibraryView;
	onChange: (change: Partial<LibraryView>) => void;
}) {
	return (
		<div className="mt-4 flex flex-wrap items-center gap-2">
			<div className="w-full sm:mr-auto sm:w-80">
				<GameSearchForm
					compact
					defaultValue={view.q}
					onSearch={(q) => onChange({ q })}
					label="Search your games"
				/>
			</div>
			<Select
				value={view.sort}
				onValueChange={(sort: string) =>
					onChange({ sort: sort as LibrarySort })
				}
			>
				<SelectTrigger aria-label="Sort" className="flex-1 sm:flex-none">
					<SelectValue />
				</SelectTrigger>
				<SelectContent align="end">
					{SORT_OPTIONS.filter(({ value }) =>
						canSortBy(value, view.status),
					).map(({ value, label }) => (
						<SelectItem key={value} value={value}>
							{label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			<div className="border-input flex h-9 items-center gap-0.5 rounded-md border p-0.5">
				{LAYOUTS.map(({ value, label, Icon }) => (
					<button
						key={value}
						type="button"
						onClick={() => onChange({ view: value })}
						aria-label={label}
						aria-pressed={view.view === value}
						title={label}
						className={cn(
							"flex h-full w-9 items-center justify-center rounded-sm transition-colors",
							view.view === value
								? "bg-accent text-foreground"
								: "text-muted-foreground hover:text-foreground",
						)}
					>
						<Icon className="size-4" />
					</button>
				))}
			</div>
		</div>
	);
}
