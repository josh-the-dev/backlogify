import type { GameSearchResult } from "@backlogify/types";
import { useAuth } from "@clerk/tanstack-react-start";
import { useSyncExternalStore } from "react";

declare global {
	interface Window {
		// Clerk's browser SDK, for code that runs outside React
		Clerk?: { loaded: boolean; user?: { id: string } | null };
	}
}

/* One list per account, plus one for signed-out visitors, so people sharing a
   browser don't see each other's */
const KEY_PREFIX = "backlogify:recently-viewed:";
const storageKey = (userId: string | null | undefined) =>
	`${KEY_PREFIX}${userId ?? "signed-out"}`;
/* The list everyone shared before that. Nobody knows whose it is. */
const SHARED_KEY = "backlogify:recently-viewed";
const MAX = 12;
const EVENT = "backlogify:recently-viewed-changed";

/* Stable empty reference: useSyncExternalStore loops if snapshots aren't
   referentially stable when unchanged. */
const EMPTY: GameSearchResult[] = [];

let cachedKey: string | null = null;
let cachedRaw: string | null = null;
let cachedValue: GameSearchResult[] = EMPTY;

function read(key: string): GameSearchResult[] {
	if (typeof window === "undefined") return EMPTY;
	const raw = window.localStorage.getItem(key);
	if (key === cachedKey && raw === cachedRaw) return cachedValue;
	cachedKey = key;
	cachedRaw = raw;
	if (!raw) {
		cachedValue = EMPTY;
		return cachedValue;
	}
	try {
		const parsed = JSON.parse(raw);
		cachedValue = Array.isArray(parsed) ? parsed : EMPTY;
	} catch {
		cachedValue = EMPTY;
	}
	return cachedValue;
}

export function addRecentlyViewed(game: GameSearchResult) {
	// Until Clerk has loaded, there's no telling whose list this belongs in
	if (typeof window === "undefined" || !window.Clerk?.loaded) return;
	const key = storageKey(window.Clerk.user?.id);
	const next = [game, ...read(key).filter((g) => g.id !== game.id)];
	window.localStorage.setItem(key, JSON.stringify(next.slice(0, MAX)));
	window.localStorage.removeItem(SHARED_KEY);
	// Same-tab listeners (the storage event only fires in other tabs).
	window.dispatchEvent(new Event(EVENT));
}

function subscribe(callback: () => void) {
	if (typeof window === "undefined") return () => {};
	window.addEventListener(EVENT, callback);
	window.addEventListener("storage", callback);
	return () => {
		window.removeEventListener(EVENT, callback);
		window.removeEventListener("storage", callback);
	};
}

export function useRecentlyViewed(): GameSearchResult[] {
	const { userId } = useAuth();
	return useSyncExternalStore(
		subscribe,
		() => read(storageKey(userId)),
		() => EMPTY,
	);
}
