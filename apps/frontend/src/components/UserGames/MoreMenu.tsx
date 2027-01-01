import { Button } from "@/components/ui/button";
import { Ellipsis } from "lucide-react";
import { useId, type ReactNode } from "react";

/**
 * What doesn't fit at the top of My Games on a phone. The browser opens and
 * closes it, by button, Escape or a tap elsewhere.
 */
export function MoreMenu({ children }: { children: ReactNode }) {
	const id = useId();

	return (
		<div className="sm:hidden">
			<Button
				variant="outline"
				size="icon-sm"
				popoverTarget={id}
				aria-label="More"
			>
				<Ellipsis className="size-4" />
			</Button>
			<div
				id={id}
				popover="auto"
				className="bg-popover text-popover-foreground border-border fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none border-t p-3 pb-6 backdrop:bg-black/60"
			>
				<ul>{children}</ul>
			</div>
		</div>
	);
}

/** For each link or button in the menu. */
export const MORE_ITEM_CLASSES =
	"hover:bg-accent block w-full rounded-md px-3 py-3 text-left font-medium";
