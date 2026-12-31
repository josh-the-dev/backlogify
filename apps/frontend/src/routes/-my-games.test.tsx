import type { UserGame } from "@backlogify/types";
import type { ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listUserGames } from "../server/user-games";
import { cleanup, render, screen, waitFor } from "../test/test-utils";
import { Route } from "./my-games";

const auth = vi.hoisted(() => ({ userId: "user-1" as string | null }));
vi.mock("@clerk/tanstack-react-start", () => ({
	useAuth: () => auth,
	useClerk: () => ({ user: null }),
}));
vi.mock("@clerk/tanstack-react-start/server", () => ({ auth: vi.fn() }));
vi.mock("../server/user-games", () => ({ listUserGames: vi.fn() }));
vi.mock("../server/profiles", () => ({ getMyProfile: vi.fn() }));

const MyGames = Route.options.component as ComponentType;

describe("My Games", () => {
	beforeEach(() => {
		auth.userId = "user-1";
	});
	afterEach(cleanup);

	const page = () => document.body.textContent;

	it("claims no number of games until it knows", async () => {
		let answer = (_: UserGame[]) => {};
		vi.mocked(listUserGames).mockReturnValue(
			new Promise<UserGame[]>((resolve) => (answer = resolve)) as never,
		);
		await render(<MyGames />);

		expect(screen.getByRole("heading", { name: "My Games" })).toBeVisible();
		expect(page()).not.toMatch(/\d/);

		answer([]);
		await waitFor(() => expect(page()).toContain("0 games in your library"));
		expect(page()).toContain("Your library is empty");
	});

	// Clerk signs people out a moment before it takes them to the home page
	it("shows nothing once signed out, rather than an empty library", async () => {
		auth.userId = null;
		await render(
			<main>
				<MyGames />
			</main>,
		);

		expect(screen.getByRole("main")).toBeEmptyDOMElement();
	});
});
