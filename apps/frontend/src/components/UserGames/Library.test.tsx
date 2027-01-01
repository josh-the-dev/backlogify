import type { UserGame } from "@backlogify/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toLibraryView } from "../../lib/library-view";
import { listUserGames } from "../../server/user-games";
import { cleanup, render, screen, waitFor } from "../../test/test-utils";
import { Library } from "./Library";

const auth = vi.hoisted(() => ({ userId: "user-1" as string | null }));
vi.mock("@clerk/tanstack-react-start", () => ({
	useAuth: () => auth,
	useClerk: () => ({ user: null }),
}));
vi.mock("../../server/user-games", () => ({ listUserGames: vi.fn() }));
vi.mock("../../server/steam", () => ({
	getSteamStatus: vi.fn(async () => ({ enabled: false })),
}));
vi.mock("../../server/profiles", () => ({ getMyProfile: vi.fn() }));

const library = <Library view={toLibraryView({})} onViewChange={vi.fn()} />;

describe("Library", () => {
	beforeEach(() => {
		auth.userId = "user-1";
	});
	afterEach(cleanup);

	const page = () => document.body.textContent;

	it("claims nothing about the library until it knows", async () => {
		let answer = (_: UserGame[]) => {};
		vi.mocked(listUserGames).mockReturnValue(
			new Promise<UserGame[]>((resolve) => (answer = resolve)) as never,
		);
		await render(library);

		expect(screen.getByRole("heading", { name: "My Games" })).toBeVisible();
		expect(page()).not.toMatch(/\d|empty/);

		answer([]);
		await waitFor(() => expect(page()).toContain("Your library is empty"));
	});

	// Clerk signs people out a moment before it takes them to the home page
	it("shows nothing once signed out, rather than an empty library", async () => {
		auth.userId = null;
		await render(<main>{library}</main>);

		expect(screen.getByRole("main")).toBeEmptyDOMElement();
	});
});
