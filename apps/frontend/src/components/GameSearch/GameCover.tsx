import { coverChoices, type CoverSize } from "@/lib/cover-size";
import { cn } from "@/lib/utils";
import { useState } from "react";

interface GameCoverProps {
	name: string;
	/** RAWG's picture, landscape */
	coverUrl: string | null;
	/** IGDB's portrait cover, shown instead if there is one */
	boxArtUrl?: string | null;
	/** Loads a copy fit for this size. RAWG's original if left out. */
	size?: CoverSize;
	className?: string;
}

export function GameCover({
	name,
	coverUrl,
	boxArtUrl,
	size,
	className,
}: GameCoverProps) {
	const [failed, setFailed] = useState<string[]>([]);
	// Lets a cover grow into the one on the game's page (lib/cover-morph.ts)
	const place = size === "page" ? "page" : "tile";

	const choices = coverChoices(coverUrl, boxArtUrl, size);
	const source =
		choices.find(({ src }) => !failed.includes(src)) ?? choices.at(-1);

	if (!source) {
		return (
			<div
				data-cover={place}
				className={cn(
					"bg-muted text-muted-foreground flex items-center justify-center text-center text-xs",
					className,
				)}
			>
				No image
			</div>
		);
	}

	const tryNext = () =>
		setFailed((urls) =>
			urls.includes(source.src) ? urls : [...urls, source.src],
		);

	return (
		<img
			{...source}
			data-cover={place}
			alt={name}
			loading={size === "page" ? "eager" : "lazy"}
			onError={tryNext}
			// On a page from the server, it can fail before React is listening
			ref={(image) => {
				if (image?.complete && image.naturalWidth === 0) tryNext();
			}}
			className={cn("object-cover", className)}
		/>
	);
}
