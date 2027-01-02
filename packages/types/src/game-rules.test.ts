import { describe, expect, it } from "vitest";
import {
	applyGameUpdate,
	GameRuleError,
	NEW_GAME,
	type GameProgress,
} from "./game-rules";
import { GAME_STATUSES } from "./index";

const NOW = new Date("2026-12-31T18:30:00.000Z");
const TODAY = "2026-12-31T00:00:00.000Z";
const JUNE = "2026-06-12T00:00:00.000Z";
const PINNED = "2026-05-01T09:15:00.000Z";

const game = (values: Partial<GameProgress> = {}): GameProgress => ({
	...NEW_GAME,
	...values,
});
const played = game({ status: "played", finishedAt: JUNE });

describe("applyGameUpdate", () => {
	it("changes nothing for an empty update", () => {
		for (const before of [game({ note: "Hi", pinnedAt: PINNED }), played]) {
			expect(applyGameUpdate(before, {}, NOW)).toEqual(before);
		}
	});

	it("leaves the game it was given alone", () => {
		const before = Object.freeze(game({ pinnedAt: PINNED }));

		applyGameUpdate(before, { status: "played", note: "Done" }, NOW);

		expect(before).toEqual(game({ pinnedAt: PINNED }));
	});

	it("sets and clears the note", () => {
		const noted = applyGameUpdate(played, { note: "Loved it" }, NOW);

		expect(noted).toEqual({ ...played, note: "Loved it" });
		expect(applyGameUpdate(noted, { note: null }, NOW)).toEqual(played);
	});

	it("saves each platform once, in order, and clears them", () => {
		const owned = applyGameUpdate(
			played,
			{ platforms: ["switch", "pc", "switch"] },
			NOW,
		);

		expect(owned).toEqual({ ...played, platforms: ["pc", "switch"] });
		expect(applyGameUpdate(owned, { platforms: [] }, NOW)).toEqual(played);
	});

	it.each(GAME_STATUSES)("keeps platforms when moving to %s", (status) => {
		const before = game({ platforms: ["ps5"] });
		expect(applyGameUpdate(before, { status }, NOW).platforms).toEqual(["ps5"]);
	});

	describe("pin", () => {
		it.each(["backlog", "playing"] as const)("pins a %s game", (status) => {
			expect(
				applyGameUpdate(game({ status }), { pinned: true }, NOW).pinnedAt,
			).toBe(NOW.toISOString());
		});

		it.each(["paused", "played", "abandoned"] as const)(
			"refuses to pin a %s game",
			(status) => {
				expect(() =>
					applyGameUpdate(game({ status }), { pinned: true }, NOW),
				).toThrow(GameRuleError);
				expect(() =>
					applyGameUpdate(game(), { status, pinned: true }, NOW),
				).toThrow(GameRuleError);
			},
		);

		it("can bring a game back and pin it in one update", () => {
			const after = applyGameUpdate(
				played,
				{ status: "playing", pinned: true },
				NOW,
			);

			expect(after.pinnedAt).toBe(NOW.toISOString());
		});

		it.each(["paused", "played", "abandoned"] as const)(
			"is freed by %s",
			(status) => {
				expect(
					applyGameUpdate(game({ pinnedAt: PINNED }), { status }, NOW).pinnedAt,
				).toBeNull();
			},
		);

		it("survives moving between backlog and playing", () => {
			expect(
				applyGameUpdate(game({ pinnedAt: PINNED }), { status: "playing" }, NOW)
					.pinnedAt,
			).toBe(PINNED);
		});

		it("keeps its time when pinned again, and can be cleared", () => {
			const pinned = game({ pinnedAt: PINNED });

			expect(applyGameUpdate(pinned, { pinned: true }, NOW)).toEqual(pinned);
			expect(applyGameUpdate(pinned, { pinned: false }, NOW)).toEqual(game());
			expect(applyGameUpdate(played, { pinned: false }, NOW)).toEqual(played);
		});
	});

	describe("finish date", () => {
		it("is today when a game is finished", () => {
			expect(applyGameUpdate(game(), { status: "played" }, NOW)).toEqual(
				game({ status: "played", finishedAt: TODAY }),
			);
		});

		it.each([
			["2026-06-12"],
			["2026-06-12T23:30:00-08:00"],
			["2026-06-12T00:30:00+14:00"],
		])("takes the day from %s as written", (finishedAt) => {
			expect(
				applyGameUpdate(game(), { status: "played", finishedAt }, NOW)
					.finishedAt,
			).toBe(JUNE);
			expect(applyGameUpdate(played, { finishedAt }, NOW).finishedAt).toBe(
				JUNE,
			);
		});

		it("stays put when a played game is set to played", () => {
			expect(applyGameUpdate(played, { status: "played" }, NOW)).toEqual(
				played,
			);
		});

		it("can be cleared, and stays cleared", () => {
			const cleared = applyGameUpdate(played, { finishedAt: null }, NOW);

			expect(cleared).toEqual(game({ status: "played" }));
			expect(applyGameUpdate(cleared, { status: "played" }, NOW)).toEqual(
				cleared,
			);
		});

		it.each(["backlog", "playing", "paused", "abandoned"] as const)(
			"is refused on a %s game",
			(status) => {
				expect(() =>
					applyGameUpdate(game({ status }), { finishedAt: "2026-06-12" }, NOW),
				).toThrow(GameRuleError);
				expect(() =>
					applyGameUpdate(played, { status, finishedAt: "2026-06-12" }, NOW),
				).toThrow(GameRuleError);
			},
		);

		it.each(["backlog", "playing", "paused", "abandoned"] as const)(
			"is kept aside by %s and comes back",
			(status) => {
				const moved = applyGameUpdate(played, { status }, NOW);

				expect(moved).toEqual(game({ status, previousFinishedAt: JUNE }));
				expect(applyGameUpdate(moved, { status: "played" }, NOW)).toEqual(
					played,
				);
			},
		);

		it("survives several moves before coming back", () => {
			let current = played;
			for (const status of ["abandoned", "backlog", "playing"] as const) {
				current = applyGameUpdate(current, { status }, NOW);
			}

			expect(applyGameUpdate(current, { status: "played" }, NOW)).toEqual(
				played,
			);
		});

		it("gives way to a date sent along", () => {
			const moved = applyGameUpdate(played, { status: "playing" }, NOW);

			expect(
				applyGameUpdate(
					moved,
					{ status: "played", finishedAt: "2026-12-31" },
					NOW,
				),
			).toEqual(game({ status: "played", finishedAt: TODAY }));
		});
	});

	// The database has check constraints for these, so breaking one is a 500
	it("never breaks a database constraint", () => {
		const starts = GAME_STATUSES.map((status) =>
			applyGameUpdate(game({ pinnedAt: PINNED }), { status }, NOW),
		);
		const updates = [undefined, ...GAME_STATUSES].flatMap((status) =>
			[undefined, true, false].flatMap((pinned) =>
				[undefined, null, "2026-06-12"].map((finishedAt) => ({
					status,
					pinned,
					finishedAt,
				})),
			),
		);

		for (const start of starts) {
			for (const update of updates) {
				let after: GameProgress;
				try {
					after = applyGameUpdate(start, update, NOW);
				} catch (error) {
					expect(error).toBeInstanceOf(GameRuleError);
					continue;
				}
				if (after.pinnedAt) {
					expect(["backlog", "playing"]).toContain(after.status);
				}
				if (after.finishedAt) expect(after.status).toBe("played");
			}
		}
	});
});
