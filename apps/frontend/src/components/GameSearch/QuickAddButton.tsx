import type { GameSearchResult, UserGame } from "@backlogify/types";
import { Check, Plus } from "lucide-react";
import { useAddUserGame, useUserGames } from "../../queries/user-games";

/**
 * Compact one-click "add to backlog" control overlaid on search result
 * covers. Only render this for signed-in users, since nobody else has a
 * library.
 */
export function QuickAddButton({ game }: { game: GameSearchResult }) {
	const addGame = useAddUserGame();
	const userGamesQuery = useUserGames();

	const inLibrary = userGamesQuery.data?.some(
		(g: UserGame) => g.externalServiceId === game.id.toString(),
	);

	if (userGamesQuery.isLoading) return null;

	if (inLibrary) {
		return (
			<span
				title="In your library"
				className="text-status-played absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-md bg-black/60 backdrop-blur-sm"
			>
				<Check className="size-4" />
			</span>
		);
	}

	const handleAdd = (e: React.MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
		addGame.mutate({
			externalServiceId: game.id.toString(),
			name: game.name,
			coverUrl: game.coverUrl ?? undefined,
			boxArtUrl: game.boxArtUrl ?? undefined,
			status: "backlog",
		});
	};

	return (
		<button
			type="button"
			onClick={handleAdd}
			disabled={addGame.isPending}
			aria-label={`Add ${game.name} to backlog`}
			title="Add to backlog"
			className="hover:bg-primary hover:text-primary-foreground can-hover:opacity-0 can-hover:group-hover:opacity-100 can-hover:focus-visible:opacity-100 absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-md bg-black/60 text-white/90 backdrop-blur-sm transition-all disabled:pointer-events-none"
		>
			<Plus className="size-4" />
		</button>
	);
}
