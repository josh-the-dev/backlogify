import { describe, expect, it } from "vitest";
import { parseSteamProfile } from "./steam";

const ID = "76561197960287930";

describe("parseSteamProfile", () => {
	it.each([
		ID,
		` ${ID} `,
		`https://steamcommunity.com/profiles/${ID}`,
		`steamcommunity.com/profiles/${ID}/games/?tab=all`,
		`http://www.steamcommunity.com/profiles/${ID}/`,
	])("finds the ID in %s", (text) => {
		expect(parseSteamProfile(text)).toEqual({ steamId: ID });
	});

	it.each([
		"gaben",
		"https://steamcommunity.com/id/gaben",
		"https://steamcommunity.com/id/gaben/",
		"steamcommunity.com/id/gaben?l=english",
		"HTTPS://STEAMCOMMUNITY.COM/ID/gaben/games",
	])("finds the custom name in %s", (text) => {
		expect(parseSteamProfile(text)).toEqual({ vanity: "gaben" });
	});

	it("takes a custom name made of digits as a name", () => {
		expect(parseSteamProfile(`steamcommunity.com/id/${ID}`)).toEqual({
			vanity: ID,
		});
	});

	it.each([
		"",
		"a",
		"two words",
		"https://steamcommunity.com/profiles/123",
		"https://steamcommunity.com/app/620",
		"https://evil.example/id/gaben",
		"https://evil.example/steamcommunity.com/id/gaben",
		"https://steamcommunity.com.evil.example/id/gaben",
		"gaben&key=1",
	])("refuses %j", (text) => {
		expect(parseSteamProfile(text)).toBeNull();
	});
});
