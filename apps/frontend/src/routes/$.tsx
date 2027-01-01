import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { DeadEnd } from "../components/DeadEnd";
import { pageMeta } from "../lib/seo";

export const Route = createFileRoute("/$")({
	// Throwing, rather than just rendering the page, is what sends a 404 status
	loader: () => {
		throw notFound();
	},
	head: () => ({ meta: pageMeta({ title: "Page not found" }) }),
	notFoundComponent: NotFoundPage,
});

function NotFoundPage() {
	return (
		<DeadEnd
			title="Nothing at this address"
			message="This page doesn't exist. Your backlog still does, though."
		>
			<Button asChild>
				<Link to="/">Go home</Link>
			</Button>
		</DeadEnd>
	);
}
