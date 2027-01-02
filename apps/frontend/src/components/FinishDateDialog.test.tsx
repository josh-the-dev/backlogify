import type { UserGame } from "@backlogify/types";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { localToday } from "../lib/finish-date";
import { FinishDateDialog } from "./FinishDateDialog";

const mutate = vi.hoisted(() => vi.fn());
vi.mock("../queries/user-games", () => ({
	useUpdateUserGameFinishDate: () => ({ mutate, isPending: false }),
}));

const show = (game: Partial<UserGame>) => {
	render(
		<FinishDateDialog
			game={
				{
					id: "game-1",
					name: "Hades",
					status: "played",
					finishedAt: null,
					earlierFinishes: [],
					...game,
				} as UserGame
			}
		>
			<button type="button">Edit</button>
		</FinishDateDialog>,
	);
	fireEvent.click(screen.getByText("Edit"));
};
const open = (finishedAt: string | null) => {
	show({ finishedAt });
	return screen.getByLabelText<HTMLInputElement>("Finish date", {
		selector: "input",
	});
};

describe("FinishDateDialog", () => {
	beforeEach(() => mutate.mockClear());

	it("starts from the saved day and saves the chosen one", () => {
		const input = open("2026-06-12T00:00:00.000Z");
		expect(input.value).toBe("2026-06-12");
		expect(input.max).toBe(localToday());

		fireEvent.change(input, { target: { value: "2026-01-05" } });
		fireEvent.click(screen.getByText("Save"));

		expect(mutate.mock.calls[0][0]).toEqual({
			gameId: "game-1",
			finishedAt: "2026-01-05",
		});
	});

	it("clears the date", () => {
		open("2026-06-12T00:00:00.000Z");

		fireEvent.click(screen.getByText("Clear date"));

		expect(mutate.mock.calls[0][0]).toEqual({
			gameId: "game-1",
			finishedAt: null,
		});
	});

	it("starts empty, with nothing to clear, when there is no date", () => {
		const input = open(null);

		expect(input.value).toBe("");
		expect(input.required).toBe(true);
		expect(screen.queryByText("Clear date")).toBeNull();
	});

	it("adds a finish from before, without needing its date", () => {
		open("2026-06-12T00:00:00.000Z");

		fireEvent.click(screen.getByText("Add another finish"));
		expect(
			screen.getByLabelText<HTMLInputElement>("Finish date 2").required,
		).toBe(false);
		fireEvent.click(screen.getByText("Save"));

		expect(mutate.mock.calls[0][0]).toEqual({
			gameId: "game-1",
			finishedAt: "2026-06-12",
			earlierFinishes: [null],
		});
	});

	it("removes one of several", () => {
		show({
			finishedAt: "2026-06-12T00:00:00.000Z",
			earlierFinishes: ["2020-01-02"],
		});

		fireEvent.click(screen.getByLabelText("Remove finish 2"));
		fireEvent.click(screen.getByText("Save"));

		expect(mutate.mock.calls[0][0]).toEqual({
			gameId: "game-1",
			finishedAt: "2020-01-02",
			earlierFinishes: [],
		});
	});

	it("offers one date while the backend doesn't know replays", () => {
		show({ earlierFinishes: undefined });

		expect(screen.queryByText("Add another finish")).toBeNull();
	});
});
