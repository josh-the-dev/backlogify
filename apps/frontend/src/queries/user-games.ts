import {
	applyGameUpdate,
	NEW_GAME,
	type AddUserGame,
	type GameStatus,
	type UpdateUserGame,
	type UserGame,
} from "@backlogify/types";
import { useAuth } from "@clerk/tanstack-react-start";
import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { formatFinishDate, localToday } from "../lib/finish-date";
import {
	addUserGame,
	listUserGames,
	removeUserGame,
	updateUserGame,
} from "../server/user-games";

/* Backend caps limit at 100 per request */
const PAGE_LIMIT = 100;
/* Hard stop (5000 games) so a misbehaving backend can never loop forever */
const MAX_PAGES = 50;

export const userGamesQueryOptions = () =>
	queryOptions({
		queryKey: ["user-games"],
		// Pages through the backend until a short page so the whole library
		// loads, keeping the flat UserGame[] shape that filters, counts, and
		// optimistic updates rely on
		queryFn: async (): Promise<UserGame[]> => {
			const games: UserGame[] = [];

			for (let page = 0; page < MAX_PAGES; page++) {
				const batch = await listUserGames({
					data: { limit: PAGE_LIMIT, offset: page * PAGE_LIMIT },
				});
				games.push(...batch);
				if (batch.length < PAGE_LIMIT) break;
			}

			return games;
		},
	});

const userGamesKey = userGamesQueryOptions().queryKey;

/**
 * Shared shape for library mutations: optionally apply the change to the
 * cached library straight away, roll back and toast on failure, and always
 * refetch afterwards so the cache matches the backend.
 */
function useUserGamesMutation<TVariables, TData>({
	mutationFn,
	optimistic,
	errorMessage,
	onSuccess,
}: {
	mutationFn: (variables: TVariables) => Promise<TData>;
	optimistic?: (games: UserGame[], variables: TVariables) => UserGame[];
	errorMessage: string;
	onSuccess?: (data: TData, variables: TVariables) => void;
}) {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn,
		onMutate: async (variables) => {
			if (!optimistic) return {};
			await queryClient.cancelQueries({ queryKey: userGamesKey });
			const previousGames = queryClient.getQueryData(userGamesKey);
			if (previousGames) {
				queryClient.setQueryData(
					userGamesKey,
					optimistic(previousGames, variables),
				);
			}
			return { previousGames };
		},
		onError: (_error, _variables, context) => {
			if (context?.previousGames) {
				queryClient.setQueryData(userGamesKey, context.previousGames);
			}
			toast.error(errorMessage);
		},
		onSuccess,
		onSettled: () => queryClient.invalidateQueries({ queryKey: userGamesKey }),
	});
}

/** The library as the backend will have it once the update is saved. */
function withUpdate(
	games: UserGame[],
	gameId: string,
	update: UpdateUserGame,
): UserGame[] {
	const now = new Date();
	return games.map((game) => {
		if (game.id === gameId) {
			return { ...game, ...applyGameUpdate(game, update, now) };
		}
		// The Up next slot holds one game, so pinning takes it from the others
		return update.pinned ? { ...game, pinnedAt: null } : game;
	});
}

export function useAddUserGame() {
	const { userId } = useAuth();

	return useUserGamesMutation({
		mutationFn: (game: AddUserGame) => addUserGame({ data: game }),
		optimistic: (games, game) => {
			const now = new Date();
			return [
				...games,
				{
					id: `temp-${Date.now()}`,
					userId: userId ?? "",
					externalServiceId: game.externalServiceId,
					name: game.name,
					coverUrl: game.coverUrl ?? null,
					addedAt: now.toISOString(),
					...applyGameUpdate(NEW_GAME, { status: game.status }, now),
				},
			];
		},
		errorMessage: "Failed to add game to library",
		onSuccess: ({ created }, game) => {
			if (created) {
				toast.success(`${game.name} added to your backlog`);
			} else {
				toast.info(`${game.name} is already in your library`);
			}
		},
	});
}

/**
 * Finishing a game stamps today's date where the user is, which the backend
 * can't know. A date kept from last time comes back instead.
 */
function statusUpdate(game: UserGame, status: GameStatus): UpdateUserGame {
	const isNewFinish = status === "played" && !game.previousFinishedAt;
	return isNewFinish ? { status, finishedAt: localToday() } : { status };
}

export function useUpdateUserGameStatus() {
	const updateFinishDate = useUpdateUserGameFinishDate();

	return useUserGamesMutation({
		mutationFn: ({ game, status }: { game: UserGame; status: GameStatus }) =>
			updateUserGame({
				data: { gameId: game.id, ...statusUpdate(game, status) },
			}),
		optimistic: (games, { game, status }) =>
			withUpdate(games, game.id, statusUpdate(game, status)),
		errorMessage: "Failed to update game status",
		onSuccess: ({ finishedAt }, { game }) => {
			if (!game.previousFinishedAt || !finishedAt) return;
			toast.success(`Kept your finish date: ${formatFinishDate(finishedAt)}`, {
				action: {
					label: "Use today",
					onClick: () =>
						updateFinishDate.mutate({
							gameId: game.id,
							finishedAt: localToday(),
						}),
				},
			});
		},
	});
}

export function useUpdateUserGameFinishDate() {
	return useUserGamesMutation({
		mutationFn: (variables: { gameId: string; finishedAt: string | null }) =>
			updateUserGame({ data: variables }),
		optimistic: (games, { gameId, finishedAt }) =>
			withUpdate(games, gameId, { finishedAt }),
		errorMessage: "Failed to save finish date",
	});
}

export function useUpdateUserGameNote() {
	return useUserGamesMutation({
		mutationFn: (variables: { gameId: string; note: string | null }) =>
			updateUserGame({ data: variables }),
		optimistic: (games, { gameId, note }) =>
			withUpdate(games, gameId, { note }),
		errorMessage: "Failed to save note",
	});
}

export function useUpdateUserGamePin() {
	return useUserGamesMutation({
		mutationFn: (variables: { gameId: string; pinned: boolean }) =>
			updateUserGame({ data: variables }),
		optimistic: (games, { gameId, pinned }) =>
			withUpdate(games, gameId, { pinned }),
		errorMessage: "Failed to update Up next",
	});
}

export function useRemoveUserGame() {
	return useUserGamesMutation({
		mutationFn: (gameId: string) => removeUserGame({ data: { gameId } }),
		errorMessage: "Failed to remove game from library",
	});
}
