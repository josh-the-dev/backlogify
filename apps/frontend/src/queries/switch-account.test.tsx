import type { UserGame, UserProfile } from "@backlogify/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddToBacklogButton } from "../components/AddToBacklogButton";
import { ShareBacklogDialog } from "../components/UserGames/ShareBacklogDialog";
import { getMyProfile } from "../server/profiles";
import { addUserGame, listUserGames } from "../server/user-games";

const auth = vi.hoisted(() => ({
	userId: null as string | null,
	isLoading: false,
}));

vi.mock("@clerk/tanstack-react-start", () => ({
	useAuth: () => ({ isLoaded: true, userId: auth.userId }),
	useClerk: () => ({
		get user() {
			if (auth.isLoading) return undefined;
			return auth.userId ? { id: auth.userId } : null;
		},
	}),
	Show: ({ when, children }: { when: string; children: ReactNode }) =>
		(when === "signed-in") === Boolean(auth.userId) ? children : null,
	SignInButton: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("sonner", () => ({
	toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));
vi.mock("../server/user-games", () => ({
	listUserGames: vi.fn(),
	addUserGame: vi.fn(),
}));
vi.mock("../server/profiles", () => ({ getMyProfile: vi.fn() }));

const ADA = "user-ada";
const BOB = "user-bob";

const hades = (userId: string): UserGame => ({
	id: `${userId}-hades`,
	userId,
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
});

describe("switching account", () => {
	let libraries: Record<string, UserGame[]>;
	let view: ReturnType<typeof render>;
	let client: QueryClient;
	let page: () => ReactNode;

	beforeEach(() => {
		vi.clearAllMocks();
		auth.isLoading = false;
		libraries = { [ADA]: [hades(ADA)], [BOB]: [] };
		// Answers for whoever is signed in, as the session cookie does
		vi.mocked(listUserGames).mockImplementation((async () =>
			auth.userId ? libraries[auth.userId] : []) as never);
		// The app's own default: data stays fresh for a minute
		client = new QueryClient({
			defaultOptions: { queries: { staleTime: 60_000 } },
		});
		page = () => <AddToBacklogButton externalServiceId="1" name="Hades" />;
	});
	afterEach(cleanup);

	const tree = () => (
		<QueryClientProvider client={client}>{page()}</QueryClientProvider>
	);
	const open = (userId: string | null) => {
		auth.userId = userId;
		view = render(tree());
	};
	/** Clerk re-renders the page in place, without a reload */
	const become = (userId: string | null) => {
		auth.userId = userId;
		view.rerender(tree());
	};
	const inLibrary = () =>
		screen.queryByRole("button", { name: "Remove Hades from library" });
	const addButton = () =>
		screen.queryByRole("button", { name: "Add to backlog" });

	it("hides the last person's library from the next", async () => {
		open(ADA);
		await waitFor(() => expect(inLibrary()).not.toBeNull());

		become(BOB);

		expect(inLibrary()).toBeNull();
		await waitFor(() => expect(addButton()).not.toBeNull());
	});

	it("hides the library after signing out", async () => {
		open(ADA);
		await waitFor(() => expect(inLibrary()).not.toBeNull());

		become(null);

		expect(inLibrary()).toBeNull();
		expect(addButton()).not.toBeNull();
	});

	it("loads the library after signing in through the modal", async () => {
		open(null);
		await waitFor(() => expect(addButton()).not.toBeNull());

		become(ADA);

		await waitFor(() => expect(inLibrary()).not.toBeNull());
	});

	it("keeps a failed add out of the next person's library", async () => {
		libraries = { [ADA]: [], [BOB]: [hades(BOB)] };
		let fail = (_: Error) => {};
		vi.mocked(addUserGame).mockReturnValue(
			new Promise((_, reject) => (fail = reject)) as never,
		);
		open(ADA);
		await waitFor(() => expect(addButton()).not.toBeNull());
		act(() => addButton()?.click());
		await waitFor(() => expect(addUserGame).toHaveBeenCalled());

		become(BOB);
		await waitFor(() => expect(inLibrary()).not.toBeNull());
		// Undoing the add must put back Ada's library, not replace Bob's
		vi.mocked(listUserGames).mockReturnValue(new Promise(() => {}) as never);
		await act(async () => fail(new Error("down")));

		expect(inLibrary()).not.toBeNull();
		// The message would tell Bob what Ada was adding
		expect(toast.error).not.toHaveBeenCalled();
		become(ADA);
		await waitFor(() => expect(addButton()).not.toBeNull());
	});

	// The page knows who is signed in before Clerk's own script has loaded
	it("says when an add fails while Clerk is still loading", async () => {
		libraries = { [ADA]: [] };
		vi.mocked(addUserGame).mockRejectedValue(new Error("down"));
		auth.isLoading = true;
		open(ADA);
		await waitFor(() => expect(addButton()).not.toBeNull());

		act(() => addButton()?.click());

		await waitFor(() => expect(toast.error).toHaveBeenCalled());
	});

	it("hides the last person's username", async () => {
		const profiles: Record<string, UserProfile | null> = {
			[ADA]: { username: "ada", isPublic: true },
			[BOB]: null,
		};
		vi.mocked(getMyProfile).mockImplementation(
			(async () => profiles[auth.userId ?? ""] ?? null) as never,
		);
		page = () => <ShareBacklogDialog open onOpenChange={() => {}} />;
		open(ADA);
		await waitFor(() =>
			expect(screen.queryByDisplayValue("ada")).not.toBeNull(),
		);

		become(BOB);

		expect(screen.queryByDisplayValue("ada")).toBeNull();
	});
});
