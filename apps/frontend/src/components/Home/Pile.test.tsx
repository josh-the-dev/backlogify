import { EXAMPLE_GAMES, type PileGame } from "@/lib/example-pile";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Pile } from "./Pile";

const HOURS = [10, 17, 37, 51, 90, 124];
const timed: PileGame[] = EXAMPLE_GAMES.map((game, i) => ({
	...game,
	hoursToBeat: HOURS[i],
}));
const press = (name: string) =>
	fireEvent.click(screen.getByRole("button", { name }));
const page = () => document.body.textContent;

describe("Pile", () => {
	it("opens with a game picked", () => {
		render(<Pile games={timed} />);
		expect(page()).toContain("Hollow Knight. About 37 hours");
		expect(page()).toContain("about 330 hours deep");
	});

	it("picks only games that fit, and never the same one twice running", () => {
		render(<Pile games={timed} />);
		press("Up to 25h");
		expect(page()).toContain("2 games fit. Press Pick for me.");

		const picks = Array.from({ length: 6 }, () => {
			press("Pick for me");
			return /(Portal 2|007 First Light)\. About/.exec(page() ?? "")?.[1];
		});
		expect(picks).not.toContain(undefined);
		picks.slice(1).forEach((pick, i) => expect(pick).not.toBe(picks[i]));
	});

	it("keeps the picked game if it still fits", () => {
		render(<Pile games={timed} />);
		press("Up to 50h");
		expect(page()).toContain("Hollow Knight. About 37 hours");
	});

	it("says nothing about hours without them", () => {
		render(<Pile games={timed.map((g) => ({ ...g, hoursToBeat: null }))} />);
		expect(screen.getAllByRole("button")).toHaveLength(1);
		press("Pick for me");
		expect(page()).not.toMatch(/hours|IGDB/);
	});
});
