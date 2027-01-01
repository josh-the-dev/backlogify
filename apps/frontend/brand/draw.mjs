// Draws every icon from mark.svg, and the picture shown when someone shares a
// link. Run it after changing either: node apps/frontend/brand/draw.mjs
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import satori from "satori";
import { BRAND } from "../src/lib/brand-colors.ts";
import { EXAMPLE_GAMES, FIRST_PICK } from "../src/lib/example-pile.ts";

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

// The picture for shared links. Names only: covers, and how long games take,
// aren't ours to pass on.
const box = (style, ...children) => ({
	type: "div",
	props: {
		style: { display: "flex", boxSizing: "border-box", ...style },
		children,
	},
});
const readFont = (file) => readFileSync(resolve(`@fontsource/${file}`));

const pile = EXAMPLE_GAMES.map(({ id, name }) => {
	const isPicked = id === FIRST_PICK;
	return box(
		{
			alignItems: "center",
			width: 424,
			height: 66,
			marginLeft: isPicked ? 56 : 0,
			padding: "0 22px",
			borderRadius: 4,
			fontSize: 29,
			background: isPicked ? BRAND.primary : BRAND.secondary,
			color: isPicked ? BRAND.primaryForeground : BRAND.foreground,
		},
		name,
	);
});
const share = box(
	{
		width: "100%",
		height: "100%",
		alignItems: "center",
		justifyContent: "space-between",
		padding: "0 60px",
		background: BRAND.background,
		color: BRAND.foreground,
		fontFamily: "Bricolage",
	},
	box(
		{
			flexDirection: "column",
			justifyContent: "space-between",
			width: 560,
			height: 416,
		},
		box(
			{ fontSize: 88, lineHeight: 0.95, letterSpacing: -3 },
			"Every game you swore you'd get to.",
		),
		box(
			{ alignItems: "center", gap: 16, fontSize: 36 },
			{
				type: "img",
				props: {
					src: `data:image/svg+xml;base64,${Buffer.from(mark).toString("base64")}`,
					width: 40,
					height: 40,
				},
			},
			"Backlogify",
		),
	),
	box({ flexDirection: "column", gap: 4, width: 480 }, ...pile),
);
const shareSvg = await satori(share, {
	width: 1200,
	height: 630,
	fonts: [
		{
			name: "Bricolage",
			data: readFont(
				"bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff2",
			),
			weight: 700,
		},
	],
});
const sharePng = toPng(shareSvg, 1200);
save("share.png", sharePng);
// Its old address, which is in links people have already shared
save("og-image.png", sharePng);
