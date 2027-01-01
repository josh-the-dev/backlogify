import type { GameSearchResult } from "@backlogify/types";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addRecentlyViewed, useRecentlyViewed } from "./recently-viewed";

const auth = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@clerk/tanstack-react-start", () => ({ useAuth: () => auth }));

const game = (id: number): GameSearchResult => ({
	id,
	name: `Game ${id}`,
	coverUrl: null,
	boxArtUrl: null,
	releaseDate: null,
	metacritic: null,
});
const become = (userId: string | null) => {
	auth.userId = userId;
	window.Clerk = { loaded: true, user: userId ? { id: userId } : null };
};

describe("recently viewed games", () => {
	beforeEach(() => {
		window.localStorage.clear();
		become(null);
	});

	it("keeps a list for each person and one for signed-out visitors", () => {
		const { result, rerender } = renderHook(() => useRecentlyViewed());
		const viewed = () => result.current.map(({ id }) => id);

		for (const [person, id] of [
			[null, 1],
			["ada", 2],
			["bob", 3],
		] as const) {
			become(person);
			rerender();
			expect(viewed()).toEqual([]);
			act(() => addRecentlyViewed(game(id)));
			expect(viewed()).toEqual([id]);
		}

		become("ada");
		rerender();
		expect(viewed()).toEqual([2]);
	});

	it("records nothing until it knows who is signed in", () => {
		window.Clerk = { loaded: false };

		addRecentlyViewed(game(1));

		expect(window.localStorage).toHaveLength(0);
	});

	it("drops the list that everyone used to share", () => {
		const shared = "backlogify:recently-viewed";
		window.localStorage.setItem(shared, JSON.stringify([game(9)]));

		const { result } = renderHook(() => useRecentlyViewed());
		act(() => addRecentlyViewed(game(1)));

		expect(result.current).toEqual([game(1)]);
		expect(window.localStorage.getItem(shared)).toBeNull();
	});
});
