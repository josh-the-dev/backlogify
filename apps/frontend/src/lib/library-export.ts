import type { GameStatus, LibraryExport } from "@backlogify/types";
import { STATUS_OPTIONS } from "../constants/game-status";
import { finishDay, localToday } from "./finish-date";

// What the files people download look like. Other apps may read them, so a
// change here can break something we can't see.

export type ExportFormat = "csv" | "json";

/** Goes up when a field of the JSON changes meaning or goes away. */
const JSON_VERSION = 1;

type ExportedGame = LibraryExport["games"][number];

const STATUS_LABELS = Object.fromEntries(
	STATUS_OPTIONS.map(({ value, label }) => [value, label]),
) as Record<GameStatus, string>;

const dayOrNull = (date: string | null) => date && finishDay(date);

/** 2026-12-31 18:04:05, which spreadsheets read as a date and time. */
const toUtcTime = (date: string) => date.slice(0, 19).replace("T", " ");

/**
 * Spreadsheets run text that starts like this as a formula, even behind
 * spaces. Some also accept the full-width signs of Japanese keyboards.
 */
const LOOKS_LIKE_FORMULA = /^(?:\s*[=+\-@＝＋－＠]|[\t\r\n])/;

const CSV_COLUMNS: [name: string, value: (game: ExportedGame) => string][] = [
	["Name", ({ name }) => plainText(name)],
	["Status", ({ status }) => STATUS_LABELS[status]],
	["Up next", ({ pinnedAt }) => (pinnedAt ? "Yes" : "")],
	["Added (UTC)", ({ addedAt }) => toUtcTime(addedAt)],
	["Finished", ({ finishedAt }) => dayOrNull(finishedAt) ?? ""],
	[
		"Previous finish date",
		({ previousFinishedAt }) => dayOrNull(previousFinishedAt) ?? "",
	],
	["Note", ({ note }) => plainText(note ?? "")],
	["RAWG ID", ({ externalServiceId }) => externalServiceId],
];

/** The apostrophe is how spreadsheets mark a cell as text. */
function plainText(text: string): string {
	return LOOKS_LIKE_FORMULA.test(text) ? `'${text}` : text;
}

function toCell(value: string): string {
	// Only the ends of rows use \r\n, so a line break in a note can't be
	// mistaken for one
	const text = value.replace(/\r\n?/g, "\n");
	return /[",;\n]|^\s|\s$/.test(text)
		? `"${text.replaceAll('"', '""')}"`
		: text;
}

/** One row per game. */
export function toCsv({ games }: LibraryExport): string {
	const rows = [
		CSV_COLUMNS.map(([name]) => name),
		...games.map((game) => CSV_COLUMNS.map(([, value]) => value(game))),
	];
	// Without the byte order mark, Excel garbles accents and Japanese
	return `\uFEFF${rows.map((row) => `${row.map(toCell).join(",")}\r\n`).join("")}`;
}

/** Everything, exactly as it was written. */
export function toJson(library: LibraryExport, now: Date): string {
	const { profile, sharedYears, games } = library;
	const file = {
		format: "backlogify-export",
		version: JSON_VERSION,
		exportedAt: now.toISOString(),
		source: { games: "RAWG", url: "https://rawg.io" },
		profile: {
			username: profile?.username ?? null,
			isPublic: profile?.isPublic ?? false,
			sharedYears,
		},
		// Named one by one, so nothing new gets passed on by accident
		games: games.map((game) => ({
			name: game.name,
			rawgId: game.externalServiceId,
			status: game.status,
			addedAt: game.addedAt,
			pinnedAt: game.pinnedAt,
			finishedAt: dayOrNull(game.finishedAt),
			previousFinishedAt: dayOrNull(game.previousFinishedAt),
			note: game.note,
		})),
	};
	return `${JSON.stringify(file, null, 2)}\n`;
}

export function toExportFile(
	library: LibraryExport,
	format: ExportFormat,
	now: Date,
): File {
	const name = `backlogify-${localToday(now)}.${format}`;
	return format === "csv"
		? new File([toCsv(library)], name, { type: "text/csv;charset=utf-8" })
		: new File([toJson(library, now)], name, { type: "application/json" });
}
