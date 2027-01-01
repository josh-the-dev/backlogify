// @vitest-environment node
import { gunzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { compressPage, isSignedOut } from "./compress-page";

const request = (headers: Record<string, string> = {}, path = "/") =>
	new Request(`https://backlogify.test${path}`, { headers });

const GZIP = { "accept-encoding": "gzip, br" };
const HTML = { "content-type": "text/html; charset=utf-8" };

describe("isSignedOut", () => {
	it.each([
		["no cookies", ""],
		["a signed-out visitor", "__client_uat=0; __client_uat_ab12=0"],
		["cookies of our own", "theme=dark; my__session=1"],
	])("is true for %s", (_, cookie) => {
		expect(isSignedOut(request({ cookie }))).toBe(true);
	});

	it.each([
		["a session", "a=1; __session=abc"],
		["a session with a suffix", "__session_ab12=abc"],
		["a session being renewed", "__clerk_handshake=abc"],
		["a sign-in time", "__client_uat=1767300000"],
		["a sign-in time with a suffix", "__client_uat=0; __client_uat_ab12=17"],
	])("is false for %s", (_, cookie) => {
		expect(isSignedOut(request({ cookie }))).toBe(false);
	});

	it("is false for a token in a header or the address", () => {
		expect(isSignedOut(request({ authorization: "Bearer abc" }))).toBe(false);
		expect(isSignedOut(request({}, "/?__clerk_handshake=abc"))).toBe(false);
	});
});

describe("compressPage", () => {
	it("compresses a page and keeps its status and headers", async () => {
		const response = compressPage(
			request(GZIP),
			new Response("<p>Gone</p>", {
				status: 404,
				headers: { ...HTML, "content-length": "11", "x-robots-tag": "noindex" },
			}),
		);

		expect(response.status).toBe(404);
		expect(response.headers.get("content-encoding")).toBe("gzip");
		expect(response.headers.get("vary")).toBe("accept-encoding");
		expect(response.headers.has("content-length")).toBe(false);
		expect(response.headers.get("x-robots-tag")).toBe("noindex");
		const page = gunzipSync(Buffer.from(await response.arrayBuffer()));
		expect(page.toString()).toBe("<p>Gone</p>");
	});

	it.each([
		["other files", GZIP, { "content-type": "image/png" }],
		["a browser that can't read it", {}, HTML],
		["a compressed page", GZIP, { ...HTML, "content-encoding": "br" }],
	])("leaves %s alone", (_, asked, headers) => {
		const response = new Response("x", { headers });
		expect(compressPage(request(asked), response)).toBe(response);
	});

	it("leaves a redirect alone", () => {
		const response = new Response(null, { status: 307, headers: HTML });
		expect(compressPage(request(GZIP), response)).toBe(response);
	});

	it("sends the first part before the page is finished", async () => {
		const body = new ReadableStream({
			start: (page) => page.enqueue(new TextEncoder().encode("<h1>Hi</h1>")),
		});
		const reader = compressPage(
			request(GZIP),
			new Response(body, { headers: HTML }),
		).body!.getReader();

		// The page never ends, so this only passes if parts are sent on
		const parts: Uint8Array[] = [];
		while (Buffer.concat(parts).length < 20) {
			parts.push((await reader.read()).value!);
		}
		await reader.cancel();
	});

	it("stops drawing the page when the visitor leaves", async () => {
		const cancel = vi.fn();
		const response = compressPage(
			request(GZIP),
			new Response(new ReadableStream({ cancel }), { headers: HTML }),
		);

		await response.body!.cancel();
		await vi.waitFor(() => expect(cancel).toHaveBeenCalled());
	});

	it("fails when the page fails", async () => {
		const body = new ReadableStream({
			pull: (page) => page.error(new Error("broken")),
		});
		const response = compressPage(
			request(GZIP),
			new Response(body, { headers: HTML }),
		);
		await expect(response.text()).rejects.toThrow();
	});
});
