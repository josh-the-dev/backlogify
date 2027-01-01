import { cn } from "@/lib/utils";
import { format } from "date-fns";

// Any year does, as only the months' names are used
const MONTHS = Array.from({ length: 12 }, (_, month) => {
	const date = new Date(2026, month, 1);
	return { name: format(date, "MMMM"), letter: format(date, "MMMMM") };
});

export const monthName = (month: number) => MONTHS[month].name;

/** Games finished in each month. Bars are labelled, so they need no axis. */
export function MonthChart({ months }: { months: number[] }) {
	const most = Math.max(...months);

	return (
		<ol
			aria-label="Games finished each month"
			className="grid h-44 grid-cols-12 gap-1 sm:h-52 sm:gap-2"
		>
			{months.map((count, month) => (
				<li key={MONTHS[month].name} className="flex min-w-0 flex-col">
					<span className="sr-only">
						{MONTHS[month].name}: {count}
					</span>
					<div
						aria-hidden
						className="flex min-h-0 flex-1 flex-col items-center justify-end"
					>
						{count > 0 && (
							<span className="pb-1 text-xs font-medium tabular-nums">
								{count}
							</span>
						)}
						<div
							className={cn(
								"w-full max-w-10 shrink",
								count > 0 ? "bg-primary rounded-t" : "bg-border",
							)}
							style={{ height: count > 0 ? `${(count / most) * 100}%` : 2 }}
						/>
					</div>
					<span
						aria-hidden
						className="text-muted-foreground border-border border-t pt-1.5 text-center text-xs"
					>
						{MONTHS[month].letter}
					</span>
				</li>
			))}
		</ol>
	);
}
