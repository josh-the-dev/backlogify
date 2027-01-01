import { GameCover } from "@/components/GameSearch/GameCover";
import { popularGamesQueryOptions } from "@/queries/games";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

const SHOWN = 6;

/** One row of covers, which also leads crawlers to the game pages. */
export function PopularGames() {
	const { data, isLoading } = useInfiniteQuery(popularGamesQueryOptions());
	const games = (data?.pages[0] ?? [])
		.filter(({ boxArtUrl, coverUrl }) => boxArtUrl || coverUrl)
		.slice(0, SHOWN);

	if (!isLoading && games.length === 0) return null;

	return (
		<section aria-labelledby="popular" className="mt-20">
			<div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
				<h2 id="popular" className="text-xl font-bold tracking-tight">
					Not tall enough? Popular right now
				</h2>
				<Link
					to="/games"
					className="text-muted-foreground hover:text-foreground text-sm underline underline-offset-4 transition-colors"
				>
					Browse games
				</Link>
			</div>
			<ul className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-6 sm:gap-4">
				{isLoading
					? Array.from({ length: SHOWN }, (_, i) => (
							<li key={i} className="bg-card aspect-[3/4] rounded-lg" />
						))
					: games.map((game) => (
							<li key={game.id}>
								<Link
									to="/games/$id"
									params={{ id: game.id.toString() }}
									className="block"
								>
									<GameCover
										name={game.name}
										coverUrl={game.coverUrl}
										boxArtUrl={game.boxArtUrl}
										size="tile"
										className="border-border/60 aspect-[3/4] w-full rounded-lg border transition-opacity duration-200 hover:opacity-75"
									/>
								</Link>
							</li>
						))}
			</ul>
		</section>
	);
}
