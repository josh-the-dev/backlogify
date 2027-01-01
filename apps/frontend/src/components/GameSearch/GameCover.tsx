import { coverSources, type CoverSize } from "@/lib/cover-size";
import { cn } from "@/lib/utils";

interface GameCoverProps {
	name: string;
	coverUrl: string | null;
	/** Loads a copy fit for this size. The original if left out. */
	size?: CoverSize;
	className?: string;
}

export function GameCover({ name, coverUrl, size, className }: GameCoverProps) {
	// Lets a cover grow into the one on the game's page (lib/cover-morph.ts)
	const place = size === "page" ? "page" : "tile";

	if (!coverUrl) {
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

	return (
		<img
			{...(size ? coverSources(coverUrl, size) : { src: coverUrl })}
			data-cover={place}
			alt={name}
			loading={size === "page" ? "eager" : "lazy"}
			// RAWG might not have a small copy of every cover
			onError={({ currentTarget: image }) => {
				if (image.src === coverUrl) return;
				image.srcset = "";
				image.src = coverUrl;
			}}
			className={cn("object-cover", className)}
		/>
	);
}
