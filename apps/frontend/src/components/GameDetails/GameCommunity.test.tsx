// @vitest-environment node
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GameCommunity } from "./GameCommunity";

const none = { backlog: 0, playing: 0, paused: 0, played: 0, abandoned: 0 };

describe("GameCommunity", () => {
	it("shows the total and each status with enough people", () => {
		const html = renderToString(
			<GameCommunity
				community={{
					people: 20,
					statuses: { ...none, backlog: 10, played: 5 },
				}}
			/>,
		);

		expect(html).toContain("20+ people have this game");
		expect(html).toContain("10+ queued");
		expect(html).toContain("5+ finished");
	});

	// 0 means too few people to say, and saying so would give something away
	it("says nothing about statuses with too few people", () => {
		const html = renderToString(
			<GameCommunity community={{ people: 5, statuses: none }} />,
		);

		expect(html).toContain("5+ people have this game");
		expect(html).not.toMatch(/queued|playing|paused|finished|abandoned/);
	});

	it("copes with a backend that doesn't know Paused yet", () => {
		const { paused: _, ...old } = none;
		const statuses = { ...old, backlog: 5 } as typeof none;
		const html = renderToString(
			<GameCommunity community={{ people: 5, statuses }} />,
		);

		expect(html).toContain("5+ queued");
		expect(html).not.toContain("paused");
	});
});
