import "@tanstack/react-start/server-only";
import { Readable } from "node:stream";
import { constants, createGzip } from "node:zlib";

// Clerk's cookies for someone signed in, or on their way back from renewing a
// session. `__client_uat` is 0 for anyone signed out.
const SIGNED_IN_COOKIE =
	/(^|;\s*)(__session|__clerk_handshake|__client_uat\w*=(?!0\s*(;|$)))/;

/**
 * Whether a page for this request is sure to hold no session. Compressing a
 * session beside text from the address can give it away (BREACH), so when in
 * doubt the answer is no.
 */
export function isSignedOut(request: Request): boolean {
	return !(
		SIGNED_IN_COOKIE.test(request.headers.get("cookie") ?? "") ||
		request.headers.has("authorization") ||
		request.url.includes("__clerk_handshake")
	);
}

/** Compresses a page, as Railway does that for scripts and styles only. */
export function compressPage(request: Request, response: Response): Response {
	const { headers, body } = response;
	if (
		!body ||
		!headers.get("content-type")?.startsWith("text/html") ||
		headers.has("content-encoding") ||
		!/\bgzip\b/.test(request.headers.get("accept-encoding") ?? "")
	) {
		return response;
	}

	// Sends each part on as it arrives, rather than waiting for the whole page
	const gzip = createGzip({ flush: constants.Z_SYNC_FLUSH });
	const page = Readable.fromWeb(body as Parameters<typeof Readable.fromWeb>[0]);
	page.on("error", (error) => gzip.destroy(error));
	gzip.on("close", () => page.destroy());

	const compressed = new Headers(headers);
	compressed.set("content-encoding", "gzip");
	compressed.append("vary", "accept-encoding");
	compressed.delete("content-length");
	return new Response(Readable.toWeb(page.pipe(gzip)) as ReadableStream, {
		status: response.status,
		statusText: response.statusText,
		headers: compressed,
	});
}
