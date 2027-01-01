import { useHydrated } from "@tanstack/react-router";

/**
 * The year where the visitor is. Around New Year the server, which runs in UTC,
 * can be in a different one, and React reports an error if the browser's first
 * render doesn't match the server's. So both start with the UTC year, and the
 * visitor's own follows at once.
 */
export function useCurrentYear(): number {
	const hydrated = useHydrated();
	const now = new Date();
	return hydrated ? now.getFullYear() : now.getUTCFullYear();
}
