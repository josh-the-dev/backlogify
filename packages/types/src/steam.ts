/** Who a pasted Steam profile belongs to: a 64-bit ID, or a custom name. */
export type SteamProfile = { steamId: string } | { vanity: string };

// 64-bit IDs of personal accounts all start this way
const STEAM_ID = /^7656119\d{10}$/;
const VANITY = /^[\w-]{2,32}$/;
const LINK =
	/^(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\/(id|profiles)\/([^/?#\s]+)(?:[/?#]\S*)?$/i;

/**
 * Reads what people paste: a profile link in any of its forms, a 17-digit ID
 * or a custom name. Null if it can't be a Steam profile.
 */
export function parseSteamProfile(text: string): SteamProfile | null {
	const trimmed = text.trim();
	const link = LINK.exec(trimmed);
	const kind = link?.[1]?.toLowerCase();
	const name = link?.[2] ?? trimmed;
	if (kind !== "id" && STEAM_ID.test(name)) return { steamId: name };
	if (kind !== "profiles" && VANITY.test(name)) return { vanity: name };
	return null;
}
