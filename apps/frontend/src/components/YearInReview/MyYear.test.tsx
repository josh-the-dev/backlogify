import type { SharedYears, UserGame, UserProfile } from "@backlogify/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getMyProfile, updateMyProfile } from "../../server/profiles";
import { listUserGames } from "../../server/user-games";
import { getSharedYears, setYearShared } from "../../server/years";
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "../../test/test-utils";
import { MyYear } from "./MyYear";

vi.mock("@clerk/tanstack-react-start", () => ({
	useAuth: () => ({ userId: "user-1" }),
	useClerk: () => ({ user: null }),
}));
vi.mock("../../server/user-games", () => ({ listUserGames: vi.fn() }));
vi.mock("../../server/steam", () => ({}));
vi.mock("../../server/profiles", () => ({
	getMyProfile: vi.fn(),
	updateMyProfile: vi.fn(),
}));
vi.mock("../../server/years", () => ({
	getSharedYears: vi.fn(),
	setYearShared: vi.fn(),
}));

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
	finishedAt: finishedAt && `${finishedAt}T00:00:00.000Z`,
	previousFinishedAt: null,
	earlierFinishes: [],
	note: null,
	pinnedAt: null,
	platforms: [],
});
const HADES = played("Hades", "2026-03-04");

describe("MyYear", () => {
	const page = () => document.body.textContent;
	const open = async (
		games: UserGame[],
		shared: SharedYears | null = { years: [] },
		profile: UserProfile | null = { username: "ada", isPublic: false },
	) => {
		vi.mocked(listUserGames).mockResolvedValue(games as never);
		vi.mocked(getSharedYears).mockResolvedValue(shared as never);
		vi.mocked(getMyProfile).mockResolvedValue(profile as never);
		await render(<MyYear year={2026} />);
		await waitFor(() =>
			expect(screen.queryByRole("navigation", { name: "Years" })).toBeVisible(),
		);
	};

	beforeEach(() => {
		vi.useFakeTimers({
			now: new Date("2027-01-10T12:00:00Z"),
			toFake: ["Date"],
		});
	});
	afterEach(() => {
		cleanup();
		vi.clearAllMocks();
		vi.useRealTimers();
	});

	it("offers no card for a year without finishes, and a way to add some", async () => {
		await open([played("Celeste", null)]);

		expect(page()).toContain("No finish dates in 2026");
		expect(page()).toContain("1 played game has no finish date");
		expect(
			screen.getByRole("button", { name: "Add a finish date to Celeste" }),
		).toBeVisible();
		await waitFor(() => expect(getMyProfile).toHaveBeenCalled());
		expect(screen.queryByText("Your card")).toBeNull();
	});

	it("draws no conclusions from one finish", async () => {
		await open([HADES]);

		expect(page()).toContain("One game finished");
		expect(page()).not.toContain("so far");
		expect(page()).not.toContain("Busiest month");
		expect(
			screen.queryByRole("list", { name: "Games finished each month" }),
		).toBeNull();
		await waitFor(() =>
			expect(
				screen.getByRole("switch", { name: "Share 2026" }),
			).toHaveAttribute("aria-checked", "false"),
		);
	});

	// Right after a deploy, the backend may not know about sharing yet
	it("works without sharing while the backend is the old one", async () => {
		await open([HADES, played("Celeste", null)], null);

		expect(page()).toContain("One game finished");
		expect(page()).toContain("4 Mar 2026");
		await waitFor(() => expect(getMyProfile).toHaveBeenCalled());
		expect(screen.queryByText("Your card")).toBeNull();
		expect(screen.queryByRole("switch")).toBeNull();
		expect(document.querySelector('img[src*="card.png"]')).toBeNull();
	});

	it("keeps the rest private when a username is claimed to share", async () => {
		await open([HADES], { years: [] }, null);
		vi.mocked(updateMyProfile).mockResolvedValue({
			status: "saved",
			profile: { username: "ada", isPublic: false },
		} as never);
		vi.mocked(setYearShared).mockResolvedValue({ years: [2026] } as never);

		fireEvent.change(await screen.findByLabelText("Username"), {
			target: { value: "ada" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Share my 2026" }));

		await waitFor(() =>
			expect(screen.getByLabelText("Your link")).toHaveValue(
				`${window.location.origin}/u/ada/2026`,
			),
		);
		expect(updateMyProfile).toHaveBeenCalledWith({
			data: { username: "ada", isPublic: false },
		});
		expect(setYearShared).toHaveBeenCalledWith({
			data: { year: 2026, isShared: true },
		});
	});

	it("shares nothing when the username is taken", async () => {
		await open([HADES], { years: [] }, null);
		vi.mocked(updateMyProfile).mockResolvedValue({ status: "taken" } as never);

		fireEvent.change(await screen.findByLabelText("Username"), {
			target: { value: "ada" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Share my 2026" }));

		await waitFor(() => expect(page()).toContain("That username is taken"));
		expect(setYearShared).not.toHaveBeenCalled();
	});

	it("can stop sharing a year that has lost its finishes", async () => {
		await open([played("Celeste", null)], { years: [2026] });

		await waitFor(() => expect(page()).toContain("Your 2026 is shared"));
		expect(screen.getByRole("switch", { name: "Share 2026" })).toBeVisible();
		expect(document.querySelector('img[src*="card.png"]')).toBeNull();
	});
});
