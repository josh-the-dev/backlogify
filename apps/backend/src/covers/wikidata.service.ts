import { Injectable } from "@nestjs/common";

const SPARQL_URL = "https://query.wikidata.org/sparql";
const TIMEOUT_MS = 20_000;

// Someone is waiting for these
const IMPORT_TIMEOUT_MS = 6_000;
const EVERYTHING_TIMEOUT_MS = 60_000;

type Row<Columns extends string> = Record<Columns, { value: string }>;

export interface RawgLinkRow {
	steamAppId: number;
	rawgSlug: string;
	/** When the game came out, on any platform */
	years: number[];
}

/** Links from Steam to RAWG, for some games or, without a filter, for all. */
const rawgLinksQuery = (filter = "") => `
	SELECT ?app ?rawg (GROUP_CONCAT(DISTINCT STR(?year); separator=",") AS ?years)
	WHERE {
		${filter}
		?game wdt:P1733 ?app; wdt:P9968 ?rawg.
		OPTIONAL { ?game wdt:P577 ?date. BIND(YEAR(?date) AS ?year) }
	}
	GROUP BY ?app ?rawg`;

/**
 * Wikidata, which links games on RAWG (P9968) to the same ones on IGDB (P5794)
 * and Steam (P1733).
 */
@Injectable()
export class WikidataService {
	/** IGDB slugs by RAWG slug. Some games have several. */
	async findIgdbSlugs(rawgSlugs: string[]): Promise<Map<string, string[]>> {
		const found = new Map<string, string[]>();
		// They go into a query, and real ones have nothing else in them
		const slugs = rawgSlugs.filter((slug) => /^[a-z0-9-]+$/.test(slug));
		if (slugs.length === 0) return found;

		const values = slugs.map((slug) => `"${slug}"`).join(" ");
		const rows = await this.query<"rawg" | "igdb">(
			`SELECT DISTINCT ?rawg ?igdb WHERE { VALUES ?rawg { ${values} } ?game wdt:P9968 ?rawg; wdt:P5794 ?igdb. }`,
		);
		for (const { rawg, igdb } of rows) {
			found.set(rawg.value, [...(found.get(rawg.value) ?? []), igdb.value]);
		}
		return found;
	}

	/** RAWG games by Steam app. Some have several, and some links are wrong. */
	async findRawgLinks(steamAppIds: number[]): Promise<RawgLinkRow[]> {
		if (steamAppIds.length === 0) return [];
		const values = steamAppIds.map((id) => `"${Number(id)}"`).join(" ");
		return toRawgLinks(
			await this.query(
				rawgLinksQuery(`VALUES ?app { ${values} }`),
				IMPORT_TIMEOUT_MS,
			),
		);
	}

	/** Every link there is, about 58,000. Takes several seconds. */
	async findAllRawgLinks(): Promise<RawgLinkRow[]> {
		return toRawgLinks(
			await this.query(rawgLinksQuery(), EVERYTHING_TIMEOUT_MS),
		);
	}

	private async query<Columns extends string>(
		query: string,
		timeout = TIMEOUT_MS,
	): Promise<Row<Columns>[]> {
		const response = await fetch(SPARQL_URL, {
			method: "POST",
			headers: {
				Accept: "application/sparql-results+json",
				"User-Agent": "game-cover-matcher/1.0",
			},
			body: new URLSearchParams({ query }),
			signal: AbortSignal.timeout(timeout),
		});
		if (!response.ok) {
			throw new Error(`Wikidata request failed: ${response.status}`);
		}
		const { results } = (await response.json()) as {
			results: { bindings: Row<Columns>[] };
		};
		return results.bindings;
	}
}

function toRawgLinks(
	// Wikidata leaves out the years of a game without a release date
	rows: (Row<"app" | "rawg"> & Partial<Row<"years">>)[],
): RawgLinkRow[] {
	return rows
		.map(({ app, rawg, years }) => ({
			steamAppId: Number(app.value),
			rawgSlug: rawg.value,
			years: (years?.value ?? "").split(",").filter(Boolean).map(Number),
		}))
		.filter(
			// Anyone can edit Wikidata, and these go into a database and a URL
			({ steamAppId, rawgSlug, years }) =>
				Number.isInteger(steamAppId) &&
				steamAppId > 0 &&
				steamAppId < 2 ** 31 &&
				/^[\w-]{1,255}$/.test(rawgSlug) &&
				// RAWG would take it for the ID of another game
				!/^\d+$/.test(rawgSlug) &&
				years.every(Number.isInteger),
		);
}
