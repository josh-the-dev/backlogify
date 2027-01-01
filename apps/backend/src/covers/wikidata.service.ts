import { Injectable } from "@nestjs/common";

const SPARQL_URL = "https://query.wikidata.org/sparql";
const TIMEOUT_MS = 20_000;

interface SparqlAnswer {
	results: {
		bindings: { rawg: { value: string }; igdb: { value: string } }[];
	};
}

/** Wikidata, which links games on RAWG (P9968) to the same ones on IGDB (P5794). */
@Injectable()
export class WikidataService {
	/** IGDB slugs by RAWG slug. Some games have several. */
	async findIgdbSlugs(rawgSlugs: string[]): Promise<Map<string, string[]>> {
		const found = new Map<string, string[]>();
		// They go into a query, and real ones have nothing else in them
		const slugs = rawgSlugs.filter((slug) => /^[a-z0-9-]+$/.test(slug));
		if (slugs.length === 0) return found;

		const values = slugs.map((slug) => `"${slug}"`).join(" ");
		const response = await fetch(SPARQL_URL, {
			method: "POST",
			headers: {
				Accept: "application/sparql-results+json",
				"User-Agent": "game-cover-matcher/1.0",
			},
			body: new URLSearchParams({
				query: `SELECT DISTINCT ?rawg ?igdb WHERE { VALUES ?rawg { ${values} } ?game wdt:P9968 ?rawg; wdt:P5794 ?igdb. }`,
			}),
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!response.ok) {
			throw new Error(`Wikidata request failed: ${response.status}`);
		}
		const { results } = (await response.json()) as SparqlAnswer;
		for (const { rawg, igdb } of results.bindings) {
			found.set(rawg.value, [...(found.get(rawg.value) ?? []), igdb.value]);
		}
		return found;
	}
}
