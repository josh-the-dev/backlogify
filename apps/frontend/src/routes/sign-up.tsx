import { SignUp } from "@clerk/tanstack-react-start";
import { createFileRoute } from "@tanstack/react-router";
import { NOINDEX, pageMeta } from "../lib/seo";

interface SignUpSearch {
	redirect?: string;
}

export const Route = createFileRoute("/sign-up")({
	validateSearch: (search: Record<string, unknown>): SignUpSearch => {
		return {
			redirect:
				typeof search.redirect === "string" ? search.redirect : undefined,
		};
	},
	head: () => ({
		meta: [
			...pageMeta({
				title: "Sign up",
				description:
					"Create a free Backlogify account and start tracking the games you mean to play.",
			}),
			NOINDEX,
		],
	}),
	component: SignUpPage,
});

function SignUpPage() {
	const { redirect } = Route.useSearch();

	return (
		<div className="flex flex-1 items-center justify-center py-12">
			<SignUp fallbackRedirectUrl={redirect || "/"} signInUrl="/sign-in" />
		</div>
	);
}
