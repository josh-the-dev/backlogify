import { toFinishDate, type YearGame } from "@backlogify/types";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	cardVersion,
	describeFinishes,
	isOverEverywhere,
	isReviewSeason,
	listYears,
	parseYear,
	summarizeYear,
	yearToReview,
} from "./year-in-review";

const game = (name: string, day: string): YearGame => ({
	externalServiceId: name,
	name,
	coverUrl: null,
	boxArtUrl: null,
	finishedAt: toFinishDate(day),
});
const names = (games: YearGame[]) => games.map(({ name }) => name);

describe("describeFinishes", () => {
	it.each([
		["One game finished", ["A"]],
		["Two games finished", ["A", "B"]],
		["3 games finished", ["A", "B", "C"]],
		["2 finishes, 1 game", ["A", "A"]],
		["3 finishes, 2 games", ["A", "B", "A"]],
	])("says %s", (text, finished) => {
		expect(
			describeFinishes(finished.map((name) => game(name, "2026-01-01"))),
		).toBe(text);
	});
});

describe("summarizeYear", () => {
	it("counts a game in each month it was finished", () => {
		const { games, stats } = summarizeYear(
			[
				game("Hades", "2026-09-01"),
				game("Doom", "2026-05-01"),
				game("Hades", "2026-02-01"),
			],
			2026,
		);

		expect(names(games)).toEqual(["Hades", "Doom", "Hades"]);
		expect(stats?.months).toEqual([0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
	});

	afterEach(() => vi.unstubAllEnvs());

	it.each(["Etc/GMT+12", "America/Los_Angeles", "UTC", "Pacific/Kiritimati"])(
		"counts the days at either end of the year in %s",
		(zone) => {
			vi.stubEnv("TZ", zone);
			const { games, stats } = summarizeYear(
				[
					game("New Year's Eve", "2026-12-31"),
					game("Too late", "2027-01-01"),
					game("New Year's Day", "2026-01-01"),
					game("Too early", "2025-12-31"),
					game("Summer", "2026-06-15"),
				],
				2026,
			);

			expect(names(games)).toEqual([
				"New Year's Day",
				"Summer",
				"New Year's Eve",
			]);
			expect(stats?.months).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1]);
		},
	);

	it("leaves out games without a finish date", () => {
		const undated = { ...game("Undated", "2026-01-01"), finishedAt: null };

		expect(summarizeYear([undated], 2026).games).toEqual([]);
	});

	it("says nothing about the year with fewer than three", () => {
		const two = [game("A", "2026-02-01"), game("B", "2026-02-02")];

		expect(summarizeYear([], 2026).stats).toBeNull();
		expect(summarizeYear(two, 2026).stats).toBeNull();
		expect(
			summarizeYear([...two, game("C", "2026-03-01")], 2026).stats,
		).toMatchObject({ busiestMonth: 1, first: two[0], last: { name: "C" } });
	});

	it("names no busiest month when months are level", () => {
		const level = ["2026-01-01", "2026-02-01", "2026-03-01", "2026-03-02"];
		const games = level.map((day) => game(day, day));

		expect(summarizeYear(games.slice(0, 3), 2026).stats?.busiestMonth).toBe(
			null,
		);
		expect(summarizeYear(games, 2026).stats?.busiestMonth).toBe(2);
		const two = [...games, game("x", "2026-02-02")];
		expect(summarizeYear(two, 2026).stats?.busiestMonth).toBe(null);
	});

	it("names no first or last game when several share the day", () => {
		const sameDay = ["A", "B", "C"].map((name) => game(name, "2026-05-01"));
		const { stats } = summarizeYear(
			[...sameDay, game("D", "2026-06-01")],
			2026,
		);

		expect(stats?.first).toBeNull();
		expect(stats?.last?.name).toBe("D");
	});
});

describe("years", () => {
	it("lists this one, the last and any with a finish, but none to come", () => {
		const days = ["2021-05-01", "2021-06-01", "2026-01-01", "2028-01-01"];

		expect(
			listYears(
				days.map((day) => game(day, day)),
				2027,
			),
		).toEqual([2027, 2026, 2021]);
		expect(listYears([{ finishedAt: null }], 2027)).toEqual([2027, 2026]);
	});

	it("looks back in January, and is brought up around New Year", () => {
		expect(yearToReview({ year: 2027, month: 0 })).toBe(2026);
		expect(yearToReview({ year: 2027, month: 1 })).toBe(2027);
		expect(yearToReview({ year: 2027, month: 11 })).toBe(2027);
		const season = Array.from({ length: 12 }, (_, month) => month).filter(
			(month) => isReviewSeason({ month }),
		);
		expect(season).toEqual([0, 11]);
	});

	it("is over once the last place on Earth says so", () => {
		expect(isOverEverywhere(2026, new Date("2027-01-01T11:59:59Z"))).toBe(
			false,
		);
		expect(isOverEverywhere(2026, new Date("2027-01-01T12:00:00Z"))).toBe(true);
	});

	it("starts with the first place on Earth", () => {
		expect(parseYear("2027", new Date("2026-12-31T09:59:59Z"))).toBeNull();
		expect(parseYear("2027", new Date("2026-12-31T10:00:00Z"))).toBe(2027);
	});

	it.each(["", "26", "1969", "2e3", "2026.0", " 2026", "02026", "soon"])(
		"refuses %j in the URL",
		(text) => expect(parseYear(text)).toBeNull(),
	);
});

it("gives a changed card a new version", () => {
	const games = [game("A", "2026-02-01")];
	const version = cardVersion(games, "ada", true);

	expect(cardVersion([...games], "ada", true)).toBe(version);
	expect(cardVersion(games, "bob", true)).not.toBe(version);
	expect(cardVersion(games, "ada", false)).not.toBe(version);
	expect(cardVersion([game("A", "2026-02-02")], "ada", true)).not.toBe(version);
});
