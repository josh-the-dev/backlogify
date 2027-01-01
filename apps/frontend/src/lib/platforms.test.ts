import { PLATFORMS } from "@backlogify/types";
import { expect, it } from "vitest";
import { inSentence, platformsFor } from "./platforms";

it.each([
	[["switch"], "Nintendo Switch"],
	[["pc", "ps5"], "PC and PS5"],
	[["pc", "switch", "older"], "PC, Switch and an older console"],
	[["other"], "another platform"],
] as const)("reads %j in a sentence", (platforms, text) => {
	expect(inSentence([...platforms])).toBe(text);
});

it("offers RAWG's platforms first, and always all of them", () => {
	const offered = platformsFor(["Nintendo Switch", "macOS", "PC", "SNES"]);

	expect(offered.slice(0, 3)).toEqual(["pc", "switch", "older"]);
	expect([...offered].sort()).toEqual([...PLATFORMS].sort());
});

it.each([[[]], [undefined], [["Ouya", "Web"]]])(
	"offers the usual order when RAWG says %j",
	(names) => expect(platformsFor(names)).toEqual([...PLATFORMS]),
);
