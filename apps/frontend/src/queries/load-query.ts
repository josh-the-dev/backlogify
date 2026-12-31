import type {
	FetchQueryOptions,
	QueryClient,
	QueryKey,
} from "@tanstack/react-query";

/**
 * Loads a query in a route loader, reusing cached data. A failed query is
 * dropped before rethrowing: dehydrated from the server, it would reach the
 * browser stuck pending.
 */
export async function loadQuery<T, K extends QueryKey>(
	queryClient: QueryClient,
	options: FetchQueryOptions<T, Error, T, K>,
): Promise<T> {
	try {
		return await queryClient.query({ ...options, staleTime: "static" });
	} catch (error) {
		queryClient.removeQueries({ queryKey: options.queryKey, exact: true });
		throw error;
	}
}
