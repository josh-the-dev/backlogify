import { toFinishDate } from "@backlogify/types";
import { afterEach, describe, expect, it, vi } from "vitest";
import { finishDay, formatFinishDate, localToday } from "./finish-date";

// The full range of offsets, from 12 hours behind UTC to 14 ahead
const ZONES = [
	"Etc/GMT+12",
	"America/Los_Angeles",
	"UTC",
	"Asia/Tokyo",
	"Pacific/Auckland",
	"Pacific/Kiritimati",
];

describe("finish dates", () => {
	afterEach(() => vi.unstubAllEnvs());

	it.each(ZONES)("stay on the same day in %s", (zone) => {
		vi.stubEnv("TZ", zone);
		// The zone really is in force
		expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);

		for (const day of ["2026-01-01", "2026-06-12", "2026-12-31"]) {
			const stored = toFinishDate(day);
			expect(finishDay(stored)).toBe(day);
			expect(formatFinishDate(stored)).toBe(
				`${Number(day.slice(8))} ${{ "01": "Jan", "06": "Jun", "12": "Dec" }[day.slice(5, 7)]} 2026`,
			);
		}
	});

	it("shows older dates, which include a time, on their UTC day", () => {
		vi.stubEnv("TZ", "Pacific/Auckland");

		expect(formatFinishDate("2026-06-12T18:00:00.000Z")).toBe("12 Jun 2026");
	});

	it.each([
		["America/Los_Angeles", "2026-12-31"],
		["UTC", "2027-01-01"],
		["Pacific/Auckland", "2027-01-01"],
	])("today in %s is %s", (zone, today) => {
		vi.stubEnv("TZ", zone);

		expect(localToday(new Date("2027-01-01T03:00:00.000Z"))).toBe(today);
	});
});
