import { queryOptions } from "@tanstack/react-query";
import { getExamplePile } from "../server/home";

export const examplePileQueryOptions = () =>
	queryOptions({
		queryKey: ["home", "pile"],
		queryFn: () => getExamplePile(),
		// A pile that changed height would move the page
		staleTime: Infinity,
	});
