// Fails the build if anything pulls this into the client bundle: it holds
// the server-to-server API key. Server function modules import it only
// inside handlers, which the Start compiler strips from the client.
import "@tanstack/react-start/server-only";
import ky, { HTTPError } from "ky";
import { getClientIp } from "./client-ip";

export const backendApi = ky.create({
	prefixUrl: process.env.BACKEND_URL || "http://localhost:3001",
	headers: {
		"x-api-key": process.env.API_KEY || "",
	},
	// TanStack Query already retries failed queries in the browser; retrying
	// here too stacked ky's backoff on top and turned one backend 5xx into a
	// request that hung for a minute
	retry: 0,
	timeout: 15_000,
	hooks: {
		beforeRequest: [
			(request) => {
				const clientIp = getClientIp();
				if (clientIp) request.headers.set("x-client-ip", clientIp);
			},
		],
		beforeError: [
			// Server function errors are serialized to the browser, so keep the
			// internal backend URL out of the message
			(error) => {
				error.message = `Backend request failed (${error.response.status})`;
				return error;
			},
		],
	},
});

export function isBackendStatus(error: unknown, status: number) {
	return error instanceof HTTPError && error.response.status === status;
}

/**
 * Null if the backend answers 404. Use it for anything new, too: for about a
 * minute after a deploy the backend can still be the old version, which answers
 * that for routes it doesn't have yet.
 */
export async function nullIfMissing<T>(request: Promise<T>): Promise<T | null> {
	try {
		return await request;
	} catch (error) {
		if (isBackendStatus(error, 404)) return null;
		throw error;
	}
}
