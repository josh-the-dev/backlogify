import type { LibraryExport as Library } from "@backlogify/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { saveFile } from "../../lib/save-file";
import { getLibraryExport } from "../../server/library-export";
import { listUserGames } from "../../server/user-games";
import { LibraryExport } from "./LibraryExport";

const auth = vi.hoisted(() => ({ userId: "user-ada" }));
vi.mock("@clerk/tanstack-react-start", () => ({
	useAuth: () => auth,
	useClerk: () => ({ user: { id: auth.userId } }),
}));
vi.mock("@tanstack/react-router", () => ({
	Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));
vi.mock("../../lib/save-file", () => ({ saveFile: vi.fn() }));
vi.mock("../../server/library-export", () => ({ getLibraryExport: vi.fn() }));
vi.mock("../../server/user-games", () => ({ listUserGames: vi.fn() }));
vi.mock("../../server/steam", () => ({}));

const hades: Library["games"][number] = {
	externalServiceId: "1",
	name: "Hades",
	status: "backlog",
	addedAt: "2026-01-01T00:00:00.000Z",
	finishedAt: null,
	previousFinishedAt: null,
	earlierFinishes: [],
	note: null,
	pinnedAt: null,
	platforms: [],
};
const LIBRARY: Library = { profile: null, sharedYears: [], games: [hades] };

let client: QueryClient;
// Keyed by user, as in __root.tsx
const page = () => (
	<QueryClientProvider client={client}>
		<LibraryExport key={auth.userId} />
	</QueryClientProvider>
);
const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => fireEvent.click(button(name));

beforeEach(() => {
	vi.clearAllMocks();
	auth.userId = "user-ada";
	client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	// Not needed to export, so it mustn't get in the way
	vi.mocked(listUserGames).mockRejectedValue(new Error("down"));
	vi.mocked(getLibraryExport).mockResolvedValue(LIBRARY as never);
});
afterEach(cleanup);

it("saves the file, and again when asked", async () => {
	render(page());
	press("Download CSV");

	expect(await screen.findByText(/ready, with 1 game\./)).toBeInTheDocument();
	expect(getLibraryExport).toHaveBeenCalledWith({
		data: { userId: "user-ada" },
	});
	const file = vi.mocked(saveFile).mock.calls[0][0];
	expect(file.name).toMatch(/\.csv$/);

	press("Save again");
	expect(saveFile).toHaveBeenCalledTimes(2);
	expect(saveFile).toHaveBeenLastCalledWith(file);
	expect(getLibraryExport).toHaveBeenCalledTimes(1);
	// The library stays out of the cache
	expect(JSON.stringify(client.getQueryCache().getAll())).not.toContain(
		"Hades",
	);
});

it("saves nothing when it fails, and retries the same file", async () => {
	vi.mocked(getLibraryExport).mockRejectedValueOnce(new Error("cut off"));
	render(page());
	press("Download JSON");

	expect(await screen.findByText(/Nothing was downloaded/)).toBeInTheDocument();
	expect(saveFile).not.toHaveBeenCalled();

	press("Try again");
	await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
	expect(vi.mocked(saveFile).mock.calls[0][0].name).toMatch(/\.json$/);
	expect(screen.queryByText(/Nothing was downloaded/)).toBeNull();
});

it("asks to wait while the backend is the old version", async () => {
	vi.mocked(getLibraryExport).mockResolvedValue(null as never);
	render(page());
	press("Download CSV");

	expect(await screen.findByText(/isn't ready yet/)).toBeInTheDocument();
	expect(saveFile).not.toHaveBeenCalled();
});

it("offers nothing to someone without games", async () => {
	vi.mocked(listUserGames).mockResolvedValue([] as never);
	render(page());
	expect(await screen.findByText(/nothing to export/)).toBeInTheDocument();
	expect(screen.queryByRole("button")).toBeNull();
});

it("saves no empty file if the last game has just gone", async () => {
	vi.mocked(getLibraryExport).mockResolvedValue({
		...LIBRARY,
		games: [],
	} as never);
	render(page());
	press("Download CSV");
	expect(await screen.findByText(/nothing to export/)).toBeInTheDocument();
	expect(saveFile).not.toHaveBeenCalled();
});

it("waits for changes that are still being saved", async () => {
	render(page());
	let finish = () => {};
	act(() => {
		void client
			.getMutationCache()
			.build(client, {
				mutationKey: ["user-games", "user-ada"],
				mutationFn: () => new Promise<void>((resolve) => (finish = resolve)),
			})
			.execute(undefined);
	});
	await waitFor(() => expect(button("Download CSV")).toBeDisabled());

	await act(async () => finish());
	await waitFor(() => expect(button("Download CSV")).toBeEnabled());
});

it("never hands someone's file to the next person", async () => {
	let answer = (_: Library) => {};
	vi.mocked(getLibraryExport).mockReturnValue(
		new Promise<Library>((resolve) => (answer = resolve)) as never,
	);
	const view = render(page());
	press("Download CSV");
	await waitFor(() => expect(getLibraryExport).toHaveBeenCalled());

	auth.userId = "user-bob";
	view.rerender(page());
	await act(async () => answer(LIBRARY));

	expect(saveFile).not.toHaveBeenCalled();
	expect(screen.queryByText(/ready/)).toBeNull();
});
