// @vitest-environment node
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GameDetailsContent } from "./GameDetails/GameDetailsContent";
import { GameCard } from "./GameSearch/GameCard";

vi.mock("@clerk/tanstack-react-start", () => ({ Show: () => null }));
vi.mock("./AddToBacklogButton", () => ({ AddToBacklogButton: () => null }));
vi.mock("./GameDetails/GameExtras", () => ({ GameExtras: () => null }));
vi.mock("./GameDetails/GameNote", () => ({ GameNote: () => null }));

const base = {
	id: 1,
	name: "Hades",
	coverUrl: null,
	boxArtUrl: null,
	hoursToBeat: null,
	metacritic: null,
};

// 12 hours behind UTC to 14 ahead, and one that skips midnight when the
// clocks change
const ZONES = [
	"Etc/GMT+12",
	"America/Los_Angeles",
	"America/Sao_Paulo",
	"UTC",
	"Asia/Tokyo",
	"Pacific/Kiritimati",
];

describe.each(ZONES)("release dates in %s", (zone) => {
	afterEach(() => vi.unstubAllEnvs());

	// The first and last day of a year, where a slip changes the year too
	it.each([
		["2013-01-01", "1 Jan 2013"],
		["2013-12-31", "31 Dec 2013"],
		["2018-11-04", "4 Nov 2018"],
	])("shows %s as that day", (releaseDate, shown) => {
		vi.stubEnv("TZ", zone);
		expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);

		const page = renderToString(
			<GameDetailsContent
				game={{
					...base,
					releaseDate,
					description: "",
					genres: [],
					platforms: [],
				}}
				community={null}
			/>,
		);
		const card = renderToString(<GameCard game={{ ...base, releaseDate }} />);

		expect(page).toContain(`>${shown}<`);
		expect(card).toContain(`>${releaseDate.slice(0, 4)}<`);
	});
});
