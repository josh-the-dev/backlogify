import { describe, expect, it, vi } from "vitest";
import { Route } from "./$username";

vi.mock("../../server/profiles", () => ({
	getMyProfile: vi.fn(),
	getPublicBacklog: vi.fn(),
	updateMyProfile: vi.fn(),
}));

describe("public backlog head", () => {
	// Sharing a link is not agreeing to be on Google
	it("keeps the page out of search results", async () => {
		const context = { loaderData: { username: "ada", image: null } };
		const head = await Route.options.head?.(context as never);

		expect(head?.meta).toContainEqual({ name: "robots", content: "noindex" });
	});
});
