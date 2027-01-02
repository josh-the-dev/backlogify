// @vitest-environment node
import { toFinishDate, type YearReview } from "@backlogify/types";
import { afterEach, describe, expect, it, vi } from "vitest";
import { answerWithCard } from "./year-card-response";

vi.mock("@tanstack/react-start/server-only", () => ({}));

const review = (...names: string[]): YearReview => ({
	username: "ada",
	year: 2026,
	games: names.map((name, i) => ({
		externalServiceId: String(i),
		name,
		coverUrl: null,
		boxArtUrl: null,
		finishedAt: toFinishDate(`2026-0${i + 1}-01`),
	})),
});
const ask = (answer: YearReview | null, query = "") =>
	answerWithCard(
		new Request(`https://backlogify.app/u/ada/2026/card.png${query}`),
		async () => answer,
	);
/** From the PNG's header */
async function sizeOf(response: Response) {
	const png = Buffer.from(await response.arrayBuffer());
	expect(png.subarray(1, 4).toString()).toBe("PNG");
	return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

describe("the year card", () => {
	afterEach(() => vi.restoreAllMocks());

	it.each([
		["one game", ["Hades"]],
		["two", ["Hades", "Pokémon Écarlate"]],
		["many, one with a very long name", ["A", "B".repeat(400), "C", "D"]],
		["the same game twice", ["Hades", "Hades"]],
		["several, one of them twice", ["Hades", "Doom", "Hades"]],
		["a name the fonts can't write", ["ゼルダの伝説"]],
	])("is a picture for %s", async (_, names) => {
		const wide = await ask(review(...names));
		expect(wide.status).toBe(200);
		expect(wide.headers.get("Content-Type")).toBe("image/png");
		expect(wide.headers.get("Cache-Control")).toBe("no-store");
		expect(await sizeOf(wide)).toEqual([1200, 630]);

		const tall = await ask(review(...names), "?size=tall");
		expect(await sizeOf(tall)).toEqual([1080, 1350]);
	});

	it("is gone once the year isn't shared, though it was drawn before", async () => {
		expect((await ask(review("Hades"))).status).toBe(200);
		expect((await ask(null)).status).toBe(404);
	});

	it("doesn't say whose year failed", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const response = await answerWithCard(
			new Request("https://backlogify.app/u/ada/2026/card.png"),
			() => Promise.reject(new Error("ada finished Hades")),
		);

		expect(response.status).toBe(503);
		expect(JSON.stringify(log.mock.calls)).not.toMatch(/ada|Hades/);
	});
});
