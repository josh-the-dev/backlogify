import { SignIn } from "@clerk/tanstack-react-start";
import { createFileRoute } from "@tanstack/react-router";
import { NOINDEX, pageMeta } from "../lib/seo";

interface SignInSearch {
	redirect?: string;
}

export const Route = createFileRoute("/sign-in")({
	validateSearch: (search: Record<string, unknown>): SignInSearch => {
		return {
			redirect:
				typeof search.redirect === "string" ? search.redirect : undefined,
		};
	},
	head: () => ({
		meta: [
			...pageMeta({
				title: "Sign in",
				description:
					"Sign in to Backlogify and pick up your game backlog where you left off.",
			}),
			NOINDEX,
		],
	}),
	component: SignInPage,
});

function SignInPage() {
	const { redirect } = Route.useSearch();

	return (
		<div className="flex flex-1 items-center justify-center py-12">
			<SignIn fallbackRedirectUrl={redirect || "/"} signUpUrl="/sign-up" />
		</div>
	);
}
