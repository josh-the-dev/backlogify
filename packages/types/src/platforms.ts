import { z } from "zod";

/**
 * What a game can be played on: the machine, never the store. In the order they
 * are listed and saved. PC covers Windows, Mac, Linux and the Steam Deck.
 */
export const PLATFORMS = [
	"pc",
	"ps5",
	"ps4",
	"xbox-series",
	"xbox-one",
	"switch-2",
	"switch",
	"mobile",
	"older",
	"other",
] as const;
export const platformSchema = z.enum(PLATFORMS).meta({ example: "switch" });
export type Platform = z.output<typeof platformSchema>;

/** Each platform once, in the order they are listed. */
export function toPlatforms(platforms: readonly Platform[]): Platform[] {
	return PLATFORMS.filter((platform) => platforms.includes(platform));
}
