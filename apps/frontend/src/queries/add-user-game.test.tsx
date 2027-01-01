import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { UserGame } from "@backlogify/types";
import { act, renderHook, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addUserGame, listUserGames } from "../server/user-games";
import { useAddUserGame, useUserGames } from "./user-games";

vi.mock("@clerk/tanstack-react-start", () => ({
	useAuth: () => ({ userId: "user-1" }),
	useClerk: () => ({ user: { id: "user-1" } }),
}));
vi.mock("sonner", () => ({
	toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));
vi.mock("../server/user-games", () => ({
	addUserGame: vi.fn(),
	listUserGames: vi.fn(),
}));

describe("useAddUserGame", () => {
	beforeEach(() => vi.clearAllMocks());

	const add = async (created: boolean) => {
		vi.mocked(addUserGame).mockResolvedValue({
			status: "saved",
			game: {} as never,
			created,
		});
		const { result } = renderHook(() => useAddUserGame(), {
			wrapper: ({ children }) => (
				<QueryClientProvider client={new QueryClient()}>
					{children}
				</QueryClientProvider>
			),
		});
		result.current.mutate({
			externalServiceId: "1",
			name: "Hades",
			status: "backlog",
		});
		await waitFor(() => expect(result.current.isSuccess).toBe(true));
	};

	it("says when a game was added", async () => {
		await add(true);

		expect(toast.success).toHaveBeenCalledWith("Hades added to your backlog");
		expect(toast.info).not.toHaveBeenCalled();
	});

	// The backend looks the name and cover up itself
	it("sends only the ID and status", async () => {
		await add(true);

		expect(addUserGame).toHaveBeenCalledWith({
			data: { externalServiceId: "1", status: "backlog" },
		});
	});

	it("says when the game was already in the library", async () => {
		await add(false);

		expect(toast.info).toHaveBeenCalledWith("Hades is already in your library");
		expect(toast.success).not.toHaveBeenCalled();
	});

	it.each([
		[
			"the game database didn't answer",
			() => Promise.resolve({ status: "unavailable" }),
			"Couldn't reach our game database. Try again in a minute.",
		],
		[
			"anything else went wrong",
			() => Promise.reject(new Error("down")),
			"Couldn't add that game. Try again in a minute.",
		],
	])("says so when %s", async (_, answer, message) => {
		vi.mocked(addUserGame).mockImplementation(answer as never);
		const { result } = renderHook(() => useAddUserGame(), {
			wrapper: ({ children }) => (
				<QueryClientProvider client={new QueryClient()}>
					{children}
				</QueryClientProvider>
			),
		});

		result.current.mutate({
			externalServiceId: "1",
			name: "Hades",
			status: "backlog",
		});

		await waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));
	});

	const deferred = () => {
		let resolve = (_: never) => {};
		let reject = (_: Error) => {};
		const promise = new Promise<never>((yes, no) => {
			resolve = yes;
			reject = no;
		});
		return { promise, resolve, reject };
	};

	describe("several at once", () => {
		const saved = (id: string) =>
			({ id: `saved-${id}`, externalServiceId: id, name: id }) as UserGame;
		const start = async () => {
			vi.mocked(listUserGames).mockResolvedValue([] as never);
			const client = new QueryClient();
			const { result } = renderHook(
				() => ({
					library: useUserGames(),
					first: useAddUserGame(),
					second: useAddUserGame(),
				}),
				{
					wrapper: ({ children }) => (
						<QueryClientProvider client={client}>
							{children}
						</QueryClientProvider>
					),
				},
			);
			await waitFor(() => expect(result.current.library.data).toEqual([]));

			// Each request is answered when the test says so
			const answers = [deferred(), deferred()];
			vi.mocked(addUserGame)
				.mockReturnValueOnce(answers[0].promise)
				.mockReturnValueOnce(answers[1].promise);
			for (const [hook, id] of [
				["first", "1"],
				["second", "2"],
			] as const) {
				act(() =>
					result.current[hook].mutate({
						externalServiceId: id,
						name: id,
						status: "backlog",
					}),
				);
				await waitFor(() => expect(result.current[hook].isPending).toBe(true));
			}
			const ids = () => result.current.library.data?.map((game) => game.id);
			await waitFor(() => expect(ids()).toEqual(["temp-1", "temp-2"]));
			return { result, answers, ids };
		};

		it("takes back only the one that failed", async () => {
			const { result, answers, ids } = await start();

			await act(async () => answers[0].reject(new Error("down")));

			await waitFor(() => expect(result.current.first.isError).toBe(true));
			expect(ids()).toEqual(["temp-2"]);
		});

		it("keeps the slow one on show while the quick one is saved", async () => {
			const { result, answers, ids } = await start();

			await act(async () =>
				answers[1].resolve({
					status: "saved",
					game: saved("2"),
					created: true,
				} as never),
			);
			await waitFor(() => expect(result.current.second.isSuccess).toBe(true));

			expect(ids()).toEqual(["temp-1", "saved-2"]);
			expect(listUserGames).toHaveBeenCalledTimes(1);

			vi.mocked(listUserGames).mockResolvedValue([
				saved("1"),
				saved("2"),
			] as never);
			await act(async () =>
				answers[0].resolve({
					status: "saved",
					game: saved("1"),
					created: true,
				} as never),
			);
			await waitFor(() => expect(ids()).toEqual(["saved-1", "saved-2"]));
			expect(listUserGames).toHaveBeenCalledTimes(2);
		});
	});
});
