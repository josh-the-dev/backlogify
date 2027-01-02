import type { UserGame } from "@backlogify/types";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render } from "../../test/test-utils";
import { YearBanner } from "./YearBanner";

const played = (name: string, finishedAt: string | null): UserGame => ({
	id: name,
	userId: "user-1",
	externalServiceId: name,
	name,
	coverUrl: null,
	boxArtUrl: null,
	hoursToBeat: null,
	status: "played",
	addedAt: "2026-01-01T00:00:00.000Z",
	finishedAt,
	previousFinishedAt: null,
	earlierFinishes: [],
	note: null,
	pinnedAt: null,
	platforms: [],
});
const HADES = played("Hades", "2026-03-04T00:00:00.000Z");
const UNDATED = played("Celeste", null);
const LONG_AGO = played("Doom", "2019-03-04T00:00:00.000Z");

const bannerOn = async (now: string, games: UserGame[], zone = "UTC") => {
	vi.stubEnv("TZ", zone);
	vi.useFakeTimers({ now: new Date(now), toFake: ["Date"] });
	await render(
		<main>
			<YearBanner games={games} />
		</main>,
	);
	return document.querySelector("main")?.textContent;
};

afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.unstubAllEnvs();
});

it.each([
	["2026-12-01T12:00:00Z", "UTC", "Your 2026 so far"],
	["2027-01-31T12:00:00Z", "UTC", "Your 2026One game"],
	// Still New Year's Eve there, then already New Year's Day
	["2027-01-01T03:00:00Z", "America/Los_Angeles", "Your 2026 so far"],
	["2026-12-31T12:00:00Z", "Pacific/Kiritimati", "Your 2026One game"],
])("on %s in %s says %j", async (now, zone, text) => {
	expect(await bannerOn(now, [HADES], zone)).toContain(text);
});

it.each(["2026-11-30T12:00:00Z", "2027-02-01T12:00:00Z"])(
	"is gone by %s",
	async (now) => expect(await bannerOn(now, [HADES])).toBe(""),
);

it("asks for dates when there are none, and only if some could be added", async () => {
	expect(await bannerOn("2027-01-05T12:00:00Z", [UNDATED])).toContain(
		"Add a few finish dates",
	);
	cleanup();
	expect(await bannerOn("2027-01-05T12:00:00Z", [LONG_AGO])).toBe("");
});
