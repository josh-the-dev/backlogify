import type { UserGame } from "@backlogify/types";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { localToday } from "../lib/finish-date";
import { FinishDateDialog } from "./FinishDateDialog";

const mutate = vi.hoisted(() => vi.fn());
vi.mock("../queries/user-games", () => ({
	useUpdateUserGameFinishDate: () => ({ mutate, isPending: false }),
}));

const open = (finishedAt: string | null) => {
	render(
		<FinishDateDialog
			game={{ id: "game-1", name: "Hades", finishedAt } as UserGame}
		>
			<button type="button">Edit</button>
		</FinishDateDialog>,
	);
	fireEvent.click(screen.getByText("Edit"));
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
});
