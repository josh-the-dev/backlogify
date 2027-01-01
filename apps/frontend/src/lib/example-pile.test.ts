import { describe, expect, it } from "vitest";
import {
	caseHeight,
	EXAMPLE_GAMES,
	FIRST_PICK,
	stackPile,
	toExampleGame,
	totalHours,
	type ExamplePile,
} from "./example-pile";

const HOURS = [10, 17, 37, 51, 90, 124];
const details: ExamplePile = Object.fromEntries(
	EXAMPLE_GAMES.map(({ id }, i) => [
		id,
		{ coverUrl: "cover.jpg", boxArtUrl: null, hoursToBeat: HOURS[i] },
	]),
);

describe("the example pile", () => {
	it("starts with a game that is in it", () => {
		expect(EXAMPLE_GAMES.map(({ id }) => id)).toContain(FIRST_PICK);
	});

	it("adds up to the nearest ten hours", () => {
		expect(totalHours(stackPile(details))).toBe(330);
	});

	it("is thicker for longer games, within reason", () => {
		const heights = HOURS.map(caseHeight);
		expect(heights).toEqual([...heights].sort((a, b) => a - b));
		expect(caseHeight(0)).toBe(30);
		expect(caseHeight(5000)).toBe(caseHeight(200));
	});

	it("leaves every time out if one is missing", () => {
		const { [FIRST_PICK]: _, ...rest } = details;
		const untimed = { ...details[FIRST_PICK]!, hoursToBeat: null };
		for (const pile of [{}, rest, { ...rest, [FIRST_PICK]: untimed }]) {
			const games = stackPile(pile);
			expect(games).toHaveLength(6);
			expect(games.every((game) => game.hoursToBeat === null)).toBe(true);
			expect(totalHours(games)).toBeNull();
		}
	});

	it("shows no game without a cover", () => {
		expect(toExampleGame(details, "28", "backlog")?.coverUrl).toBe("cover.jpg");
		expect(toExampleGame({}, "28", "backlog")).toBeNull();
	});
});
