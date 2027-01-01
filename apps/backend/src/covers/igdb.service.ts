import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { setTimeout as sleep } from "node:timers/promises";
import { IGDB_GAME_FIELDS, type IgdbGame } from "./cover-matching";

const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const API_URL = "https://api.igdb.com/v4";
const TIMEOUT_MS = 10_000;
// IGDB allows 4 requests a second. One at a time also keeps us far from its
// other limit, 8 open at once.
const SPACING_MS = 275;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The most results IGDB gives in one answer */
export const MAX_RESULTS = 500;

const STEAM = 1;
// Main games, bundles (which include collections), standalone expansions,
// remakes, remasters, expanded games and ports. Not DLC, mods or updates.
const WHOLE_GAMES = "(0,3,4,8,9,10,11)";

/** How long a game takes, in seconds. Averages of what people submitted. */
export interface IgdbTimes {
	game_id: number;
	/** To the credits, skipping most extras */
	hastily?: number | null;
	/** With some extras */
	normally?: number | null;
	/** Everything there is to do */
	completely?: number | null;
	/** How many people submitted any of them */
	count?: number | null;
}

const quoted = (text: string) => `"${text.replace(/["\\]/g, " ").trim()}"`;

/**
 * IGDB, for box art and times to beat only. Needs IGDB_CLIENT_ID and IGDB_CLIENT_SECRET; without
 * them it is off. Errors name the endpoint and status, never keys or tokens.
 */
@Injectable()
export class IgdbService {
	private readonly logger = new Logger(IgdbService.name);
	private readonly clientId: string;
	private readonly clientSecret: string;
	private token: { value: string; expiresAt: number } | null = null;
	private queue: Promise<unknown> = Promise.resolve();
	private closed = false;

	constructor(config: ConfigService) {
		this.clientId = config.get<string>("IGDB_CLIENT_ID") ?? "";
		this.clientSecret = config.get<string>("IGDB_CLIENT_SECRET") ?? "";
	}

	get enabled(): boolean {
		return Boolean(this.clientId && this.clientSecret);
	}

	/** Refuses everything still waiting, so a shutdown doesn't wait for it. */
	close(): void {
		this.closed = true;
	}

	/** Games by their slug on IGDB. */
	findBySlugs(slugs: string[]): Promise<IgdbGame[]> {
		return this.findGames(`slug = (${slugs.map(quoted).join(",")})`, slugs);
	}

	findByIds(ids: number[]): Promise<IgdbGame[]> {
		return this.findGames(`id = (${ids.join(",")})`, ids);
	}

	/** At most MAX_RESULTS at a time. Games without times are left out. */
	async findTimes(ids: number[]): Promise<IgdbTimes[]> {
		if (ids.length === 0) return [];
		return this.query<IgdbTimes>(
			"game_time_to_beats",
			`fields game_id,hastily,normally,completely,count; where game_id = (${ids.join(",")}); limit ${MAX_RESULTS};`,
		);
	}

	async findBySteamApp(appId: string): Promise<IgdbGame[]> {
		const links = await this.query<{ game: number }>(
			"external_games",
			`fields game; where external_game_source = ${STEAM} & uid = ${quoted(appId)}; limit 20;`,
		);
		return this.findByIds([...new Set(links.map(({ game }) => game))]);
	}

	searchByName(name: string): Promise<IgdbGame[]> {
		const withoutYear = name.replace(/\((19|20)\d\d\)/g, " ");
		return this.query<IgdbGame>(
			"games",
			`search ${quoted(withoutYear)}; ${IGDB_GAME_FIELDS} where version_parent = null & game_type = ${WHOLE_GAMES}; limit 50;`,
		);
	}

	private async findGames(
		where: string,
		wanted: unknown[],
	): Promise<IgdbGame[]> {
		if (wanted.length === 0) return [];
		return this.query<IgdbGame>(
			"games",
			`${IGDB_GAME_FIELDS} where ${where}; limit ${MAX_RESULTS};`,
		);
	}

	/** Runs queries one after another, with a pause between them. */
	private query<T>(endpoint: string, body: string): Promise<T[]> {
		const result = this.queue.then(() => this.send<T>(endpoint, body));
		this.queue = result.catch(() => {}).then(() => sleep(SPACING_MS));
		return result;
	}

	private async send<T>(endpoint: string, body: string): Promise<T[]> {
		if (this.closed) throw new Error("Shutting down");
		const request = async () =>
			fetch(`${API_URL}/${endpoint}`, {
				method: "POST",
				headers: {
					"Client-ID": this.clientId,
					Authorization: `Bearer ${await this.getToken()}`,
				},
				body,
				signal: AbortSignal.timeout(TIMEOUT_MS),
			});

		let response = await request();
		if (response.status === 401) {
			// Tokens can be withdrawn before they expire
			this.token = null;
			response = await request();
		}
		if (!response.ok) {
			throw new Error(`IGDB request failed (${endpoint}): ${response.status}`);
		}
		return (await response.json()) as T[];
	}

	private async getToken(): Promise<string> {
		if (this.token && this.token.expiresAt > Date.now()) {
			return this.token.value;
		}
		this.logger.log("Asking Twitch for a new IGDB token");
		const response = await fetch(TOKEN_URL, {
			method: "POST",
			body: new URLSearchParams({
				client_id: this.clientId,
				client_secret: this.clientSecret,
				grant_type: "client_credentials",
			}),
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!response.ok) {
			throw new Error(`IGDB token request failed: ${response.status}`);
		}
		const { access_token: value, expires_in: seconds } =
			(await response.json()) as { access_token: string; expires_in: number };
		// They last about 60 days. A day early, so one never expires mid-use.
		this.token = { value, expiresAt: Date.now() + seconds * 1000 - DAY_MS };
		return value;
	}
}
