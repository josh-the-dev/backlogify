import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";

/**
 * The visitor's address, which the backend rate-limits by. Railway's proxy
 * puts it in X-Real-IP; without a proxy (local dev) it is the socket address.
 */
export function getClientIp(): string | undefined {
	return getRequestHeader("x-real-ip") || getRequestIP();
}
