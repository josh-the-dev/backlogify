import type { UserGame } from "@backlogify/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setPlatform, updateUserGame } from "../server/user-games";
import {
	useAddPlatform,
	useStartReplay,
	useUpdateUserGameFinishDate,
	useUpdateUserGamePin,
	useUpdateUserGamePlatforms,
	useUpdateUserGameStatus,
	userGamesQueryOptions,
} from "./user-games";

vi.mock("@clerk/tanstack-react-start", () => ({
	useAuth: () => ({ userId: "user-1" }),
	useClerk: () => ({ user: { id: "user-1" } }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../server/user-games", () => ({
	setPlatform: vi.fn(),
	updateUserGame: vi.fn(),
}));

const JUNE = "2026-06-12T00:00:00.000Z";
const key = userGamesQueryOptions("user-1").queryKey;

const game = (values: Partial<UserGame> = {}): UserGame => ({
	id: "game-1",
	userId: "user-1",
	externalServiceId: "1",
	name: "Hades",
	coverUrl: null,
	boxArtUrl: null,
	hoursToBeat: null,
	status: "backlog",
	addedAt: "2026-01-01T00:00:00.000Z",
	finishedAt: null,
	previousFinishedAt: null,
	earlierFinishes: [],
	note: null,
	pinnedAt: null,
	platforms: [],
	...values,
});

describe("library updates", () => {
	let client: QueryClient;

	beforeEach(() => {
		vi.clearAllMocks();
		client = new QueryClient();
		// Still 31 December here, already 1 January in UTC
		vi.stubEnv("TZ", "America/Los_Angeles");
		vi.useFakeTimers({
			now: new Date("2027-01-01T03:00:00.000Z"),
			toFake: ["Date"],
		});
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllEnvs();
	});

	const render = <T,>(hook: () => T, games: UserGame[]) => {
		client.setQueryData(key, games);
		const wrapper = ({ children }: { children: ReactNode }) => (
			<QueryClientProvider client={client}>{children}</QueryClientProvider>
		);
		return renderHook(hook, { wrapper }).result;
	};
	const cached = () => client.getQueryData(key);
	/** Leaves the request hanging, so the cache shows only the optimistic update */
	const neverAnswer = () =>
		vi.mocked(updateUserGame).mockReturnValue(new Promise(() => {}) as never);

	it("stamps the user's own day when a game is finished", async () => {
		neverAnswer();
		const before = game({ pinnedAt: JUNE });
		const hook = render(useUpdateUserGameStatus, [before]);

		act(() => hook.current.mutate({ game: before, status: "played" }));

		await waitFor(() =>
			expect(updateUserGame).toHaveBeenCalledWith({
				data: { gameId: "game-1", status: "played", finishedAt: "2026-12-31" },
			}),
		);
		expect(cached()).toEqual([
			game({ status: "played", finishedAt: "2026-12-31T00:00:00.000Z" }),
		]);
	});

	it("shows platforms in the order the backend saves them", async () => {
		neverAnswer();
		const hook = render(useUpdateUserGamePlatforms, [game()]);

		act(() =>
			hook.current.mutate({ gameId: "game-1", platforms: ["switch", "pc"] }),
		);

		await waitFor(() =>
			expect(cached()).toEqual([game({ platforms: ["pc", "switch"] })]),
		);
	});

	it("adds a platform to many games, and undoes only what changed", async () => {
		const games = [
			game({ platforms: ["switch"] }),
			game({ id: "game-2", platforms: ["pc"] }),
			game({ id: "game-3" }),
		];
		vi.mocked(setPlatform).mockResolvedValue({ gameIds: ["game-1"] } as never);
		const hook = render(useAddPlatform, games);

		act(() =>
			hook.current.mutate({
				platform: "pc",
				owned: true,
				gameIds: ["game-1", "game-2"],
			}),
		);

		await waitFor(() =>
			expect(toast.success).toHaveBeenCalledWith(
				"PC added to 1 game",
				expect.anything(),
			),
		);
		expect(cached()).toEqual([
			game({ platforms: ["pc", "switch"] }),
			...games.slice(1),
		]);

		const options = vi.mocked(toast.success).mock.calls[0][1];
		const { onClick } = options?.action as unknown as { onClick: () => void };
		act(() => onClick());
		await waitFor(() => expect(cached()).toEqual(games));
		expect(setPlatform).toHaveBeenLastCalledWith({
			data: {
				userId: "user-1",
				platform: "pc",
				owned: false,
				gameIds: ["game-1"],
			},
		});
	});

	it("takes platforms back when the backend can't save them yet", async () => {
		vi.mocked(setPlatform).mockResolvedValue(null as never);
		const hook = render(useAddPlatform, [game()]);

		act(() =>
			hook.current.mutate({
				platform: "pc",
				owned: true,
				gameIds: ["game-1"],
			}),
		);

		await waitFor(() => expect(toast.error).toHaveBeenCalled());
		expect(cached()).toEqual([game()]);
	});

	it("keeps the finish date aside when a game leaves played", async () => {
		neverAnswer();
		const before = game({ status: "played", finishedAt: JUNE });
		const hook = render(useUpdateUserGameStatus, [before]);

		act(() => hook.current.mutate({ game: before, status: "playing" }));

		await waitFor(() =>
			expect(cached()).toEqual([
				game({ status: "playing", previousFinishedAt: JUNE }),
			]),
		);
	});

	it("brings a kept date back and offers to add today", async () => {
		const before = game({ previousFinishedAt: JUNE });
		const after = game({ status: "played", finishedAt: JUNE });
		vi.mocked(updateUserGame).mockResolvedValue(after);
		const hook = render(useUpdateUserGameStatus, [before]);

		act(() => hook.current.mutate({ game: before, status: "played" }));

		await waitFor(() => expect(toast.success).toHaveBeenCalled());
		expect(updateUserGame).toHaveBeenCalledWith({
			data: { gameId: "game-1", status: "played" },
		});
		const [message, options] = vi.mocked(toast.success).mock.calls[0];
		expect(message).toBe("Kept your finish date: 12 Jun 2026");

		const { action } = options as unknown as {
			action: { label: string; onClick: () => void };
		};
		expect(action.label).toBe("Finished it again");
		act(() => action.onClick());
		await waitFor(() =>
			expect(updateUserGame).toHaveBeenLastCalledWith({
				data: {
					gameId: "game-1",
					finishedAt: "2026-12-31",
					earlierFinishes: ["2026-06-12"],
				},
			}),
		);
	});

	it("starts a replay, and takes it back", async () => {
		const before = game({ status: "played", finishedAt: JUNE });
		const replaying = game({
			status: "playing",
			earlierFinishes: ["2026-06-12"],
		});
		vi.mocked(updateUserGame).mockResolvedValueOnce(replaying);
		const hook = render(useStartReplay, [before]);

		act(() => hook.current.mutate(before));

		await waitFor(() => expect(toast.success).toHaveBeenCalled());
		expect(updateUserGame).toHaveBeenCalledWith({
			data: { gameId: "game-1", replay: true },
		});
		expect(cached()).toEqual([replaying]);

		const options = vi.mocked(toast.success).mock.calls[0][1];
		const { onClick } = options?.action as unknown as { onClick: () => void };
		neverAnswer();
		act(() => onClick());
		await waitFor(() => expect(cached()).toEqual([before]));
		expect(updateUserGame).toHaveBeenLastCalledWith({
			data: { gameId: "game-1", replay: false },
		});
	});

	it("gives a replay its own finish date", async () => {
		neverAnswer();
		const before = game({
			status: "playing",
			earlierFinishes: ["2026-06-12"],
		});
		const hook = render(useUpdateUserGameStatus, [before]);

		act(() => hook.current.mutate({ game: before, status: "played" }));

		await waitFor(() =>
			expect(cached()).toEqual([
				{
					...before,
					status: "played",
					finishedAt: "2026-12-31T00:00:00.000Z",
				},
			]),
		);
	});

	it("says nothing about a kept date when the game isn't finished", async () => {
		const before = game({ previousFinishedAt: JUNE });
		vi.mocked(updateUserGame).mockResolvedValue({
			...before,
			status: "playing",
		});
		const hook = render(useUpdateUserGameStatus, [before]);

		act(() => hook.current.mutate({ game: before, status: "playing" }));

		await waitFor(() => expect(hook.current.isSuccess).toBe(true));
		expect(toast.success).not.toHaveBeenCalled();
	});

	it("takes the pin from the other games", async () => {
		neverAnswer();
		const hook = render(useUpdateUserGamePin, [
			game(),
			game({ id: "game-2", pinnedAt: JUNE }),
		]);

		act(() => hook.current.mutate({ gameId: "game-1", pinned: true }));

		await waitFor(() =>
			expect(cached()).toEqual([
				game({ pinnedAt: "2027-01-01T03:00:00.000Z" }),
				game({ id: "game-2" }),
			]),
		);
	});

	it("puts the old date back when saving a new one fails", async () => {
		vi.mocked(updateUserGame).mockRejectedValue(new Error("down"));
		const before = [game({ status: "played", finishedAt: JUNE })];
		const hook = render(useUpdateUserGameFinishDate, before);

		act(() =>
			hook.current.mutate({ gameId: "game-1", finishedAt: "2026-01-05" }),
		);

		await waitFor(() =>
			expect(toast.error).toHaveBeenCalledWith(
				"Couldn't save the date. Nothing was changed.",
			),
		);
		expect(cached()).toEqual(before);
	});
});
