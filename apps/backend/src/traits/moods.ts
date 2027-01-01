import type { Mood } from "@backlogify/types";

/** What RAWG says about a game, as slugs. */
export interface Traits {
	genres: string[];
	tags: string[];
}

interface Rule {
	tags: string[];
	/** Few, as RAWG's genres are vague: most of its games are "action" */
	genres?: string[];
	/** Tags that rule the mood out, whatever else the game has */
	not?: string[];
}

const SCARY = ["horror", "survival-horror", "psychological-horror"];

// The most telling tags first, as those are the ones people see. RAWG's players
// write the tags, so some are wrong, and some games have hardly any.
const RULES: Record<Mood, Rule> = {
	story: {
		tags: [
			"story-rich",
			"choices-matter",
			"multiple-endings",
			"visual-novel",
			"interactive-fiction",
			"narrative",
			"narration",
			"emotional",
			"drama",
			"jrpg",
		],
	},
	relaxing: {
		tags: [
			"relaxing",
			"cozy",
			"wholesome",
			"farming-sim",
			"farming",
			"life-sim",
			"cute",
			"family-friendly",
			"casual",
		],
		genres: ["casual", "family"],
		// Players call some shooters, fighting games and adult games "casual" or
		// "cute"
		not: [
			...SCARY,
			"gore",
			"violent",
			"difficult",
			"fast-paced",
			"fps",
			"fighting",
			"pvp",
			"nudity",
			"sexual-content",
		],
	},
	intense: {
		tags: [
			"fast-paced",
			"bullet-hell",
			"hack-and-slash",
			"shoot-em-up",
			"beat-em-up",
			"souls-like",
			"difficult",
			"fps",
			"third-person-shooter",
		],
		genres: ["fighting", "shooter", "racing"],
	},
	explore: {
		tags: ["open-world", "exploration", "metroidvania", "sandbox"],
	},
	think: {
		tags: [
			"puzzle",
			"puzzle-platformer",
			"detective",
			"turn-based-strategy",
			"turn-based-tactics",
			"turn-based",
			"rts",
			"tactical",
			"city-builder",
			"management",
			"logic",
			"point-click",
		],
		genres: ["puzzle", "strategy", "board-games", "card"],
	},
	scary: { tags: SCARY },
	funny: { tags: ["funny", "comedy", "parody", "dark-humor", "satire"] },
	friends: {
		tags: [
			"local-co-op",
			"online-co-op",
			"co-op",
			"cooperative",
			"split-screen",
			"local-multiplayer",
			"party-game",
			"party",
		],
	},
};

/** How many tags to show as the reason for a pick */
const MAX_REASONS = 3;

// Where the slug itself reads badly
const LABELS: Record<string, string> = {
	"beat-em-up": "beat 'em up",
	"board-games": "board game",
	"co-op": "co-op",
	cooperative: "co-op",
	fps: "first-person shooter",
	jrpg: "JRPG",
	"local-co-op": "local co-op",
	"online-co-op": "online co-op",
	"point-click": "point and click",
	rts: "real-time strategy",
	"shoot-em-up": "shoot 'em up",
	"souls-like": "Souls-like",
};
const toLabel = (slug: string) => LABELS[slug] ?? slug.replaceAll("-", " ");

/** The moods a game fits, each with the tags that say so. */
export function getMoods({
	genres,
	tags,
}: Traits): Partial<Record<Mood, string[]>> {
	const moods: Partial<Record<Mood, string[]>> = {};
	for (const [mood, rule] of Object.entries(RULES) as [Mood, Rule][]) {
		if (rule.not?.some((slug) => tags.includes(slug))) continue;
		const reasons = new Set(
			[
				...rule.tags.filter((slug) => tags.includes(slug)),
				...(rule.genres ?? []).filter((slug) => genres.includes(slug)),
			].map(toLabel),
		);
		if (reasons.size > 0) moods[mood] = [...reasons].slice(0, MAX_REASONS);
	}
	return moods;
}
