import {
	GameDetailsContent,
	type GameDetailsProps,
} from "./GameDetailsContent";

export function GameDetails({ game, community }: GameDetailsProps) {
	return (
		<div className="relative">
			{game.coverUrl && (
				<div
					aria-hidden
					className="absolute inset-x-0 top-0 -z-10 h-[26rem] overflow-hidden"
				>
					<img
						src={game.coverUrl}
						alt=""
						className="size-full object-cover object-center opacity-30"
					/>
					<div className="from-background/20 via-background/70 to-background absolute inset-0 bg-gradient-to-b" />
				</div>
			)}
			<GameDetailsContent game={game} community={community} />
		</div>
	);
}
