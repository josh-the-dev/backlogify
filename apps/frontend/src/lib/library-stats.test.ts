import type { PublicGame } from "@backlogify/types";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computeLibraryStats } from "./library-stats";

const YEAR = 2026;

function game(overrides: Partial<PublicGame>): PublicGame {
	return {
		id: "id",
		externalServiceId: "ext-1",
		name: "Some Game",
		coverUrl: null,
		boxArtUrl: null,
		status: "backlog",
		addedAt: "2026-01-01T00:00:00.000Z",
		finishedAt: null,
		pinnedAt: null,
		...overrides,
	};
}

describe("computeLibraryStats", () => {
	afterEach(() => vi.unstubAllEnvs());

	it("returns zeros and no oldest entry for an empty library", () => {
		const stats = computeLibraryStats([], YEAR);

		expect(stats).toEqual({
			total: 0,
			played: 0,
			completionRate: 0,
			finishedThisYear: 0,
			hasRepeats: false,
			oldestBacklog: null,
		});
	});

	it("computes completion rate as a rounded whole percent", () => {
		const stats = computeLibraryStats(
			[
				game({ status: "played" }),
				game({ status: "backlog" }),
				game({ status: "abandoned" }),
			],
			YEAR,
		);

		expect(stats.total).toBe(3);
		expect(stats.played).toBe(1);
		expect(stats.completionRate).toBe(33);
	});

	it("counts only games finished in the current year", () => {
		const stats = computeLibraryStats(
			[
				game({
					status: "played",
					finishedAt: "2026-02-10T00:00:00.000Z",
				}),
				game({
					status: "played",
					finishedAt: "2025-12-31T00:00:00.000Z",
				}),
				game({ status: "backlog", finishedAt: null }),
			],
			YEAR,
		);

		expect(stats.finishedThisYear).toBe(1);
	});

	it.each(["America/Los_Angeles", "UTC", "Pacific/Kiritimati"])(
		"counts New Year's finishes in the right year in %s",
		(zone) => {
			vi.stubEnv("TZ", zone);
			const finished = (finishedAt: string) =>
				game({ status: "played", finishedAt });

			const stats = computeLibraryStats(
				[
					finished("2025-12-31T00:00:00.000Z"),
					finished("2026-01-01T00:00:00.000Z"),
					finished("2026-12-31T00:00:00.000Z"),
				],
				YEAR,
			);

			expect(stats.finishedThisYear).toBe(2);
		},
	);

	it("ignores a finish date on a game that isn't played", () => {
		const stats = computeLibraryStats(
			[game({ status: "playing", finishedAt: "2026-02-10T00:00:00.000Z" })],
			YEAR,
		);

		expect(stats.finishedThisYear).toBe(0);
	});

	it("counts a replayed game once, and each of its finishes", () => {
		const replaying = {
			...game({ status: "playing" }),
			earlierFinishes: ["2026-01-02", "2026-03-04", null, "2025-05-06"],
		};
		const stats = computeLibraryStats([replaying, game({})], YEAR);

		expect(stats).toMatchObject({
			played: 1,
			completionRate: 50,
			finishedThisYear: 2,
			hasRepeats: true,
		});
	});

	it("finds the oldest backlog entry, ignoring other statuses", () => {
		const stats = computeLibraryStats(
			[
				game({
					name: "Newer Backlog",
					addedAt: "2026-03-01T00:00:00.000Z",
				}),
				game({
					name: "Oldest Backlog",
					addedAt: "2025-04-15T00:00:00.000Z",
				}),
				game({
					name: "Ancient But Playing",
					status: "playing",
					addedAt: "2024-01-01T00:00:00.000Z",
				}),
			],
			YEAR,
		);

		expect(stats.oldestBacklog?.name).toBe("Oldest Backlog");
		expect(stats.oldestBacklog?.addedAt).toEqual(new Date("2025-04-15"));
	});

	it("returns no oldest entry when nothing is in the backlog", () => {
		const stats = computeLibraryStats(
			[game({ status: "playing" }), game({ status: "played" })],
			YEAR,
		);

		expect(stats.oldestBacklog).toBeNull();
	});

	it("handles date fields in their ISO string wire format", () => {
		const stats = computeLibraryStats(
			[
				game({
					status: "played",
					addedAt: "2025-04-15T00:00:00.000Z",
					finishedAt: "2026-02-10T00:00:00.000Z",
				}),
				game({
					addedAt: "2024-11-02T00:00:00.000Z",
				}),
			],
			YEAR,
		);

		expect(stats.finishedThisYear).toBe(1);
		expect(stats.oldestBacklog?.addedAt).toEqual(
			new Date("2024-11-02T00:00:00.000Z"),
		);
	});
});
