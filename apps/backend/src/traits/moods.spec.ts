import { MOODS } from "@backlogify/types";
import { getMoods } from "./moods";

const moodsOf = (tags: string[], genres: string[] = []) =>
	getMoods({ genres, tags });

describe("getMoods", () => {
	it("gives the reasons, the most telling first and at most three", () => {
		expect(
			moodsOf(["emotional", "multiple-endings", "story-rich", "drama"]),
		).toEqual({ story: ["story rich", "multiple endings", "emotional"] });
	});

	it("gives the same reason once, whatever it is called", () => {
		expect(moodsOf(["cooperative", "co-op"])).toEqual({ friends: ["co-op"] });
		expect(moodsOf(["puzzle"], ["puzzle"])).toEqual({ think: ["puzzle"] });
	});

	it("finds several moods in one game", () => {
		expect(
			Object.keys(moodsOf(["open-world", "funny"], ["strategy"])).sort(),
		).toEqual(["explore", "funny", "think"]);
	});

	it.each(["horror", "fps", "difficult"])(
		"doesn't call a game tagged %s relaxing",
		(tag) => {
			expect(moodsOf(["casual", "cute"])).toHaveProperty("relaxing");
			expect(moodsOf(["casual", "cute", tag])).not.toHaveProperty("relaxing");
		},
	);

	it("says nothing when it can't tell", () => {
		expect(moodsOf([], [])).toEqual({});
		expect(moodsOf(["singleplayer", "great-soundtrack"], ["action"])).toEqual(
			{},
		);
	});

	it("can find every mood", () => {
		const found = moodsOf(
			["story-rich", "casual", "open-world", "puzzle", "funny", "co-op"],
			["racing"],
		);
		expect(
			new Set([...Object.keys(found), ...Object.keys(moodsOf(["horror"]))]),
		).toEqual(new Set(MOODS));
	});
});
