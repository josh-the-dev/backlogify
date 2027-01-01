// Draws every icon from mark.svg, and the picture shown when someone shares a
// link. Run it after changing either: node apps/frontend/brand/draw.mjs
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { BRAND } from "../src/lib/brand-colors.ts";

const { resolve } = createRequire(import.meta.url);
const save = (name, data) =>
	writeFileSync(join(import.meta.dirname, "../public", name), data);

await initWasm(readFileSync(resolve("@resvg/resvg-wasm/index_bg.wasm")));
const mark = readFileSync(join(import.meta.dirname, "mark.svg"), "utf8");
const cases = mark.match(/<rect[^>]*>/g).join("\n  ");

/**
 * The mark on a dark tile. Phones cut their own corners, so theirs are square.
 * Android may also crop to a circle, which needs more room around the mark.
 */
function drawTile({ corner = 7, scale = 1 } = {}) {
	const inset = 16 - 16 * scale;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="${corner}" fill="${BRAND.secondary}"/>
  <g transform="translate(${inset} ${inset}) scale(${scale})">
  ${cases}
  </g>
</svg>
`;
}

const toPng = (svg, width) =>
	new Resvg(svg, { fitTo: { mode: "width", value: width } }).render().asPng();

/** An .ico file is a list of pictures, which can be PNGs. */
function toIco(pictures) {
	const header = Buffer.alloc(6 + 16 * pictures.length);
	header.writeUInt16LE(1, 2);
	header.writeUInt16LE(pictures.length, 4);
	let offset = header.length;
	pictures.forEach(({ size, png }, i) => {
		const entry = 6 + 16 * i;
		header.writeUInt8(size, entry);
		header.writeUInt8(size, entry + 1);
		header.writeUInt16LE(1, entry + 4);
		header.writeUInt16LE(32, entry + 6);
		header.writeUInt32LE(png.length, entry + 8);
		header.writeUInt32LE(offset, entry + 12);
		offset += png.length;
	});
	return Buffer.concat([header, ...pictures.map(({ png }) => png)]);
}

const tile = drawTile();
const icon192 = toPng(tile, 192);
const icon512 = toPng(tile, 512);
save("icon.svg", tile);
save("icon-192.png", icon192);
save("icon-512.png", icon512);
save("icon-maskable-512.png", toPng(drawTile({ corner: 0, scale: 0.8 }), 512));
save("apple-touch-icon.png", toPng(drawTile({ corner: 0, scale: 0.9 }), 180));
save(
	"favicon.ico",
	toIco([16, 32, 48].map((size) => ({ size, png: toPng(tile, size) }))),
);

// The old addresses, which search engines and installed apps still ask for
save("favicon.svg", tile);
save("logo192.png", icon192);
save("logo512.png", icon512);
