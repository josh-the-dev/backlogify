// @vitest-environment node
// Server rendering has no DOM, which jsdom would hide
import type { GameDetails } from "@backlogify/types";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { GameDetailsContent } from "./GameDetailsContent";

vi.mock("@clerk/tanstack-react-start", () => ({ Show: () => null }));
vi.mock("../AddToBacklogButton", () => ({ AddToBacklogButton: () => null }));
vi.mock("./GameExtras", () => ({ GameExtras: () => null }));
vi.mock("./GameNote", () => ({ GameNote: () => null }));
vi.mock("./PlayNextButton", () => ({ PlayNextButton: () => null }));

const game: GameDetails = {
	id: 3498,
	name: "Grand Theft Auto V",
	description: "<p>Los Santos is <strong>huge</strong>.</p>",
	releaseDate: "2013-09-17",
	coverUrl: null,
	boxArtUrl: null,
	hoursToBeat: null,
	genres: ["Action"],
	platforms: ["PC"],
};

describe("GameDetailsContent", () => {
	it("renders the game on the server", () => {
		const html = renderToString(
			<GameDetailsContent game={game} community={null} />,
		);

		expect(html).toContain("Grand Theft Auto V");
		expect(html).toContain("<p>Los Santos is <strong>huge</strong>.</p>");
	});

	// A server and browser in different time zones must agree on the text, or
	// React throws the server's HTML away
	it("shows the same release date in every time zone", () => {
		const timeZone = process.env.TZ;
		try {
			for (const tz of ["UTC", "America/Los_Angeles", "Asia/Tokyo"]) {
				process.env.TZ = tz;
				expect(
					renderToString(<GameDetailsContent game={game} community={null} />),
				).toContain("17 Sep 2013");
			}
		} finally {
			if (timeZone === undefined) delete process.env.TZ;
			else process.env.TZ = timeZone;
		}
	});
});
