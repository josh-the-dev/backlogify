import type { GameStatus, UserGame } from "@backlogify/types";
import { describe, expect, it } from "vitest";
import {
	describeBacklogHours,
	formatHours,
	formatShortHours,
	getHoursLeft,
} from "./time-to-beat";

const game = (
	hoursToBeat: number | null,
	status: GameStatus = "backlog",
): UserGame => ({
	id: "id",
	userId: "user-1",
	externalServiceId: "1",
	name: "Hades",
	coverUrl: null,
	boxArtUrl: null,
	hoursToBeat,
	status,
	addedAt: "2026-01-01T00:00:00.000Z",
	finishedAt: null,
	previousFinishedAt: null,
	earlierFinishes: [],
	note: null,
	pinnedAt: null,
	platforms: [],
});

it("writes hours out, and short", () => {
	expect([0, 1, 37].map(formatHours)).toEqual([
		"Under an hour",
		"About 1 hour",
		"About 37 hours",
	]);
	expect([0, 1, 37].map(formatShortHours)).toEqual(["<1h", "1h", "37h"]);
});

it("is for games that aren't finished", () => {
	expect(getHoursLeft(game(0))).toBe(0);
	expect(getHoursLeft(game(5, "playing"))).toBe(5);
	expect(getHoursLeft(game(5, "paused"))).toBe(5);
	expect(getHoursLeft(game(5, "played"))).toBeNull();
	expect(getHoursLeft(game(5, "abandoned"))).toBeNull();
	expect(getHoursLeft(game(null))).toBeNull();
});

describe("the backlog's total", () => {
	it("says how many games it counts, and doesn't guess the rest", () => {
		expect(
			describeBacklogHours([game(10), game(20), game(null), game(null)]),
		).toBe(
			"About 30 hours in your backlog, counting 2 of 4 games. The rest have no known time.",
		);
		expect(describeBacklogHours([game(10), game(null)])).toBe(
			"About 10 hours in your backlog, counting 1 of 2 games. The other one has no known time.",
		);
	});

	it("is a plain total when every game has a time", () => {
		expect(describeBacklogHours([game(10), game(0)])).toBe(
			"About 10 hours in your backlog.",
		);
		expect(describeBacklogHours([game(0)])).toBe(
			"Under an hour in your backlog.",
		);
	});

	it("only counts the backlog", () => {
		const others = (["playing", "paused", "played", "abandoned"] as const).map(
			(status) => game(50, status),
		);
		expect(describeBacklogHours([game(10), ...others])).toBe(
			"About 10 hours in your backlog.",
		);
	});

	it("says nothing without any times", () => {
		expect(describeBacklogHours([])).toBeNull();
		expect(describeBacklogHours([game(null), game(5, "played")])).toBeNull();
	});

	it("rounds large totals", () => {
		expect(describeBacklogHours([game(99)])).toContain("About 99 hours");
		const many = Array.from({ length: 11 }, () => game(113));
		expect(describeBacklogHours(many)).toBe(
			"About 1,240 hours in your backlog.",
		);
	});
});
