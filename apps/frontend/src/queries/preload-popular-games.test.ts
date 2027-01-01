// @vitest-environment node
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPopularGames } from "../server/games";
import { popularGamesQueryOptions, preloadPopularGames } from "./games";

vi.mock("../server/games", () => ({
	getGameDetails: vi.fn(),
	getGameExtras: vi.fn(),
	getPopularGames: vi.fn(),
	searchGames: vi.fn(),
}));

const { queryKey } = popularGamesQueryOptions();
const game = {
	id: 1,
	name: "Doom",
	coverUrl: null,
	boxArtUrl: null,
	releaseDate: null,
	metacritic: null,
};

describe("preloadPopularGames on the server", () => {
	const queryClient = new QueryClient();

	beforeEach(() => {
		vi.useFakeTimers();
		queryClient.clear();
	});
	afterEach(() => vi.useRealTimers());

	it("waits for the games, so they are in the HTML", async () => {
		vi.mocked(getPopularGames).mockResolvedValue([game]);

		await preloadPopularGames(queryClient);

		expect(queryClient.getQueryData(queryKey)?.pages).toEqual([[game]]);
	});

	// The browser then loads them itself, rather than getting a failed query
	it("leaves nothing behind when the backend is down", async () => {
		vi.mocked(getPopularGames).mockRejectedValue(new Error("503"));

		await preloadPopularGames(queryClient);

		expect(queryClient.getQueryCache().getAll()).toEqual([]);
	});

	it("doesn't hold up the page when the backend is slow", async () => {
		vi.mocked(getPopularGames).mockReturnValue(new Promise(() => {}));

		const preload = preloadPopularGames(queryClient);
		await vi.advanceTimersByTimeAsync(3000);
		await preload;

		expect(queryClient.getQueryCache().getAll()).toEqual([]);
	});
});
