import type { LibraryExport } from "@backlogify/types";
import { afterEach, describe, expect, it, vi } from "vitest";
import { completeExport, toCsv, toExportFile, toJson } from "./library-export";

type Game = LibraryExport["games"][number];
const NOW = new Date("2027-01-01T12:00:00.000Z");

const game = (changes: Partial<Game> = {}): Game => ({
	externalServiceId: "3498",
	name: "Hades",
	status: "backlog",
	addedAt: "2026-12-31T23:04:05.678Z",
	finishedAt: null,
	previousFinishedAt: null,
	earlierFinishes: [],
	note: null,
	pinnedAt: null,
	platforms: [],
	...changes,
});
const library = (...games: Game[]): LibraryExport => ({
	profile: null,
	sharedYears: [],
	games,
});

/** Reads a CSV the way spreadsheets do. */
function parse(csv: string): string[][] {
	const rows: string[][] = [[""]];
	let quoted = false;
	const text = csv.replace(/^\uFEFF/, "");
	for (let i = 0; i < text.length; i++) {
		const row = rows[rows.length - 1];
		const char = text[i];
		if (quoted && char === '"' && text[i + 1] === '"') {
			row[row.length - 1] += '"';
			i++;
		} else if (char === '"') {
			quoted = !quoted;
		} else if (!quoted && char === ",") {
			row.push("");
		} else if (!quoted && char === "\r" && text[i + 1] === "\n") {
			rows.push([""]);
			i++;
		} else {
			row[row.length - 1] += char;
		}
	}
	return rows.slice(0, -1);
}
const noteIn = (note: string) => parse(toCsv(library(game({ note }))))[1][6];

afterEach(() => vi.unstubAllEnvs());

describe("CSV", () => {
	it("has one row per game, under these columns", () => {
		const csv = toCsv(
			library(
				game({ pinnedAt: "2026-12-31T00:00:00.000Z", platforms: ["pc"] }),
				game({
					externalServiceId: "7",
					name: "Ōkami 大神",
					status: "played",
					finishedAt: "2026-06-12T00:00:00.000Z",
					note: "Lovely",
					earlierFinishes: ["2019-08-03", null],
				}),
				game({
					status: "abandoned",
					previousFinishedAt: "2025-05-06T00:00:00.000Z",
					platforms: ["pc", "older"],
				}),
			),
		);

		expect(csv).toBe(
			"\uFEFFName,Status,Up next,Added (UTC),Finished,Previous finish date,Note,RAWG ID,Platforms,Earlier finishes\r\n" +
				"Hades,Backlog,Yes,2026-12-31 23:04:05,,,,3498,PC,\r\n" +
				'Ōkami 大神,Played,,2026-12-31 23:04:05,2026-06-12,,Lovely,7,,"2019-08-03, No date"\r\n' +
				'Hades,Abandoned,,2026-12-31 23:04:05,,2025-05-06,,3498,"PC, Older console",\r\n',
		);
	});

	it.each([
		"Ratchet, Clank",
		'Said "wow"',
		'"',
		"One\nTwo\n\nThree",
		"a;b",
		" spaced ",
		"🎮 très bien",
	])("keeps %j as it is", (note) => expect(noteIn(note)).toBe(note));

	it("doesn't take a line break in a note for a new row", () => {
		const csv = toCsv(library(game({ note: "One\r\nTwo\rThree" }), game()));
		expect(parse(csv)).toHaveLength(3);
		expect(csv.match(/\r/g)).toHaveLength(3);
		expect(noteIn("One\r\nTwo\rThree")).toBe("One\nTwo\nThree");
	});

	it.each([
		"=1+1",
		'=HYPERLINK("https://example.com","Click")',
		"+1",
		"-1",
		"- a list",
		"@SUM(1)",
		"＝1+1",
		"＠SUM(1)",
		"  =1+1",
		"\n=1+1",
		"\t1",
	])("stops %j from running", (text) => {
		expect(noteIn(text)).toBe(`'${text}`);
		expect(parse(toCsv(library(game({ name: text }))))[1][0]).toBe(`'${text}`);
	});

	it.each(["1+1=2", "Half-Life", "me@home"])("leaves %j alone", (text) =>
		expect(noteIn(text)).toBe(text),
	);
});

describe("JSON", () => {
	it("has exactly these fields, and text as it was written", () => {
		const json = toJson(
			{
				profile: { username: "ada", isPublic: true },
				sharedYears: [2026],
				games: [
					// What a newer backend might add must not slip through
					{
						...game({
							status: "played",
							finishedAt: "2026-06-12T00:00:00.000Z",
							note: "=1+1",
							earlierFinishes: ["2019-08-03", null],
						}),
						hoursToBeat: 12,
					} as Game,
				],
			},
			NOW,
		);

		expect(JSON.parse(json)).toEqual({
			format: "backlogify-export",
			version: 1,
			exportedAt: "2027-01-01T12:00:00.000Z",
			source: { games: "RAWG", url: "https://rawg.io" },
			profile: { username: "ada", isPublic: true, sharedYears: [2026] },
			games: [
				{
					name: "Hades",
					rawgId: "3498",
					status: "played",
					addedAt: "2026-12-31T23:04:05.678Z",
					pinnedAt: null,
					platforms: [],
					finishedAt: "2026-06-12",
					previousFinishedAt: null,
					earlierFinishes: ["2019-08-03", null],
					note: "=1+1",
				},
			],
		});
	});

	it("says so when there is no username", () => {
		expect(JSON.parse(toJson(library(), NOW)).profile).toEqual({
			username: null,
			isPublic: false,
			sharedYears: [],
		});
	});
});

it.each(["Pacific/Honolulu", "UTC", "Pacific/Kiritimati"])(
	"keeps finish dates on their day in %s",
	(zone) => {
		vi.stubEnv("TZ", zone);
		const dated = library(
			game({ status: "played", finishedAt: "2026-01-01T00:00:00.000Z" }),
		);
		expect(parse(toCsv(dated))[1][4]).toBe("2026-01-01");
		expect(JSON.parse(toJson(dated, NOW)).games[0].finishedAt).toBe(
			"2026-01-01",
		);
	},
);

it("is named after the day it is for the person", () => {
	vi.stubEnv("TZ", "Pacific/Kiritimati");
	expect(toExportFile(library(), "csv", NOW).name).toBe(
		"backlogify-2027-01-02.csv",
	);
	expect(toExportFile(library(), "json", NOW).name).toBe(
		"backlogify-2027-01-02.json",
	);
});

it("copes with thousands of games and the longest notes", () => {
	const many = library(
		...Array.from({ length: 6000 }, (_, i) =>
			game({ name: `Game ${i}`, note: '"'.repeat(500) }),
		),
	);
	const rows = parse(toCsv(many));
	expect(rows).toHaveLength(6001);
	expect(rows[6000][0]).toBe("Game 5999");
	expect(JSON.parse(toJson(many, NOW)).games).toHaveLength(6000);
});

describe("the backend's answer", () => {
	it("is fine without what an older backend doesn't know", () => {
		const old = library(
			game({ platforms: undefined, earlierFinishes: undefined }),
		);
		expect(completeExport(old)).toEqual(library(game()));
	});

	it.each([
		["a game", library(game({ name: undefined }))],
		["the games", { profile: null, sharedYears: [] } as never],
	])("is refused when %s is incomplete", (_, answer) => {
		expect(() => completeExport(answer)).toThrow("incomplete");
	});
});
