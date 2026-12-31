import { createFileRoute, Link, notFound } from "@tanstack/react-router";

export const Route = createFileRoute("/$")({
	// Throwing, rather than just rendering the page, is what sends a 404 status
	loader: () => {
		throw notFound();
	},
	notFoundComponent: NotFoundPage,
});

function NotFoundPage() {
	return (
		<div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
			<h1 className="font-display text-6xl font-bold">404</h1>
			<p className="text-muted-foreground text-xl">
				This page doesn&apos;t exist. Your backlog still does, though.
			</p>
			<Link to="/" className="text-primary underline-offset-4 hover:underline">
				Go home
			</Link>
		</div>
	);
}
