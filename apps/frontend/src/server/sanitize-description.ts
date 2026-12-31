import sanitizeHtml from "sanitize-html";

/**
 * RAWG descriptions are third-party HTML that game pages inject as is, so
 * they are cleaned here, on the server. sanitize-html needs no DOM, unlike
 * DOMPurify, and this way none of it ships to the browser.
 */
export function sanitizeDescription(html: string): string {
	return sanitizeHtml(html);
}
