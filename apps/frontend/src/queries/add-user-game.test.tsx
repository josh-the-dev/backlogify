import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addUserGame } from "../server/user-games";
import { useAddUserGame } from "./user-games";

vi.mock("@clerk/tanstack-react-start", () => ({
	useAuth: () => ({ userId: "user-1" }),
}));
vi.mock("sonner", () => ({
	toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));
vi.mock("../server/user-games", () => ({ addUserGame: vi.fn() }));

describe("useAddUserGame", () => {
	beforeEach(() => vi.clearAllMocks());

	const add = async (created: boolean) => {
		vi.mocked(addUserGame).mockResolvedValue({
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

	it("says when the game was already in the library", async () => {
		await add(false);

		expect(toast.info).toHaveBeenCalledWith("Hades is already in your library");
		expect(toast.success).not.toHaveBeenCalled();
	});
});
