import { Button } from "@/components/ui/button";
import { Show } from "@clerk/tanstack-react-start";
import { Link } from "@tanstack/react-router";

/** For visitors to a page someone shared, unless they have an account. */
export function StartYourOwn({ title }: { title: string }) {
	return (
		<Show when="signed-out">
			<section className="bg-secondary mt-14 flex flex-wrap items-center justify-between gap-5 rounded p-6 sm:p-8">
				<div className="max-w-xl">
					<h2 className="text-2xl font-bold tracking-tight">{title}</h2>
					<p className="text-muted-foreground mt-1">
						Keep every game you swore you&apos;d get to in one place, and see
						which ones you finish.
					</p>
				</div>
				<Button size="lg" asChild>
					<Link to="/">Start your own</Link>
				</Button>
			</section>
		</Show>
	);
}
