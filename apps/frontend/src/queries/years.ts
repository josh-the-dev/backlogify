import { useAuth } from "@clerk/tanstack-react-start";
import {
	queryOptions,
	skipToken,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { updateMyProfile } from "../server/profiles";
import { getPublicYear, getSharedYears, setYearShared } from "../server/years";
import { profileQueryOptions, UsernameTakenError } from "./profiles";

// Keyed by user, like the library
const sharedYearsQueryOptions = (userId: string | null | undefined) =>
	queryOptions({
		queryKey: ["shared-years", userId ?? null],
		queryFn: userId ? () => getSharedYears({ data: { userId } }) : skipToken,
	});

/** The years the signed-in user shares. Null if sharing isn't available. */
export function useSharedYears() {
	const { userId } = useAuth();
	return useQuery(sharedYearsQueryOptions(userId));
}

export const publicYearQueryOptions = (username: string, year: number) =>
	queryOptions({
		queryKey: ["public-year", username.toLowerCase(), year],
		queryFn: () => getPublicYear({ data: { username, year } }),
	});

interface YearSharing {
	year: number;
	isShared: boolean;
	/** To claim first, for someone without one. Their backlog stays private. */
	username?: string;
}

/** Starts or stops sharing a year. */
export function useSetYearShared() {
	const queryClient = useQueryClient();
	const { userId } = useAuth();
	const { queryKey } = sharedYearsQueryOptions(userId);

	return useMutation({
		// Keeps a running save with the user who started it
		mutationKey: queryKey,
		mutationFn: async ({ year, isShared, username }: YearSharing) => {
			if (username) {
				const result = await updateMyProfile({
					data: { username, isPublic: false },
				});
				if (result.status === "taken") throw new UsernameTakenError();
				queryClient.setQueryData(
					profileQueryOptions(userId).queryKey,
					result.profile,
				);
			}
			return setYearShared({ data: { year, isShared } });
		},
		onSuccess: (shared, { year, isShared }) => {
			queryClient.setQueryData(queryKey, shared);
			toast.success(
				isShared ? `Your ${year} is now shared` : `Your ${year} is private`,
			);
		},
		onError: (error) => {
			// Shown beside the field instead
			if (error instanceof UsernameTakenError) return;
			toast.error("Couldn't change sharing. Try again in a minute.");
		},
	});
}
