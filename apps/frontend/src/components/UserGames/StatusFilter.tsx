import type { GameStatus } from "@backlogify/types";
import { STATUS_DOT_CLASSES, STATUS_OPTIONS } from "@/constants/game-status";
import { cn } from "@/lib/utils";

type FilterOption = GameStatus | "all";

interface StatusFilterProps {
	value: FilterOption;
	onChange: (value: FilterOption) => void;
	/** Left out until they are known */
	counts?: Record<FilterOption, number>;
	/** Starts with the backlog and ends with everything */
	backlogFirst?: boolean;
}

const ALL: { value: FilterOption; label: string } = {
	value: "all",
	label: "All",
};

export function StatusFilter({
	value,
	onChange,
	counts,
	backlogFirst = false,
}: StatusFilterProps) {
	const options = backlogFirst
		? [...STATUS_OPTIONS, ALL]
		: [ALL, ...STATUS_OPTIONS];

	return (
		// On mobile the row scrolls horizontally instead of wrapping; it
		// bleeds to the screen edge so a cut-off tab hints at the swipe
		<div className="-mx-6 scrollbar-none overflow-x-auto px-6 sm:mx-0 sm:px-0">
			<div className="border-border flex w-max min-w-full gap-1 border-b">
				{options.map((option) => {
					const isActive = value === option.value;
					return (
						<button
							key={option.value}
							type="button"
							onClick={() => onChange(option.value)}
							aria-pressed={isActive}
							className={cn(
								"relative flex shrink-0 items-center gap-2 px-3 py-2.5 text-sm whitespace-nowrap transition-colors",
								isActive
									? "text-foreground"
									: "text-muted-foreground hover:text-foreground",
							)}
						>
							{option.value !== "all" && (
								<span
									aria-hidden
									className={cn(
										"size-2 rounded-full",
										STATUS_DOT_CLASSES[option.value],
									)}
								/>
							)}
							{option.label}
							<span className="text-muted-foreground text-xs tabular-nums">
								{counts?.[option.value]}
							</span>
							{isActive && (
								<span className="bg-primary absolute inset-x-3 bottom-0 h-0.5 rounded-full" />
							)}
						</button>
					);
				})}
			</div>
		</div>
	);
}
