import type { GameDetails } from "@backlogify/types";
import { createServerFn } from "@tanstack/react-start";
import { EXAMPLE_GAMES, type ExamplePile } from "../lib/example-pile";
import { backendApi } from "./backend-api";

// The home page waits for this, and is fine without it
const TIMEOUT_MS = 500;

const HOUR_MS = 60 * 60 * 1000;
// Until the backend has found every time, which it does in the background
const INCOMPLETE_MS = 5000;

let cached: { pile: Promise<ExamplePile>; until: number } | undefined;

/** What the home page's pile needs. One answer serves everyone for an hour. */
export const getExamplePile = createServerFn({ method: "GET" }).handler(
	async (): Promise<ExamplePile> => {
		if (cached && Date.now() < cached.until) return cached.pile;

		const entry = { pile: loadPile(), until: Date.now() + INCOMPLETE_MS };
		cached = entry;
		const pile = await entry.pile;
		const isComplete = EXAMPLE_GAMES.every(
			({ id }) => pile[id] && pile[id].hoursToBeat != null,
		);
		if (isComplete) entry.until = Date.now() + HOUR_MS;
		return pile;
	},
);

async function loadPile(): Promise<ExamplePile> {
	const pile: ExamplePile = {};
	await Promise.all(
		EXAMPLE_GAMES.map(async ({ id }) => {
			try {
				const { coverUrl, boxArtUrl, hoursToBeat } = await backendApi
					.get(`games/${id}`, { timeout: TIMEOUT_MS })
					.json<GameDetails>();
				pile[id] = { coverUrl, boxArtUrl, hoursToBeat };
			} catch {
				// Left out, which the page allows for
			}
		}),
	);
	return pile;
}
