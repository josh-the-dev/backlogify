export interface RawgGame {
	id: number;
	slug?: string;
	name: string;
	background_image: string | null;
	released?: string | null;
	metacritic?: number | null;
}

/** What lists say about a game beyond the basics. */
export interface RawgTraits {
	id: number;
	genres?: { slug: string }[] | null;
	tags?: { slug: string; language?: string }[] | null;
}

export interface RawgSearchResponse {
	results: RawgGame[];
}

export interface RawgScreenshot {
	id: number;
	image: string;
	is_deleted?: boolean;
}

export interface RawgScreenshotsResponse {
	results: RawgScreenshot[];
}

export interface RawgStoreLink {
	id: number;
	store_id: number;
	url: string;
}

export interface RawgStoresResponse {
	results: RawgStoreLink[];
}

/** How RAWG answers for a slug it has since changed. */
export interface RawgRedirect {
	redirect: true;
	slug: string;
}

export interface RawgGameDetails {
	id: number;
	slug?: string;
	name: string;
	description: string;
	released: string | null;
	background_image: string | null;
	genres: {
		id: number;
		name: string;
		slug: string;
		games_count: number;
		image_background: string;
	}[];
	platforms: {
		platform: {
			id: number;
			name: string;
			slug: string;
			image: string | null;
			year_end: number | null;
			year_start: number | null;
			games_count: number;
			image_background: string;
		};
		released_at?: string;
		requirements?: Record<string, string>;
	}[];
}
