import type { ReactNode } from "react";
import { Page } from "./Page";

/** In place of a page that is missing or broken: what happened, and a way on. */
export function DeadEnd({
	title,
	message,
	children,
}: {
	title: string;
	message: string;
	children: ReactNode;
}) {
	return (
		<Page className="py-20 sm:py-28">
			<h1 className="max-w-2xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">
				{title}
			</h1>
			<p className="text-muted-foreground mt-3 max-w-xl text-lg">{message}</p>
			<div className="mt-7 flex flex-wrap gap-2">{children}</div>
		</Page>
	);
}
