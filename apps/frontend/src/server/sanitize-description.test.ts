// @vitest-environment node
import { describe, expect, it } from "vitest";
import { sanitizeDescription } from "./sanitize-description";

describe("sanitizeDescription", () => {
	it("keeps the formatting RAWG uses", () => {
		const html = "<h3>Plot</h3><p>One<br />two <em>three</em></p>";

		expect(sanitizeDescription(html)).toBe(html);
	});

	it("removes scripts, event handlers and script links", () => {
		const html = sanitizeDescription(
			'<p onclick="steal()">Hi</p><script>steal()</script><img src="x" onerror="steal()"><a href="javascript:steal()">link</a>',
		);

		expect(html).toBe("<p>Hi</p><a>link</a>");
	});
});
