import { toFinishDate, type UserGame } from "@backlogify/types";
import { describe, expect, it } from "vitest";
import {
	canReplay,
	getFinishes,
	toDatedFinishes,
	toFinishUpdate,
} from "./replays";

const played = (day: string | null, earlierFinishes?: (string | null)[]) =>
	({
		externalServiceId: "1",
		name: "Hades",
		status: "played",
		finishedAt: day && toFinishDate(day),
		previousFinishedAt: null,
		earlierFinishes,
	}) as UserGame;
const replaying = (...earlierFinishes: (string | null)[]) => ({
	...played(null, earlierFinishes),
	status: "playing" as const,
});

describe("getFinishes", () => {
	it("lists every finish, oldest first", () => {
		expect(getFinishes(played("2026-06-12", [null, "2020-01-02"]))).toEqual([
			null,
			"2020-01-02",
			"2026-06-12",
		]);
		expect(getFinishes(played(null, []))).toEqual([null]);
		expect(getFinishes(replaying("2020-01-02"))).toEqual(["2020-01-02"]);
	});

	it("leaves out a date kept aside", () => {
		const moved = {
			...replaying(),
			previousFinishedAt: toFinishDate("2026-06-12"),
		};
		expect(getFinishes(moved)).toEqual([]);
	});

	it("copes with a backend that doesn't know replays", () => {
		const old = played("2026-06-12");
		expect(canReplay(old)).toBe(false);
		expect(getFinishes(old)).toEqual(["2026-06-12"]);
		expect(toFinishUpdate(old, ["2026-01-05"])).toEqual({
			finishedAt: "2026-01-05",
		});
	});
});

it("gives each dated finish an entry, with the game to change", () => {
	const twice = played("2026-06-12", [null, "2026-01-02"]);

	expect(
		toDatedFinishes([twice]).map(({ finishedAt, game }) => [finishedAt, game]),
	).toEqual([
		["2026-01-02T00:00:00.000Z", twice],
		["2026-06-12T00:00:00.000Z", twice],
	]);
});

describe("toFinishUpdate", () => {
	it("makes the latest day the finish date, in whatever order they come", () => {
		expect(
			toFinishUpdate(played("2026-06-12", []), [
				"2026-06-12",
				null,
				"2019-08-03",
			]),
		).toEqual({
			finishedAt: "2026-06-12",
			earlierFinishes: [null, "2019-08-03"],
		});
	});

	it("can take the earlier ones away", () => {
		expect(
			toFinishUpdate(played("2026-06-12", ["2020-01-02"]), ["2026-06-12"]),
		).toEqual({ finishedAt: "2026-06-12", earlierFinishes: [] });
	});

	it("leaves the finish date alone during a replay, as there is none", () => {
		expect(toFinishUpdate(replaying("2020-01-02"), ["2020-01-03"])).toEqual({
			earlierFinishes: ["2020-01-03"],
		});
	});
});
