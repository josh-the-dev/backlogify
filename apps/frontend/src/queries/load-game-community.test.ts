// @vitest-environment node
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getGameCommunity } from "../server/games";
import { gameCommunityQueryOptions, loadGameCommunity } from "./games";

vi.mock("../server/games", () => ({
	getGameCommunity: vi.fn(),
	getGameDetails: vi.fn(),
	getGameExtras: vi.fn(),
	getPopularGames: vi.fn(),
	searchGames: vi.fn(),
}));

const community = {
	people: 5,
	statuses: { backlog: 5, playing: 0, paused: 0, played: 0, abandoned: 0 },
};

describe("loadGameCommunity", () => {
	const queryClient = new QueryClient();
	beforeEach(() => queryClient.clear());

	it("loads a game's counts", async () => {
		vi.mocked(getGameCommunity).mockResolvedValue(community);

		expect(await loadGameCommunity(queryClient, "1")).toEqual(community);
	});

	// null, unlike a count of 0, must not take the page out of search results
	it("returns null when the counts can't be loaded", async () => {
		vi.mocked(getGameCommunity).mockRejectedValue(new Error("down"));

		expect(await loadGameCommunity(queryClient, "1")).toBeNull();
		const { queryKey } = gameCommunityQueryOptions("1");
		expect(queryClient.getQueryState(queryKey)).toBeUndefined();
	});
});
