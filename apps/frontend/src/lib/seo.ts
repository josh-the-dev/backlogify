export const SITE_URL = "https://backlogify.app";

/** The one address search engines should list a page under. */
export function canonicalLink(path: string) {
	return { rel: "canonical", href: `${SITE_URL}${path}` };
}
