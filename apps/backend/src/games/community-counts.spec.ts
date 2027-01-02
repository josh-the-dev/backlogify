import { summarize } from "./community-counts";

describe("summarize", () => {
	it("leaves out games with fewer than 5 people", () => {
		expect(
			summarize([
				{ id: "1", status: "backlog", people: 4 },
				{ id: "2", status: "backlog", people: 5 },
			]),
		).toEqual({
			"2": {
				people: 5,
				statuses: {
					backlog: 5,
					playing: 0,
					paused: 0,
					played: 0,
					abandoned: 0,
				},
			},
		});
	});

	it("counts a game's people across statuses, hiding small ones", () => {
		const { "1": game } = summarize([
			{ id: "1", status: "backlog", people: 4 },
			{ id: "1", status: "abandoned", people: 1 },
		]);

		expect(game).toEqual({
			people: 5,
			statuses: { backlog: 0, playing: 0, paused: 0, played: 0, abandoned: 0 },
		});
	});

	// Exact numbers would let anyone subtract their way to a hidden status:
	// 11 people, 10 of them queued, leaves one who abandoned it
	it("rounds every number down to a multiple of 5", () => {
		const { "1": game } = summarize([
			{ id: "1", status: "backlog", people: 14 },
			{ id: "1", status: "played", people: 9 },
			{ id: "1", status: "abandoned", people: 1 },
		]);

		expect(game).toEqual({
			people: 20,
			statuses: { backlog: 10, playing: 0, paused: 0, played: 5, abandoned: 0 },
		});
	});
});
