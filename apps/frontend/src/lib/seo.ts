export const SITE_URL = "https://backlogify.app";
// Social crawlers (LinkedIn, Slack, WhatsApp) need an absolute image URL
export const SHARE_IMAGE = `${SITE_URL}/share.png`;

type StructuredDataValue =
	string | number | StructuredDataItem | StructuredDataValue[] | undefined;
interface StructuredDataItem {
	[property: string]: StructuredDataValue;
}

/** The one address search engines should list a page under. */
export function canonicalLink(path: string) {
	return { rel: "canonical", href: `${SITE_URL}${path}` };
}

/** Keeps a page out of search results. robots.txt must still allow it. */
export const NOINDEX = { name: "robots", content: "noindex" };

/**
 * Title, description and social card tags for a page. Anything left out falls
 * back to the site-wide tags in __root.tsx.
 */
export function pageMeta(page: { title: string; description?: string | null }) {
	const title = `${page.title} - Backlogify`;
	const { description } = page;
	return [
		{ title },
		{ property: "og:title", content: title },
		{ name: "twitter:title", content: title },
		...(description
			? [
					{ name: "description", content: description },
					{ property: "og:description", content: description },
					{ name: "twitter:description", content: description },
				]
			: []),
	];
}

/**
 * schema.org data for machines reading the page. Escapes "<", or text from
 * RAWG could close the script tag and inject markup.
 */
export function structuredData(...graph: StructuredDataItem[]) {
	const json = JSON.stringify({
		"@context": "https://schema.org",
		"@graph": graph,
	});
	return {
		type: "application/ld+json",
		children: json.replaceAll("<", "\\u003c"),
	};
}

/** Social card image tags for a page about one game or person. */
export function coverMeta(image: string | null) {
	if (!image) return [{ name: "twitter:card", content: "summary" }];
	return [
		{ property: "og:image", content: image },
		{ name: "twitter:image", content: image },
	];
}

/** Social card tags for a picture we draw ourselves, at 1200 x 630. */
export function cardMeta(image: string, description: string) {
	return [
		{ property: "og:image", content: image },
		{ property: "og:image:type", content: "image/png" },
		{ property: "og:image:width", content: "1200" },
		{ property: "og:image:height", content: "630" },
		{ property: "og:image:alt", content: description },
		{ name: "twitter:card", content: "summary_large_image" },
		{ name: "twitter:image", content: image },
		{ name: "twitter:image:alt", content: description },
	];
}
