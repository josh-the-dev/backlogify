import type { PublicGame } from "@backlogify/types";
import { act, type ReactElement, type ReactNode } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Footer from "./Footer/Footer";
import { LibraryStats } from "./UserGames/LibraryStats";

// The footer links to a page, and nothing here navigates
vi.mock("@tanstack/react-router", async (original) => ({
	...(await original<object>()),
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}));

const finished = (id: string, finishedAt: string): PublicGame => ({
	id,
	externalServiceId: id,
	name: `Game ${id}`,
	coverUrl: null,
	boxArtUrl: null,
	status: "played",
	addedAt: "2026-01-01T00:00:00.000Z",
	finishedAt,
	pinnedAt: null,
});

const GAMES = [
	finished("1", "2026-05-01T00:00:00.000Z"),
	finished("2", "2026-12-31T00:00:00.000Z"),
	finished("3", "2027-01-01T00:00:00.000Z"),
];

let root: Root | undefined;

/** Renders on a server in UTC, then hydrates in a browser in the given zone. */
async function load(page: ReactElement, zone: string) {
	vi.stubEnv("TZ", "UTC");
	const container = document.createElement("div");
	container.innerHTML = renderToString(page);

	vi.stubEnv("TZ", zone);
	const onRecoverableError = vi.fn();
	await act(async () => {
		root = hydrateRoot(container, page, { onRecoverableError });
	});
	return { text: container.textContent, onRecoverableError };
}

describe.each([
	// Still 2026 in Los Angeles
	["2027-01-01T03:00:00.000Z", "America/Los_Angeles", 2026, 2],
	// Already 2027 in Kiritimati
	["2026-12-31T12:00:00.000Z", "Pacific/Kiritimati", 2027, 1],
	["2026-06-12T12:00:00.000Z", "America/Los_Angeles", 2026, 2],
])("the current year at %s in %s", (now, zone, year, finishes) => {
	beforeEach(() => {
		vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
		vi.useFakeTimers({ now: new Date(now), toFake: ["Date"] });
	});

	afterEach(async () => {
		await act(async () => root?.unmount());
		vi.useRealTimers();
		vi.unstubAllEnvs();
		vi.unstubAllGlobals();
	});

	it("is the visitor's in the footer, without a hydration error", async () => {
		const { text, onRecoverableError } = await load(<Footer />, zone);

		expect(onRecoverableError).not.toHaveBeenCalled();
		expect(text).toContain(`© ${year} Joshua Grant`);
	});

	it("is the visitor's in the stats, without a hydration error", async () => {
		const { text, onRecoverableError } = await load(
			<LibraryStats games={GAMES} />,
			zone,
		);

		expect(onRecoverableError).not.toHaveBeenCalled();
		expect(text).toContain(`Finished in ${year}${finishes}`);
	});
});
