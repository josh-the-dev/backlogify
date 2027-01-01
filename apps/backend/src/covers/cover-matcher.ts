import { HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { RawgService } from "../rawg/rawg.service";
import {
	chooseGame,
	type CoverMatch,
	hasSameName,
	type IgdbGame,
	type RawgFacts,
	toMatch,
} from "./cover-matching";
import { IgdbService } from "./igdb.service";
import { WikidataService } from "./wikidata.service";

/** A game to match. Lists already say what RAWG knows; libraries don't. */
export interface CoverRequest {
	id: string;
	facts?: Omit<RawgFacts, "id">;
	/** Worth a RAWG request to find its Steam page */
	inLibrary: boolean;
	/** Saves asking RAWG for it */
	steamAppId?: string;
}

export interface CoverResult {
	id: string;
	/** Null if RAWG no longer has the game */
	name: string | null;
	match: CoverMatch | null;
	steamChecked: boolean;
}

const isNotFound = (error: unknown) =>
	error instanceof HttpException && error.getStatus() === HttpStatus.NOT_FOUND;

const RAWG_FAILED = Symbol("RAWG failed");

/** RawgService throws HttpExceptions. The others here throw plain errors. */
async function unlessRawgFails<T>(
	ask: () => Promise<T>,
): Promise<T | typeof RAWG_FAILED> {
	try {
		return await ask();
	} catch (error) {
		if (error instanceof HttpException) return RAWG_FAILED;
		throw error;
	}
}

/** Finds the same game on IGDB: by Wikidata, then Steam, then name and year. */
@Injectable()
export class CoverMatcher {
	constructor(
		private readonly rawg: RawgService,
		private readonly igdb: IgdbService,
		private readonly wikidata: WikidataService,
	) {}

	/**
	 * Throws if Wikidata or IGDB can't be reached, and leaves out games RAWG
	 * doesn't answer about, rather than calling a game unmatched when nobody
	 * could look.
	 */
	async match(requests: CoverRequest[]): Promise<CoverResult[]> {
		const games: { request: CoverRequest; facts: RawgFacts | null }[] = [];
		for (const request of requests) {
			const facts = await unlessRawgFails(() => this.getFacts(request));
			if (facts !== RAWG_FAILED) games.push({ request, facts });
		}

		const slugs = games.flatMap(({ facts }) => facts?.slug ?? []);
		const links = await this.wikidata.findIgdbSlugs(slugs);
		const linked = new Map(
			(
				await this.igdb.findBySlugs([...new Set([...links.values()].flat())])
			).map((game) => [game.slug, game]),
		);

		const results: CoverResult[] = [];
		for (const { request, facts } of games) {
			const { id, inLibrary } = request;
			if (!facts) {
				results.push({ id, name: null, match: null, steamChecked: inLibrary });
				continue;
			}
			const candidates = (links.get(facts.slug ?? "") ?? []).flatMap(
				(slug) => linked.get(slug) ?? [],
			);
			const found = await unlessRawgFails(() =>
				this.matchOne(facts, candidates, request),
			);
			if (found !== RAWG_FAILED) {
				results.push({ id, name: facts.name, ...found });
			}
		}
		return results;
	}

	private async matchOne(
		game: RawgFacts,
		onWikidata: IgdbGame[],
		{ inLibrary, steamAppId }: CoverRequest,
	): Promise<Pick<CoverResult, "match" | "steamChecked">> {
		const fromLinks = async (
			candidates: IgdbGame[],
			foundBy: "wikidata" | "steam",
		) => {
			const main = await this.toMainGames(game, candidates);
			return toMatch(game, chooseGame(game, main, foundBy), foundBy);
		};

		const wikidata = await fromLinks(onWikidata, "wikidata");
		if (wikidata) return { match: wikidata, steamChecked: false };

		if (inLibrary) {
			const appId = steamAppId ?? (await this.getSteamApp(game.id));
			const onSteam = appId ? await this.igdb.findBySteamApp(appId) : [];
			const steam = await fromLinks(onSteam, "steam");
			if (steam) return { match: steam, steamChecked: true };
		}

		// Only an exact year counts, so there is nothing to find without one
		const found = game.released ? await this.igdb.searchByName(game.name) : [];
		return {
			match: toMatch(game, chooseGame(game, found, "name"), "name"),
			steamChecked: inLibrary,
		};
	}

	/** Swaps special editions for the main game, unless RAWG means the edition. */
	private async toMainGames(
		game: RawgFacts,
		candidates: IgdbGame[],
	): Promise<IgdbGame[]> {
		const isEdition = (candidate: IgdbGame) =>
			candidate.version_parent !== undefined && !hasSameName(game, candidate);
		const parents = candidates
			.filter(isEdition)
			.flatMap((candidate) => candidate.version_parent ?? []);
		const main = [
			...candidates.filter((candidate) => !isEdition(candidate)),
			...(await this.igdb.findByIds([...new Set(parents)])),
		];
		return [...new Map(main.map((item) => [item.id, item])).values()];
	}

	private async getFacts(request: CoverRequest): Promise<RawgFacts | null> {
		if (request.facts) return { id: request.id, ...request.facts };
		try {
			const game = await this.rawg.getGameDetails(request.id);
			return {
				id: request.id,
				slug: game.slug,
				name: game.name,
				released: game.released ?? null,
			};
		} catch (error) {
			if (isNotFound(error)) return null;
			throw error;
		}
	}

	private async getSteamApp(id: string): Promise<string | undefined> {
		try {
			const { results } = await this.rawg.getStores(id);
			return results
				.map(({ url }) => /store\.steampowered\.com\/app\/(\d+)/.exec(url)?.[1])
				.find(Boolean);
		} catch (error) {
			if (isNotFound(error)) return undefined;
			throw error;
		}
	}
}
