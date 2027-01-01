import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { SteamProfile } from "@backlogify/types";

const API_URL = "https://api.steampowered.com";
const TIMEOUT_MS = 8_000;
const FOUND = 1;

export interface OwnedGame {
	appid: number;
	name: string;
	/** Minutes in the last two weeks, left out if there were none */
	playtime_2weeks?: number;
}

/**
 * Steam's Web API. Needs STEAM_API_KEY; without it Steam import is off. Errors
 * name the endpoint and what went wrong, never the key or anyone's Steam ID.
 */
@Injectable()
export class SteamService {
	private readonly apiKey: string;

	constructor(config: ConfigService) {
		this.apiKey = config.get<string>("STEAM_API_KEY") ?? "";
	}

	get enabled(): boolean {
		return Boolean(this.apiKey);
	}

	/** The profile's 64-bit ID, or null if nobody has that name. */
	async findSteamId(profile: SteamProfile): Promise<string | null> {
		if ("steamId" in profile) return profile.steamId;
		const { response } = await this.get<{
			response: { success: number; steamid?: string };
		}>("ISteamUser/ResolveVanityURL/v1", { vanityurl: profile.vanity });
		return response.success === FOUND ? (response.steamid ?? null) : null;
	}

	/**
	 * Null if Steam won't say, which is how it answers for private game details
	 * and for IDs nobody has. It sometimes does so for no clear reason, too.
	 */
	async getOwnedGames(steamId: string): Promise<OwnedGame[] | null> {
		const { response } = await this.get<{
			response: { game_count?: number; games?: OwnedGame[] };
		}>("IPlayerService/GetOwnedGames/v1", {
			steamid: steamId,
			include_appinfo: "1",
			include_played_free_games: "1",
			skip_unvetted_apps: "0",
		});
		if (response.games) return response.games.filter(({ name }) => name);
		return response.game_count === 0 ? [] : null;
	}

	private async get<T>(
		endpoint: string,
		params: Record<string, string>,
	): Promise<T> {
		const query = new URLSearchParams({ ...params, key: this.apiKey });
		try {
			const response = await fetch(`${API_URL}/${endpoint}/?${query}`, {
				signal: AbortSignal.timeout(TIMEOUT_MS),
			});
			if (!response.ok) throw new Error(String(response.status));
			return (await response.json()) as T;
		} catch (error) {
			// A new error, so nothing that holds the URL is passed on
			const reason = error instanceof Error ? error.message : "unknown";
			throw new Error(`Steam request failed (${endpoint}): ${reason}`);
		}
	}
}
