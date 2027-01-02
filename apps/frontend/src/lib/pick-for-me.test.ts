import { MOODS, type UserGame } from "@backlogify/types";
import { describe, expect, it } from "vitest";
import {
	fitsPlatform,
	fitsTime,
	getCandidates,
	getMatches,
	getReasons,
	MOOD_OPTIONS,
	pickGame,
} from "./pick-for-me";

const game = (id: string, overrides: Partial<UserGame> = {}): UserGame => ({
	id,
	userId: "user-1",
	externalServiceId: `rawg-${id}`,
	name: id,
	coverUrl: null,
	boxArtUrl: null,
	hoursToBeat: null,
	status: "backlog",
	addedAt: "2026-01-01T00:00:00.000Z",
	finishedAt: null,
	previousFinishedAt: null,
	earlierFinishes: [],
	note: null,
	pinnedAt: null,
	platforms: [],
	...overrides,
});

const [a, b, c] = ["a", "b", "c"].map((id) => game(id));
const MOODS_BY_GAME = { "rawg-a": { scary: ["horror"] }, "rawg-b": {} };

it("offers every mood once", () => {
	expect(MOOD_OPTIONS.map(({ value }) => value).sort()).toEqual(
		[...MOODS].sort(),
	);
});

it("picks from the backlog, but never the game already up next", () => {
	const pinned = game("pinned", { pinnedAt: "2026-01-01T00:00:00.000Z" });
	const others = (["playing", "paused", "played", "abandoned"] as const).map(
		(status) => game(status, { status }),
	);
	expect(getCandidates([a, pinned, ...others])).toEqual([a]);
});

describe("matching", () => {
	it("needs a reason for a mood, and none for a surprise", () => {
		expect(getMatches([a, b, c], "scary", MOODS_BY_GAME)).toEqual([a]);
		expect(getReasons(a, "scary", MOODS_BY_GAME)).toEqual(["horror"]);
		expect(getMatches([a, b, c], "any", MOODS_BY_GAME)).toEqual([a, b, c]);
		expect(getReasons(a, "any", MOODS_BY_GAME)).toEqual([]);
	});

	it("can surprise before the moods are known", () => {
		expect(getMatches([a, b], "any")).toEqual([a, b]);
		expect(getMatches([a, b], "scary")).toEqual([]);
	});
});

it("leaves out games without a time only when there is a limit", () => {
	const unknown = game("unknown");
	const short = game("short", { hoursToBeat: 0 });
	const exact = game("exact", { hoursToBeat: 10 });
	const long = game("long", { hoursToBeat: 11 });
	const games = [unknown, short, exact, long];
	expect(games.filter((g) => fitsTime(g, null))).toEqual(games);
	expect(games.filter((g) => fitsTime(g, 10))).toEqual([short, exact]);
});

describe("picking", () => {
	const first = () => 0;
	const last = () => 0.999;

	it("can pick any match", () => {
		expect(pickGame([a, b, c], [], first)).toBe(a);
		expect(pickGame([a, b, c], [], last)).toBe(c);
	});

	it("shows every match before any again", () => {
		expect(pickGame([a, b, c], ["a", "c"], first)).toBe(b);
	});

	it("never repeats the last one while there is another", () => {
		expect(pickGame([a, b], ["b", "a"], first)).toBe(b);
		expect(pickGame([a, b], ["a", "b"], last)).toBe(a);
		expect(pickGame([a], ["a"], first)).toBe(a);
	});

	it("has nothing to show without matches", () => {
		expect(pickGame([], ["a"], first)).toBeNull();
	});
});

it("leaves out games without the platform only when there is one", () => {
	const onSwitch = game("a", { platforms: ["pc", "switch"] });
	const unset = game("b");
	const old = game("c", { platforms: undefined });
	const games = [onSwitch, unset, old];

	expect(games.filter((g) => fitsPlatform(g, null))).toEqual(games);
	expect(games.filter((g) => fitsPlatform(g, "switch"))).toEqual([onSwitch]);
});
