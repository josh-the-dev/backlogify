import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BRAND } from "./brand-colors";

const css = readFileSync("src/styles.css", "utf8");
const toVariable = (name: string) =>
	name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/** What a colour in styles.css is in sRGB, from 0 to 1. */
function readColor(variable: string) {
	const match = new RegExp(`--${variable}: oklch\\(([^)]*)\\)`).exec(css);
	if (!match) throw new Error(`No --${variable} in styles.css`);
	const [lightness, chroma, hue] = match[1].split(" ").map(Number);
	const angle = (hue * Math.PI) / 180;
	const a = chroma * Math.cos(angle);
	const b = chroma * Math.sin(angle);
	const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	].map((value) => Math.min(1, Math.max(0, value)));
}

function toHex(color: number[]) {
	const channels = color.map((value) => {
		const encoded =
			value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
		return Math.round(encoded * 255)
			.toString(16)
			.padStart(2, "0");
	});
	return `#${channels.join("")}`;
}

function contrast(one: string, other: string) {
	const [dark, light] = [one, other]
		.map((variable) => {
			const [r, g, b] = readColor(variable);
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		})
		.sort((a, b) => a - b);
	return (light + 0.05) / (dark + 0.05);
}

describe("brand colours", () => {
	it.each(Object.entries(BRAND))("%s matches styles.css", (name, hex) => {
		expect(hex).toBe(toHex(readColor(toVariable(name))));
	});

	it("are the only ones in the icons and the manifest", () => {
		const files = [
			...readdirSync("brand").map((file) => `brand/${file}`),
			...readdirSync("public").map((file) => `public/${file}`),
		].filter((file) => /\.(svg|json)$/.test(file));
		const used = files.flatMap(
			(file) => readFileSync(file, "utf8").match(/#[0-9a-f]{3,8}\b/gi) ?? [],
		);

		expect(used.length).toBeGreaterThan(0);
		for (const color of used) expect(Object.values(BRAND)).toContain(color);
	});

	it.each([
		["foreground", "background"],
		["muted-foreground", "background"],
		["muted-foreground", "card"],
		["muted-foreground", "secondary"],
		["primary", "background"],
		["primary", "secondary"],
		["primary-foreground", "primary"],
	])("%s is readable on %s", (text, surface) => {
		expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
	});
});
