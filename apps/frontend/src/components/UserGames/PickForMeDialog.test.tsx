import type { BacklogMoods, UserGame } from "@backlogify/types";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getBacklogMoods } from "../../server/user-games";
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "../../test/test-utils";
import { PickForMeDialog } from "./PickForMeDialog";

vi.mock("@clerk/tanstack-react-start", () => ({
	useAuth: () => ({ userId: "user-1" }),
	useClerk: () => ({ user: null }),
}));
vi.mock("../../server/user-games", () => ({ getBacklogMoods: vi.fn() }));
vi.mock("../../server/steam", () => ({}));

const hades: UserGame = {
	id: "hades",
	userId: "user-1",
	externalServiceId: "1",
	name: "Hades",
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
};
const answer = (moods: BacklogMoods) =>
	vi.mocked(getBacklogMoods).mockResolvedValueOnce(moods as never);
const show = (games = [hades]) =>
	render(
		<main>
			My Games
			<PickForMeDialog
				open
				games={games}
				upNext={null}
				onOpenChange={vi.fn()}
			/>
		</main>,
	);
const page = () => document.body.textContent;
const scary = () => screen.getByRole("button", { name: /^Something scary/ });

beforeEach(() => {
	// jsdom has no layout to scroll
	Element.prototype.scrollIntoView = vi.fn();
	vi.mocked(getBacklogMoods).mockReset();
});
afterEach(cleanup);

it("fills in by itself while games are being sorted", async () => {
	answer({ games: {}, pending: 1, sorting: true });
	answer({ games: { "1": { scary: ["horror"] } }, pending: 0, sorting: false });
	await show();

	await waitFor(() => expect(page()).toContain("Still sorting 1 game,"));
	fireEvent.click(scary());
	expect(page()).toContain("Nothing in your backlog fits that.");

	// It doesn't put a game on screen that nobody asked for
	await waitFor(() => expect(page()).toContain("1 game fits."), {
		timeout: 4000,
	});
	expect(page()).not.toContain("sorting");
	fireEvent.click(screen.getByRole("button", { name: "Show me" }));
	expect(screen.getByRole("heading", { name: "Hades" })).toBeVisible();
	expect(getBacklogMoods).toHaveBeenCalledTimes(2);
});

it("says when games couldn't be sorted", async () => {
	answer({ games: {}, pending: 1, sorting: false });
	await show();
	await waitFor(() =>
		expect(page()).toContain("1 game couldn't be sorted just now."),
	);
});

it("still surprises when moods can't be loaded", async () => {
	vi.mocked(getBacklogMoods).mockRejectedValue(new Error("down"));
	await show();
	await waitFor(() => expect(page()).toContain("Surprise me still works."));
	expect(scary()).toBeDisabled();
	fireEvent.click(screen.getByRole("button", { name: "Surprise me" }));
	expect(screen.getByRole("heading", { name: "Hades" })).toBeVisible();
});

it("keeps to the time there is, and never swaps the game by itself", async () => {
	answer({ games: {}, pending: 0, sorting: false });
	const entry = (id: string, name: string, hoursToBeat: number | null) => ({
		...hades,
		id,
		externalServiceId: id,
		name,
		hoursToBeat,
	});
	await show([
		entry("1", "Firewatch", 5),
		entry("2", "Hollow Knight", 37),
		entry("3", "Undertow", null),
	]);
	const press = (name: string) =>
		fireEvent.click(screen.getByRole("button", { name }));
	const pick = () => screen.queryByRole("heading", { level: 3 });

	press("Up to 10h");
	expect(page()).toContain("1 game has no known time, so it's left out.");
	expect(pick()).toBeNull();
	press("Surprise me");
	expect(pick()).toHaveTextContent("Firewatch");
	expect(page()).toContain("About 5 hours, with some extras.");
	expect(screen.queryByRole("button", { name: "Another one" })).toBeNull();

	// Still fits, so it stays
	press("Up to 50h");
	expect(pick()).toHaveTextContent("Firewatch");
	press("Another one");
	expect(pick()).toHaveTextContent("Hollow Knight");

	// No longer fits, and going back doesn't bring it back
	press("Up to 25h");
	expect(pick()).toBeNull();
	expect(page()).toContain("1 game fits.");
	press("Any length");
	expect(page()).toContain("3 games fit.");
	expect(page()).not.toContain("left out");
	press("Show me");
	expect(pick()).toHaveTextContent("Undertow");
});

it("doesn't ask about time when no game has one", async () => {
	answer({ games: {}, pending: 0, sorting: false });
	await show();
	expect(page()).not.toContain("How long have you got?");
});
