import type { UserGame } from "@backlogify/types";
import { afterEach, expect, it, vi } from "vitest";
import { listUserGames, updateUserGame } from "../../server/user-games";
import {
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "../../test/test-utils";
import { PlatformsButton } from "./PlatformsButton";

vi.mock("@clerk/tanstack-react-start", () => ({
	useAuth: () => ({ userId: "user-1" }),
	useClerk: () => ({ user: null }),
}));
vi.mock("../../server/user-games", () => ({
	listUserGames: vi.fn(),
	updateUserGame: vi.fn(),
}));
vi.mock("../../server/steam", () => ({}));
afterEach(cleanup);

const hades = {
	id: "hades",
	externalServiceId: "1",
	name: "Hades",
	status: "backlog",
} as UserGame;
const show = async (game: UserGame) => {
	vi.mocked(listUserGames).mockResolvedValue([game] as never);
	await render(
		<main>
			<PlatformsButton
				externalServiceId="1"
				rawgPlatforms={["Nintendo Switch"]}
			/>
		</main>,
	);
	await waitFor(() => expect(listUserGames).toHaveBeenCalled());
};

it("offers RAWG's platforms first and saves what is picked", async () => {
	await show({ ...hades, platforms: ["pc"] });
	fireEvent.click(await screen.findByRole("button", { name: "On PC" }));

	const choices = screen.getByRole("group").querySelectorAll("button");
	expect(choices[0]).toHaveTextContent("Nintendo Switch");
	expect(choices).toHaveLength(10);

	fireEvent.click(choices[0]);
	fireEvent.click(screen.getByRole("button", { name: "Save" }));
	await waitFor(() =>
		expect(updateUserGame).toHaveBeenCalledWith({
			data: { gameId: "hades", platforms: ["pc", "switch"] },
		}),
	);
});

it("isn't there while the backend doesn't know platforms", async () => {
	await show(hades);
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(screen.getByRole("main")).toBeEmptyDOMElement();
});
