import {
	applyGameUpdate,
	MAX_IMPORT,
	MAX_PLATFORM_GAMES,
	NEW_GAME,
	type AddUserGame,
	type GameStatus,
	type Platform,
	type SetPlatform,
	type UpdateUserGame,
	type UserGame,
} from "@backlogify/types";
import { useAuth, useClerk } from "@clerk/tanstack-react-start";
import {
	queryOptions,
	skipToken,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { finishDay, formatFinishDate, localToday } from "../lib/finish-date";
import { getPlatforms, platformLabel } from "../lib/platforms";
import { canReplay, getEarlierFinishes } from "../lib/replays";
import { importGames } from "../server/steam";
import {
	addUserGame,
	getBacklogMoods,
	listUserGames,
	removeUserGame,
	setPlatform,
	updateUserGame,
} from "../server/user-games";

/* Backend caps limit at 100 per request */
const PAGE_LIMIT = 100;
/* Hard stop so a misbehaving backend can never loop forever */
const MAX_PAGES = 50;
/** As many games as My Games can show */
export const MAX_LIBRARY = MAX_PAGES * PAGE_LIMIT;

/** Clerk's user ID: null when signed out, undefined while it loads */
type MaybeUserId = string | null | undefined;

// Pages through the backend until a short page so the whole library loads,
// keeping the flat UserGame[] shape that filters, counts, and optimistic
// updates rely on
async function loadLibrary(userId: string): Promise<UserGame[]> {
	const games: UserGame[] = [];

	for (let page = 0; page < MAX_PAGES; page++) {
		const batch = await listUserGames({
			data: { userId, limit: PAGE_LIMIT, offset: page * PAGE_LIMIT },
		});
		games.push(...batch);
		if (batch.length < PAGE_LIMIT) break;
	}

	return games;
}

// Keyed by user, so switching account never shows someone else's library.
// Signed-out visitors have none to load.
export const userGamesQueryOptions = (userId: MaybeUserId) =>
	queryOptions({
		queryKey: ["user-games", userId ?? null],
		queryFn: userId ? () => loadLibrary(userId) : skipToken,
	});

/** The signed-in user's library. */
export function useUserGames() {
	const { userId } = useAuth();
	return useQuery(userGamesQueryOptions(userId));
}

/* How often to ask about games that are still being sorted */
const SORTING_INTERVAL_MS = 2000;

/** Which moods the games in the signed-in user's backlog fit. */
export function useBacklogMoods() {
	const { userId } = useAuth();
	return useQuery({
		queryKey: ["backlog-moods", userId ?? null],
		queryFn: userId ? () => getBacklogMoods({ data: { userId } }) : skipToken,
		// The backlog may have changed since it was last asked
		staleTime: 0,
		refetchInterval: ({ state }) =>
			state.data?.sorting ? SORTING_INTERVAL_MS : false,
	});
}

const TEMP_ID_PREFIX = "temp-";

/** Whether a game is shown but not saved yet, so it can't be changed. */
export function isBeingAdded(game: UserGame): boolean {
	return game.id.startsWith(TEMP_ID_PREFIX);
}

/**
 * Takes back what one failed change did, and nothing else: other changes may
 * have been made since.
 */
function undo(
	games: UserGame[],
	before: UserGame[],
	after: UserGame[],
): UserGame[] {
	const old = new Map(before.map((game) => [game.id, game]));
	const changed = new Set(
		after.filter((game) => old.get(game.id) !== game).map((game) => game.id),
	);
	return games.flatMap((game) => {
		if (!changed.has(game.id)) return game;
		return old.get(game.id) ?? [];
	});
}

/**
 * Shared shape for library mutations: optionally apply the change to the
 * cached library straight away, roll back and toast on failure, and refetch
 * once the last one finishes so the cache matches the backend. With
 * `refetchLater`, a success leaves that to the next page that shows it.
 *
 * All of it belongs to whoever started it, even if they have since signed out:
 * the user ID in the mutation key stops a running mutation from picking up the
 * next person's.
 */
function useUserGamesMutation<TVariables, TData>({
	mutationFn,
	optimistic,
	saved,
	errorMessage,
	refetchLater = false,
	onSuccess,
}: {
	mutationFn: (variables: TVariables) => Promise<TData>;
	optimistic?: (games: UserGame[], variables: TVariables) => UserGame[];
	/** Puts the backend's answer in the library, before the refetch */
	saved?: (games: UserGame[], data: TData, variables: TVariables) => UserGame[];
	errorMessage: string | ((error: Error) => string);
	refetchLater?: boolean;
	onSuccess?: (data: TData, variables: TVariables) => void;
}) {
	const queryClient = useQueryClient();
	const clerk = useClerk();
	const { userId } = useAuth();
	const { queryKey } = userGamesQueryOptions(userId);

	// Messages name games, so they aren't for the next person to use the page
	const isStillHere = () =>
		// Undefined until Clerk has loaded, and nobody can switch before that
		clerk.user === undefined || clerk.user?.id === userId;

	return useMutation({
		mutationKey: queryKey,
		mutationFn,
		onMutate: async (variables) => {
			if (!optimistic) return {};
			await queryClient.cancelQueries({ queryKey });
			const before = queryClient.getQueryData(queryKey);
			if (!before) return {};
			const after = optimistic(before, variables);
			queryClient.setQueryData(queryKey, after);
			return { before, after };
		},
		onError: (error, _variables, context) => {
			if (context?.before) {
				const { before, after } = context;
				queryClient.setQueryData(
					queryKey,
					(games) => games && undo(games, before, after),
				);
			}
			if (!isStillHere()) return;
			toast.error(
				typeof errorMessage === "string" ? errorMessage : errorMessage(error),
			);
		},
		onSuccess: (data, variables) => {
			if (saved) {
				queryClient.setQueryData(
					queryKey,
					(games) => games && saved(games, data, variables),
				);
			}
			if (isStillHere()) onSuccess?.(data, variables);
		},
		onSettled: (_data, error) => {
			// A refetch would drop games that are still being added
			if (queryClient.isMutating({ mutationKey: queryKey }) > 1) return;
			return queryClient.invalidateQueries({
				queryKey,
				refetchType: refetchLater && !error ? "none" : "active",
			});
		},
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

/** The game database didn't answer, so the game could not be saved. */
class GameDatabaseError extends Error {}

/**
 * The name and covers only show the game until it is saved. The backend looks
 * them up itself, so they are never sent.
 */
type NewGame = AddUserGame & {
	name: string;
	coverUrl?: string;
	boxArtUrl?: string;
};

const tempId = (game: NewGame) => `${TEMP_ID_PREFIX}${game.externalServiceId}`;

export function useAddUserGame() {
	const { userId } = useAuth();

	return useUserGamesMutation({
		mutationFn: async ({ externalServiceId, status }: NewGame) => {
			const result = await addUserGame({
				data: { externalServiceId, status },
			});
			if (result.status === "unavailable") throw new GameDatabaseError();
			return result;
		},
		optimistic: (games, game) => {
			const now = new Date();
			return [
				...games,
				{
					id: tempId(game),
					userId: userId ?? "",
					externalServiceId: game.externalServiceId,
					name: game.name,
					coverUrl: game.coverUrl ?? null,
					boxArtUrl: game.boxArtUrl ?? null,
					hoursToBeat: null,
					addedAt: now.toISOString(),
					...applyGameUpdate(NEW_GAME, { status: game.status }, now),
				},
			];
		},
		saved: (games, { game }, added) => [
			...games.filter(({ id }) => id !== tempId(added) && id !== game.id),
			game,
		],
		errorMessage: (error) =>
			error instanceof GameDatabaseError
				? "Couldn't reach our game database. Try again in a minute."
				: "Couldn't add that game. Try again in a minute.",
		onSuccess: ({ created }, game) => {
			if (created) {
				toast.success(`${game.name} added to your backlog`);
			} else {
				toast.info(`${game.name} is already in your library`);
			}
		},
	});
}

/** Adds games from Steam, and waits until the library shows them. */
export function useImportGames() {
	const { userId } = useAuth();

	return useUserGamesMutation({
		mutationFn: async (games: AddUserGame[]) => {
			let added = 0;
			for (let i = 0; i < games.length; i += MAX_IMPORT) {
				const batch = games.slice(i, i + MAX_IMPORT);
				const result = await importGames({
					data: { userId: userId ?? "", games: batch },
				});
				added += result.added;
			}
			return added;
		},
		errorMessage:
			"Couldn't add your games. Try again, nothing gets added twice.",
		onSuccess: (added) =>
			toast.success(
				`${added} ${added === 1 ? "game" : "games"} added to your library`,
			),
	});
}

/**
 * Finishing a game, or finishing it again, stamps today's date where the user
 * is, which the backend can't know. A date kept aside comes back instead.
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
		errorMessage: "Couldn't change the status. Nothing was saved.",
		onSuccess: (saved, { game }) => {
			const { finishedAt } = saved;
			if (!game.previousFinishedAt || !finishedAt) return;
			const finishedAgain = {
				label: "Finished it again",
				onClick: () =>
					updateFinishDate.mutate({
						gameId: game.id,
						finishedAt: localToday(),
						earlierFinishes: [
							...getEarlierFinishes(saved),
							finishDay(finishedAt),
						],
					}),
			};
			const canAdd = canReplay(saved) && finishDay(finishedAt) !== localToday();
			toast.success(
				`Kept your finish date: ${formatFinishDate(finishedAt)}`,
				canAdd ? { action: finishedAgain } : undefined,
			);
		},
	});
}

export function useUpdateUserGameFinishDate() {
	return useUserGamesMutation({
		mutationFn: (
			variables: { gameId: string } & Pick<
				UpdateUserGame,
				"finishedAt" | "earlierFinishes"
			>,
		) => updateUserGame({ data: variables }),
		optimistic: (games, { gameId, ...finishes }) =>
			withUpdate(games, gameId, finishes),
		errorMessage: "Couldn't save the date. Nothing was changed.",
	});
}

function useSetReplay(replay: boolean, onSuccess: (game: UserGame) => void) {
	return useUserGamesMutation({
		mutationFn: (game: UserGame) =>
			updateUserGame({ data: { gameId: game.id, replay } }),
		optimistic: (games, game) => withUpdate(games, game.id, { replay }),
		errorMessage: "Couldn't change the replay. Nothing was saved.",
		onSuccess: (_, game) => onSuccess(game),
	});
}

/** Takes a game back to Played, with the finish it had before the replay. */
export function useStopReplay() {
	return useSetReplay(false, (game) =>
		toast.success(`${game.name} is back to Played`),
	);
}

/** Plays a finished game again, keeping the finish it has. */
export function useStartReplay() {
	const stopReplay = useStopReplay();

	return useSetReplay(true, (game) =>
		toast.success(`Playing ${game.name} again`, {
			action: { label: "Undo", onClick: () => stopReplay.mutate(game) },
		}),
	);
}

export function useUpdateUserGameNote() {
	return useUserGamesMutation({
		mutationFn: (variables: { gameId: string; note: string | null }) =>
			updateUserGame({ data: variables }),
		optimistic: (games, { gameId, note }) =>
			withUpdate(games, gameId, { note }),
		errorMessage: "Couldn't save your note. Try again in a minute.",
	});
}

export function useUpdateUserGamePin() {
	return useUserGamesMutation({
		mutationFn: (variables: { gameId: string; pinned: boolean }) =>
			updateUserGame({ data: variables }),
		optimistic: (games, { gameId, pinned }) =>
			withUpdate(games, gameId, { pinned }),
		errorMessage: "Couldn't change Up next. Nothing was saved.",
	});
}

export function useUpdateUserGamePlatforms() {
	return useUserGamesMutation({
		mutationFn: (variables: { gameId: string; platforms: Platform[] }) =>
			updateUserGame({ data: variables }),
		optimistic: (games, { gameId, platforms }) =>
			withUpdate(games, gameId, { platforms }),
		errorMessage: "Couldn't save the platforms. Nothing was changed.",
	});
}

/** Adds a platform to many games or takes it off. Resolves to what changed. */
function useChangePlatform(
	onSuccess: (changed: string[], change: SetPlatform) => void,
) {
	const { userId } = useAuth();

	return useUserGamesMutation({
		mutationFn: async ({ platform, owned, gameIds }: SetPlatform) => {
			const changed: string[] = [];
			for (let i = 0; i < gameIds.length; i += MAX_PLATFORM_GAMES) {
				const result = await setPlatform({
					data: {
						userId: userId ?? "",
						platform,
						owned,
						gameIds: gameIds.slice(i, i + MAX_PLATFORM_GAMES),
					},
				});
				if (!result) throw new Error("The backend can't save platforms yet");
				changed.push(...result.gameIds);
			}
			return changed;
		},
		optimistic: (games, { platform, owned, gameIds }) => {
			const ids = new Set(gameIds);
			const now = new Date();
			return games.map((game) => {
				if (!ids.has(game.id)) return game;
				const others = getPlatforms(game).filter((p) => p !== platform);
				const platforms = owned ? [...others, platform] : others;
				return { ...game, ...applyGameUpdate(game, { platforms }, now) };
			});
		},
		errorMessage: "Couldn't save the platform. Try again in a minute.",
		// The library already shows it. Loading 5,000 games again takes 50
		// requests, and a few platforms in a row would pass the rate limit.
		refetchLater: true,
		onSuccess,
	});
}

/** Adds a platform to many games, with a way back. */
export function useAddPlatform() {
	const undoing = useChangePlatform(() => toast.success("Undone"));

	return useChangePlatform((changed, { platform }) =>
		toast.success(
			`${platformLabel(platform)} added to ${changed.length} ${changed.length === 1 ? "game" : "games"}`,
			{
				action: {
					label: "Undo",
					onClick: () =>
						undoing.mutate({ platform, owned: false, gameIds: changed }),
				},
			},
		),
	);
}

export function useRemoveUserGame() {
	return useUserGamesMutation({
		mutationFn: (gameId: string) => removeUserGame({ data: { gameId } }),
		saved: (games, _, gameId) => games.filter(({ id }) => id !== gameId),
		errorMessage: "Couldn't remove that game. Try again in a minute.",
	});
}
