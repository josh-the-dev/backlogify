import "@tanstack/react-start/server-only";
import type { YearGame, YearReview } from "@backlogify/types";
import displayExt from "@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-ext-700-normal.woff2?inline";
import display from "@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff2?inline";
import bodyExt from "@fontsource/figtree/files/figtree-latin-ext-500-normal.woff2?inline";
import body from "@fontsource/figtree/files/figtree-latin-500-normal.woff2?inline";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import resvgWasm from "@resvg/resvg-wasm/index_bg.wasm?url&inline";
import type { ReactNode } from "react";
import satori, { type SatoriOptions } from "satori";
import mark from "../../brand/mark.svg?inline";
import { BRAND } from "../lib/brand-colors";
import { formatFinishDate } from "../lib/finish-date";
import { countGames, summarizeYear } from "../lib/year-in-review";

// The card for a year in review, as a picture. It has no covers: RAWG doesn't
// own its pictures and allows no redistribution, and IGDB's rules are unclear.

const DISPLAY = "Bricolage, Bricolage Ext";
const BODY = "Figtree, Figtree Ext";

const SIZES = {
	/** What link previews use */
	wide: { width: 1200, height: 630 },
	/** Fits phone stories */
	tall: { width: 1080, height: 1350 },
};

// Inlined as data URLs, so the build needs no files beside it
const toBytes = (dataUrl: string) =>
	Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");

const fonts: SatoriOptions["fonts"] = [
	{ name: "Bricolage", data: toBytes(display), weight: 700 },
	{ name: "Bricolage Ext", data: toBytes(displayExt), weight: 700 },
	{ name: "Figtree", data: toBytes(body), weight: 500 },
	{ name: "Figtree Ext", data: toBytes(bodyExt), weight: 500 },
];

const ready = initWasm(toBytes(resvgWasm));

/** Whether the fonts have every letter. Missing ones would leave a gap. */
async function canWrite(text: string): Promise<boolean> {
	let isMissing = false;
	await satori(
		<div style={{ display: "flex", fontFamily: DISPLAY }}>{text}</div>,
		{
			width: 2000,
			height: 100,
			fonts,
			loadAdditionalAsset: async () => {
				isMissing = true;
				return [];
			},
		},
	);
	return !isMissing;
}

export async function drawYearCard(
	review: YearReview,
	options: { size: keyof typeof SIZES; isOver: boolean },
): Promise<Uint8Array<ArrayBuffer>> {
	const size = SIZES[options.size];
	const svg = await satori(
		await layOut(review, options.size === "tall", options.isOver),
		{ ...size, fonts },
	);
	await ready;
	return new Uint8Array(new Resvg(svg).render().asPng());
}

async function layOut(review: YearReview, isTall: boolean, isOver: boolean) {
	const { games, stats } = summarizeYear(review.games, review.year);
	const owner = review.username ? `${review.username}'s` : "My";
	const writable = async (game: YearGame | null) =>
		game && (await canWrite(game.name)) ? game : null;

	// With only one or two, the games are the news
	const named = stats ? [] : await Promise.all(games.map(writable));
	const showNames = named.length > 0 && named.every((game) => game !== null);
	const first = stats && (await writable(stats.first));
	const last = stats && (await writable(stats.last));

	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				justifyContent: "space-between",
				width: "100%",
				height: "100%",
				boxSizing: "border-box",
				padding: isTall ? 80 : 60,
				background: BRAND.background,
				color: BRAND.foreground,
				fontFamily: BODY,
			}}
		>
			<div
				style={{
					display: "flex",
					fontFamily: DISPLAY,
					// The longest usernames still fit on one line
					fontSize: owner.length > 20 ? 40 : 52,
					color: BRAND.primary,
				}}
			>
				{`${owner} ${review.year}${isOver ? "" : " so far"}`}
			</div>
			{showNames ? (
				<Names games={named} isTall={isTall} />
			) : (
				<Count
					count={games.length}
					distinct={countGames(games)}
					months={stats?.months ?? null}
					isTall={isTall}
				/>
			)}
			{(first || last) && (
				<div style={{ display: "flex", gap: 40 }}>
					{first && <Milestone label="First" game={first} />}
					{last && (
						<Milestone label={isOver ? "Last" : "Most recent"} game={last} />
					)}
				</div>
			)}
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "flex-end",
				}}
			>
				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: 14,
						fontFamily: DISPLAY,
						fontSize: 32,
					}}
				>
					<img src={mark} alt="" width={34} height={34} />
					backlogify.app
				</div>
				<div
					style={{
						display: "flex",
						fontSize: 20,
						color: BRAND.mutedForeground,
					}}
				>
					Game data from RAWG
				</div>
			</div>
		</div>
	);
}

function Names({ games, isTall }: { games: YearGame[]; isTall: boolean }) {
	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				gap: isTall ? 56 : 24,
			}}
		>
			<div
				style={{ display: "flex", fontSize: 32, color: BRAND.mutedForeground }}
			>
				Finished
			</div>
			{games.map((game, i) => (
				<div
					// The same game can be there twice
					key={i}
					style={{ display: "flex", flexDirection: "column" }}
				>
					<Line
						lines={games.length === 1 || isTall ? 2 : 1}
						style={{
							fontFamily: DISPLAY,
							fontSize: games.length === 1 ? 96 : 64,
							lineHeight: 1.1,
						}}
					>
						{game.name}
					</Line>
					<div
						style={{
							display: "flex",
							fontSize: 28,
							color: BRAND.mutedForeground,
						}}
					>
						{formatFinishDate(game.finishedAt)}
					</div>
				</div>
			))}
		</div>
	);
}

function Count({
	count,
	distinct,
	months,
	isTall,
}: {
	/** Finishes, which can be more than the games */
	count: number;
	distinct: number;
	months: number[] | null;
	isTall: boolean;
}) {
	const games = distinct === 1 ? "game" : "games";
	const unit =
		distinct < count ? `finishes, ${distinct} ${games}` : `${games} finished`;

	return (
		<div
			style={{
				display: "flex",
				flexDirection: isTall ? "column" : "row",
				alignItems: isTall ? "stretch" : "flex-end",
				justifyContent: "space-between",
				gap: isTall ? 72 : 56,
			}}
		>
			<div style={{ display: "flex", flexDirection: "column" }}>
				<div
					style={{
						display: "flex",
						fontFamily: DISPLAY,
						fontSize: (isTall ? 320 : 200) * (count > 999 ? 0.7 : 1),
						lineHeight: 0.9,
					}}
				>
					{String(count)}
				</div>
				<div style={{ display: "flex", fontFamily: DISPLAY, fontSize: 40 }}>
					{unit}
				</div>
			</div>
			{months && <Months months={months} isTall={isTall} />}
		</div>
	);
}

function Months({ months, isTall }: { months: number[]; isTall: boolean }) {
	const most = Math.max(...months);
	const tallest = isTall ? 280 : 170;

	return (
		<div style={{ display: "flex", gap: isTall ? 16 : 10 }}>
			{months.map((count, month) => (
				<div
					key={month}
					style={{
						display: "flex",
						flexDirection: "column",
						justifyContent: "flex-end",
						alignItems: "center",
						width: isTall ? 62 : 44,
						fontSize: 22,
					}}
				>
					{count > 0 && <div style={{ display: "flex" }}>{String(count)}</div>}
					<div
						style={{
							display: "flex",
							width: "100%",
							height: count > 0 ? (count / most) * tallest : 3,
							marginTop: 6,
							background: count > 0 ? BRAND.primary : BRAND.border,
							borderRadius: count > 0 ? "6px 6px 0 0" : 0,
						}}
					/>
					<div
						style={{
							display: "flex",
							marginTop: 8,
							color: BRAND.mutedForeground,
						}}
					>
						{"JFMAMJJASOND"[month]}
					</div>
				</div>
			))}
		</div>
	);
}

function Milestone({ label, game }: { label: string; game: YearGame }) {
	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				flex: 1,
				// Long names are cut short rather than widening the card
				minWidth: 0,
			}}
		>
			<div
				style={{ display: "flex", fontSize: 24, color: BRAND.mutedForeground }}
			>
				{label}
			</div>
			<Line lines={1} style={{ fontSize: 34 }}>
				{game.name}
			</Line>
		</div>
	);
}

/** Text cut short with an ellipsis if it is too long. */
function Line({
	lines,
	style,
	children,
}: {
	lines: number;
	style: React.CSSProperties;
	children: ReactNode;
}) {
	return (
		<div style={{ ...style, display: "block", lineClamp: lines }}>
			{children}
		</div>
	);
}
