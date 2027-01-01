import type { UserGame } from "@backlogify/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { updateUserGame } from "../server/user-games";
import {
	useUpdateUserGameFinishDate,
	useUpdateUserGamePin,
	useUpdateUserGameStatus,
	userGamesQueryOptions,
} from "./user-games";

vi.mock("@clerk/tanstack-react-start", () => ({
	useAuth: () => ({ userId: "user-1" }),
	useClerk: () => ({ user: { id: "user-1" } }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../server/user-games", () => ({ updateUserGame: vi.fn() }));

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
	note: null,
	pinnedAt: null,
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

	it("brings a kept date back and offers today instead", async () => {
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
		expect(action.label).toBe("Use today");
		act(() => action.onClick());
		await waitFor(() =>
			expect(updateUserGame).toHaveBeenLastCalledWith({
				data: { gameId: "game-1", finishedAt: "2026-12-31" },
			}),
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
			expect(toast.error).toHaveBeenCalledWith("Failed to save finish date"),
		);
		expect(cached()).toEqual(before);
	});
});
