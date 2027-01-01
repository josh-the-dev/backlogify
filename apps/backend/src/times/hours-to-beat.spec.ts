import { getHoursToBeat, type Times } from "./hours-to-beat";

/** In hours, as they are easier to read than IGDB's seconds. */
const times = (
	hastily: number | null,
	normally: number | null,
	completely: number | null,
	count: number | null = 10,
): Times => {
	const seconds = (hours: number | null) => hours && hours * 3600;
	return {
		hastily: seconds(hastily),
		normally: seconds(normally),
		completely: seconds(completely),
		count,
	};
};

describe("getHoursToBeat", () => {
	it("gives the normal time in whole hours", () => {
		expect(getHoursToBeat(times(9.5, 17.2, 40.7))).toBe(17);
		expect(getHoursToBeat(times(null, 7.6, null))).toBe(8);
	});

	it("gives 0 for less than an hour, rather than rounding up", () => {
		expect(getHoursToBeat(times(null, 0.9, null))).toBe(0);
		expect(getHoursToBeat(times(null, 1, null))).toBe(1);
	});

	it("needs three submissions", () => {
		expect(getHoursToBeat(times(5, 10, 15, 2))).toBeNull();
		expect(getHoursToBeat(times(5, 10, 15, 3))).toBe(10);
		expect(getHoursToBeat(times(5, 10, 15, null))).toBeNull();
	});

	it("never stands in a rushed or complete time for the normal one", () => {
		expect(getHoursToBeat(times(12, null, 18.4))).toBeNull();
		expect(getHoursToBeat(times(null, 0, null))).toBeNull();
	});

	it("leaves out games without an end", () => {
		expect(getHoursToBeat(times(357, 1507, 5827))).toBeNull();
		expect(getHoursToBeat(times(null, 200, null))).toBe(200);
		expect(getHoursToBeat(times(null, 201, null))).toBeNull();
	});

	it("leaves out times that contradict each other, but not by a little", () => {
		// Grand Theft Auto: Vice City
		expect(getHoursToBeat(times(454.5, 124.4, 160.6))).toBeNull();
		// A Link to the Past
		expect(getHoursToBeat(times(null, 16.1, 8.5))).toBeNull();
		// Metal Gear Solid
		expect(getHoursToBeat(times(16.6, 12.2, null))).toBe(12);
	});
});
