import { Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const DEBOUNCE_MS = 300;

interface GameSearchFormProps {
	defaultValue?: string;
	onSearch: (query: string) => void;
	label?: string;
	/** A small box for a toolbar, which doesn't take focus when it appears */
	compact?: boolean;
}

export function GameSearchForm({
	defaultValue = "",
	onSearch,
	label = "Search for a game",
	compact = false,
}: GameSearchFormProps) {
	const [searchTerm, setSearchTerm] = useState(defaultValue);
	const [lastSearch, setLastSearch] = useState(defaultValue);
	const [lastDefault, setLastDefault] = useState(defaultValue);
	const inputRef = useRef<HTMLInputElement>(null);
	const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

	// The search changed somewhere other than here, such as by a link. A search
	// from here also comes back this way, but by then more may be typed.
	if (defaultValue !== lastDefault) {
		setLastDefault(defaultValue);
		if (defaultValue !== lastSearch) {
			setLastSearch(defaultValue);
			setSearchTerm(defaultValue);
		}
	}

	// Clearing the pending debounce timer on unmount is genuine external
	// resource cleanup, the one case where an Effect is the right tool.
	useEffect(() => () => clearTimeout(timerRef.current), []);

	function search(value: string) {
		clearTimeout(timerRef.current);
		setLastSearch(value.trim());
		onSearch(value.trim());
	}

	function handleChange(value: string) {
		setSearchTerm(value);
		clearTimeout(timerRef.current);
		timerRef.current = setTimeout(() => search(value), DEBOUNCE_MS);
	}

	function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		search(searchTerm);
	}

	function handleClear() {
		setSearchTerm("");
		search("");
		inputRef.current?.focus();
	}

	return (
		<form onSubmit={handleSubmit} role="search" className="relative max-w-xl">
			<Search
				className={cn(
					"text-muted-foreground pointer-events-none absolute top-1/2 size-4 -translate-y-1/2",
					compact ? "left-3" : "left-4",
				)}
			/>
			<Input
				ref={inputRef}
				type="text"
				value={searchTerm}
				onChange={(e) => handleChange(e.target.value)}
				className={compact ? "px-9" : "h-12 rounded-xl pr-10 pl-11 text-base"}
				placeholder={`${label}${compact ? "" : "..."}`}
				aria-label={label}
				autoFocus={!compact}
			/>
			{searchTerm && (
				<button
					type="button"
					onClick={handleClear}
					aria-label="Clear search"
					className={cn(
						"text-muted-foreground hover:text-foreground absolute top-1/2 -translate-y-1/2 rounded-md p-1 transition-colors",
						compact ? "right-1.5" : "right-3",
					)}
				>
					<X className="size-4" />
				</button>
			)}
		</form>
	);
}
