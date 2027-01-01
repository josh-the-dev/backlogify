import {
	Injectable,
	Logger,
	ServiceUnavailableException,
} from "@nestjs/common";
import {
	parseSteamProfile,
	type AddUserGame,
	type ImportResult,
	type SteamGame,
	type SteamLibrary,
} from "@backlogify/types";
import { errorStack } from "../common/error-stack";
import { CoversService } from "../covers/covers.service";
import { UserGamesService } from "../user-games/user-games.service";
import { type SteamLink, SteamLinksService } from "./steam-links.service";
import { chooseRawgGame } from "./steam-matching";
import { type OwnedGame, SteamService } from "./steam.service";

interface Match {
	steamName: string;
	playedRecently: boolean;
	link: SteamLink;
}

/**
 * Lists the games on a Steam profile, and adds the chosen ones to a library.
 * Nothing about the profile is saved or logged.
 */
@Injectable()
export class SteamLibraryService {
	private readonly logger = new Logger(SteamLibraryService.name);

	constructor(
		private readonly steam: SteamService,
		private readonly links: SteamLinksService,
		private readonly covers: CoversService,
		private readonly userGames: UserGamesService,
	) {}

	get enabled(): boolean {
		return this.steam.enabled;
	}

	async getLibrary(profile: string): Promise<SteamLibrary> {
		const nothing = { games: [], pending: [], unmatched: [] };
		const steamId = await this.ask(() => this.findSteamId(profile));
		if (!steamId) return { status: "no-profile", ...nothing };
		const owned = await this.ask(() => this.steam.getOwnedGames(steamId));
		if (!owned) return { status: "private", ...nothing };

		const { matches, pending, unmatched } = await this.match(owned);
		return {
			status: "found",
			games: (await this.toGames(matches)).sort(byRecentThenName),
			pending: pending.sort(byName),
			unmatched: unmatched.sort(byName),
		};
	}

	/** Names and covers come from what we saved, never from the browser. */
	async importGames(
		userId: string,
		games: AddUserGame[],
	): Promise<ImportResult> {
		const wanted = new Map(games.map((game) => [game.externalServiceId, game]));
		const summaries = await this.links.getSummaries([...wanted.keys()]);
		const known = [...wanted.values()].flatMap((game) => {
			const summary = summaries.get(game.externalServiceId);
			// Whatever Steam sells runs on a PC, so this isn't a guess
			return summary ? { ...game, ...summary, platforms: ["pc" as const] } : [];
		});
		const added = await this.userGames.addMany(userId, known);
		return {
			added,
			alreadyOwned: known.length - added,
			unknown: wanted.size - known.length,
		};
	}

	private async findSteamId(profile: string): Promise<string | null> {
		const parsed = parseSteamProfile(profile);
		return parsed && this.steam.findSteamId(parsed);
	}

	private async ask<T>(question: () => Promise<T>): Promise<T> {
		try {
			return await question();
		} catch (error) {
			this.logger.error("Failed to ask Steam", errorStack(error));
			throw new ServiceUnavailableException("Steam didn't answer");
		}
	}

	private async match(owned: OwnedGame[]) {
		const links = await this.links.find(owned.map(({ appid }) => appid));
		const matches = new Map<string, Match>();
		const pending: string[] = [];
		const unmatched: string[] = [];

		for (const { appid, name, playtime_2weeks: recent = 0 } of owned) {
			const candidates = links.get(appid);
			const link = chooseRawgGame(name, candidates ?? []);
			if (link?.rawgId) {
				// Two Steam games can be one on RAWG, such as a game and its remaster
				const twin = matches.get(link.rawgId);
				matches.set(link.rawgId, {
					steamName: twin?.steamName ?? name,
					playedRecently: recent > 0 || (twin?.playedRecently ?? false),
					link,
				});
			} else if (!candidates || candidates.some((c) => !c.checkedAt)) {
				pending.push(name);
			} else {
				unmatched.push(name);
			}
		}
		return { matches: [...matches.values()], pending, unmatched };
	}

	private async toGames(matches: Match[]): Promise<SteamGame[]> {
		const games = await this.covers.addSaved(
			matches.map(({ link }) => ({
				id: Number(link.rawgId),
				name: link.name ?? "",
				coverUrl: link.coverUrl,
				releaseDate: link.released,
			})),
		);
		return matches.map(({ steamName, playedRecently }, i) => ({
			steamName,
			playedRecently,
			game: games[i],
		}));
	}
}

const byName = (a: string, b: string) =>
	a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });

const byRecentThenName = (a: SteamGame, b: SteamGame) =>
	Number(b.playedRecently) - Number(a.playedRecently) ||
	byName(a.steamName, b.steamName);
