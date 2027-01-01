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
	note: null,
	pinnedAt: null,
};
const answer = (moods: BacklogMoods) =>
	vi.mocked(getBacklogMoods).mockResolvedValueOnce(moods as never);
const show = () =>
	render(
		<main>
			My Games
			<PickForMeDialog
				open
				games={[hades]}
				upNext={null}
				onOpenChange={vi.fn()}
			/>
		</main>,
	);
const page = () => document.body.textContent;
const scary = () => screen.getByRole("button", { name: /^Something scary/ });

beforeEach(() => {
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
	await waitFor(() => expect(page()).toContain("Found 1 game for that mood."), {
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
