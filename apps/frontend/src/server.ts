import handler, { createServerEntry } from "@tanstack/react-start/server-entry";
import { compressPage, isSignedOut } from "./server/compress-page";

// Signed-out visitors get the styles inside a compressed page, so its text
// shows without waiting for a second download. Signed-in pages can't be
// compressed (see isSignedOut), so they link to the styles instead.
export default createServerEntry({
	async fetch(request) {
		const signedOut = isSignedOut(request);
		const response = await handler.fetch(request, { inlineCss: signedOut });
		return signedOut ? compressPage(request, response) : response;
	},
});
