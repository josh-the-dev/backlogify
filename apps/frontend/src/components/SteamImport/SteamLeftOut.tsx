import { Link } from "@tanstack/react-router";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PendingGamesProps {
	names: string[];
	onCheckAgain: () => void;
	isChecking: boolean;
}

/** Games that are still being looked up. */
export function PendingGames({
	names,
	onCheckAgain,
	isChecking,
}: PendingGamesProps) {
	if (names.length === 0) return null;
	const isOne = names.length === 1;

	return (
		<div className="border-border bg-card mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
			<p className="text-muted-foreground text-sm" title={names.join(", ")}>
				Nobody has imported {isOne ? "1 more game" : `${names.length} more`}{" "}
				before, so we&apos;re looking {isOne ? "it" : "them"} up. That usually
				takes a minute or two.
			</p>
			<Button
				variant="outline"
				size="sm"
				onClick={onCheckAgain}
				disabled={isChecking}
			>
				<RotateCw className="size-4" />
				{isChecking ? "Checking..." : "Check again"}
			</Button>
		</div>
	);
}

/** Games without a match we trust, each with a search to find it by hand. */
export function UnmatchedGames({ names }: { names: string[] }) {
	if (names.length === 0) return null;

	return (
		<details className="mt-8">
			<summary className="w-fit cursor-pointer font-medium">
				{names.length} left out
			</summary>
			<p className="text-muted-foreground mt-2 text-sm">
				We couldn&apos;t tell for sure which games these are. Betas, demos and
				tools end up here too. Search for the ones you want.
			</p>
			<ul className="mt-3 columns-1 gap-6 text-sm sm:columns-2 lg:columns-3">
				{/* Steam can list two games with the same name */}
				{[...new Set(names)].map((name) => (
					<li key={name} className="truncate py-1">
						<Link
							to="/games"
							search={{ query: name }}
							// A new tab, so the games picked here aren't lost
							target="_blank"
							title={`Search for ${name}`}
							className="text-muted-foreground hover:text-primary underline-offset-4 transition-colors hover:underline"
						>
							{name}
						</Link>
					</li>
				))}
			</ul>
		</details>
	);
}
