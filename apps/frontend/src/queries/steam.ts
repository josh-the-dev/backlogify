import { useAuth } from "@clerk/tanstack-react-start";
import { queryOptions, skipToken, useQuery } from "@tanstack/react-query";
import { getSteamLibrary, getSteamStatus } from "../server/steam";

/** Whether Steam import is on. It only changes with a deploy. */
export const steamStatusQueryOptions = () =>
	queryOptions({
		queryKey: ["steam", "status"],
		queryFn: () => getSteamStatus(),
		staleTime: Infinity,
	});

/**
 * The games on a Steam profile, once there is one. Only asks Steam when told
 * to, and forgets the answer when the page closes.
 */
export function useSteamLibrary(profile: string | null) {
	const { userId } = useAuth();
	return useQuery({
		queryKey: ["steam", "library", userId, profile],
		queryFn: profile ? () => getSteamLibrary({ data: { profile } }) : skipToken,
		staleTime: Infinity,
		gcTime: 0,
		retry: false,
	});
}
