import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getClientIp } from "./client-ip";

vi.mock("@tanstack/react-start/server", () => ({
	getRequestHeader: vi.fn(),
	getRequestIP: vi.fn(),
}));

describe("getClientIp", () => {
	beforeEach(() => {
		vi.mocked(getRequestHeader).mockReset();
		vi.mocked(getRequestIP).mockReset().mockReturnValue("10.0.0.1");
	});

	it("uses the visitor address Railway's proxy reports", () => {
		vi.mocked(getRequestHeader).mockImplementation((name) =>
			name === "x-real-ip" ? "203.0.113.1" : undefined,
		);

		expect(getClientIp()).toBe("203.0.113.1");
	});

	it("falls back to the socket address when there is no proxy", () => {
		expect(getClientIp()).toBe("10.0.0.1");
	});

	it("falls back to the socket address when the header is empty", () => {
		vi.mocked(getRequestHeader).mockReturnValue("");

		expect(getClientIp()).toBe("10.0.0.1");
	});
});
