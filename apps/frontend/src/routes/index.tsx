import { Button } from "@/components/ui/button";
import { Show, SignInButton } from "@clerk/tanstack-react-start";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Pile } from "../components/Home/Pile";
import { PopularGames } from "../components/Home/PopularGames";
import { Stack } from "../components/Home/Stack";
import { Page } from "../components/Page";
import { stackPile } from "../lib/example-pile";
import {
	canonicalLink,
	cardMeta,
	SHARE_IMAGE,
	SITE_URL,
	structuredData,
} from "../lib/seo";
import { preloadPopularGames } from "../queries/games";
import { examplePileQueryOptions } from "../queries/home";
import { loadQuery } from "../queries/load-query";
import { steamStatusQueryOptions } from "../queries/steam";

export const Route = createFileRoute("/")({
	loader: async ({ context: { queryClient } }) => {
		// The page works without any of them, so none may fail it
		await Promise.all([
			preloadPopularGames(queryClient),
			loadQuery(queryClient, examplePileQueryOptions()).catch(() => null),
			loadQuery(queryClient, steamStatusQueryOptions()).catch(() => null),
		]);
	},
	head: () => ({
		// Only here, as pages with a picture of their own would keep the size and
		// description of this one
		meta: cardMeta(
			SHARE_IMAGE,
			"Every game you swore you'd get to. A pile of six games, with Hollow Knight pulled out.",
		),
		scripts: [
			structuredData(
				{ "@type": "WebSite", name: "Backlogify", url: `${SITE_URL}/` },
				{
					"@type": "Organization",
					name: "Backlogify",
					url: `${SITE_URL}/`,
					logo: `${SITE_URL}/icon-512.png`,
				},
			),
		],
		links: [canonicalLink("/")],
	}),
	component: App,
});

function StartButton({ className }: { className?: string }) {
	return (
		<>
			<Show when="signed-out">
				<SignInButton mode="modal" forceRedirectUrl="/my-games">
					<Button size="lg" className={className}>
						Start your backlog
					</Button>
				</SignInButton>
			</Show>
			<Show when="signed-in">
				<Button size="lg" className={className} asChild>
					<Link to="/my-games">Open my library</Link>
				</Button>
			</Show>
		</>
	);
}

function App() {
	const { data: details = {} } = useQuery(examplePileQueryOptions());
	const { data: steam } = useQuery(steamStatusQueryOptions());
	const canImportFromSteam = Boolean(steam?.enabled);

	return (
		<Page className="pt-12 pb-16 sm:pt-20">
			<div className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,440px)] lg:items-center lg:gap-12">
				<div>
					<h1 className="text-[clamp(3.25rem,7.6vw,6.1rem)] leading-[0.93] font-bold tracking-[-0.035em] text-balance">
						Every game you swore you&apos;d get to.
					</h1>
					<p className="text-foreground/80 mt-6 max-w-xl text-lg text-pretty sm:text-xl">
						Put them in one pile, see how many hours you&apos;re in for, and let
						it pick one for tonight.
					</p>
					<div className="mt-8 flex flex-wrap items-center gap-3">
						<StartButton />
						<Button size="lg" variant="outline" asChild>
							{canImportFromSteam ? (
								<Link to="/import/steam">Import from Steam</Link>
							) : (
								<Link to="/games">Browse games</Link>
							)}
						</Button>
					</div>
					<p className="text-muted-foreground mt-6 text-sm">
						Free, no ads. Game data from RAWG.
					</p>
				</div>
				<Pile games={stackPile(details)} />
			</div>

			<div className="mt-20">
				<Stack details={details} canImportFromSteam={canImportFromSteam}>
					<StartButton className="bg-primary-foreground text-foreground hover:bg-primary-foreground/85" />
				</Stack>
			</div>

			<PopularGames />

			<p className="text-muted-foreground mt-16 text-sm">
				Made by one person, with the code on{" "}
				<a
					href="https://github.com/josh-the-dev/backlogify"
					target="_blank"
					rel="noopener noreferrer"
					className="hover:text-foreground underline underline-offset-4 transition-colors"
				>
					GitHub
				</a>
				.
			</p>
		</Page>
	);
}
