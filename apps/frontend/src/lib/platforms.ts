import {
	PLATFORMS,
	toPlatforms,
	type Platform,
	type UserGame,
} from "@backlogify/types";

interface Labels {
	label: string;
	/** For where there is little room */
	short: string;
	/** As it reads after "on", if the name alone doesn't */
	inSentence?: string;
}

const LABELS: Record<Platform, Labels> = {
	pc: { label: "PC", short: "PC" },
	ps5: { label: "PlayStation 5", short: "PS5" },
	ps4: { label: "PlayStation 4", short: "PS4" },
	"xbox-series": { label: "Xbox Series X|S", short: "Xbox Series" },
	"xbox-one": { label: "Xbox One", short: "Xbox One" },
	"switch-2": { label: "Nintendo Switch 2", short: "Switch 2" },
	switch: { label: "Nintendo Switch", short: "Switch" },
	mobile: { label: "Mobile", short: "Mobile", inSentence: "mobile" },
	older: {
		label: "Older console",
		short: "Older console",
		inSentence: "an older console",
	},
	other: { label: "Other", short: "Other", inSentence: "another platform" },
};

export const platformLabel = (platform: Platform) => LABELS[platform].label;

/** What goes after "on": "PC, Switch and an older console". */
export function inSentence(platforms: Platform[]): string {
	const names = platforms.map((platform) => {
		const { label, short, inSentence } = LABELS[platform];
		return inSentence ?? (platforms.length > 1 ? short : label);
	});
	const last = names.pop() ?? "";
	return names.length > 0 ? `${names.join(", ")} and ${last}` : last;
}

/** "PC, Switch" */
export const shortNames = (platforms: Platform[]) =>
	platforms.map((platform) => LABELS[platform].short).join(", ");

/** "PC, Nintendo Switch" */
export const fullNames = (platforms: Platform[]) =>
	platforms.map(platformLabel).join(", ");

/** None, too, if the backend is still the one that doesn't know platforms. */
export const getPlatforms = (game: Pick<UserGame, "platforms">): Platform[] =>
	game.platforms ?? [];

/**
 * Whether the backend can save platforms. For about a minute after a deploy it
 * may not, and would refuse an update that mentions them.
 */
export const canSetPlatforms = (games: UserGame[]) =>
	games.every((game) => game.platforms != null);

/** The platforms any of these games are on, in the order they are listed. */
export const platformsIn = (games: UserGame[]) =>
	toPlatforms([...new Set(games.flatMap(getPlatforms))]);

/** What RAWG calls them. Ones missing here are older consoles or the web. */
const RAWG_NAMES: Record<string, Platform> = {
	PC: "pc",
	macOS: "pc",
	Linux: "pc",
	"PlayStation 5": "ps5",
	"PlayStation 4": "ps4",
	"Xbox Series S/X": "xbox-series",
	"Xbox One": "xbox-one",
	"Nintendo Switch 2": "switch-2",
	"Nintendo Switch": "switch",
	iOS: "mobile",
	Android: "mobile",
};
const OLDER =
	/^(PlayStation( 2| 3)?|PSP|PS Vita|Xbox( 360)?|Wii( U)?|Nintendo (DSi?|3DS|64)|GameCube|Game Boy.*|S?NES|SEGA .*|Genesis|Game Gear|Dreamcast|Atari .*|Jaguar|Commodore.*|3DO|Neo Geo)$/;

/**
 * Every platform, with the ones RAWG lists for a game first. RAWG can be wrong
 * or have none, so it never decides what can be chosen.
 */
export function platformsFor(rawgNames: string[] = []): Platform[] {
	const listed = rawgNames.flatMap(
		(name) => RAWG_NAMES[name] ?? (OLDER.test(name) ? "older" : []),
	);
	return [
		...toPlatforms(listed),
		...PLATFORMS.filter((platform) => !listed.includes(platform)),
	];
}
