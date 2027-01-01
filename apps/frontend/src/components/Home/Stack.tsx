import { GameCover } from "@/components/GameSearch/GameCover";
import { PublicGameCard } from "@/components/PublicBacklog/PublicGameCard";
import { UpNextCard } from "@/components/UserGames/UpNextCard";
import {
	FIRST_PICK,
	toExampleGame,
	type ExamplePile,
} from "@/lib/example-pile";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

/** One case in the stack: a claim, and what backs it up. */
function Case({
	title,
	example,
	children,
}: {
	title: string;
	/** Across the whole case, below the rest */
	example?: ReactNode;
	children: ReactNode;
}) {
	return (
		<section className="stack-case bg-secondary grid gap-3 rounded px-5 py-7 md:grid-cols-[5fr_6fr] md:gap-12 md:px-9 md:py-10">
			<h2 className="text-[1.75rem] leading-[1.08] font-bold tracking-tight text-balance md:text-4xl">
				{title}
			</h2>
			<div className="text-foreground/85 min-w-0 md:text-[1.0625rem]">
				{children}
			</div>
			{example}
		</section>
	);
}

/** The rest of the home page, as one more pile. The last case sticks out. */
export function Stack({
	details,
	canImportFromSteam,
	children,
}: {
	details: ExamplePile;
	canImportFromSteam: boolean;
	/** The button that starts a backlog */
	children: ReactNode;
}) {
	return (
		<div className="space-y-1.5 overflow-x-clip">
			{canImportFromSteam && <SteamCase details={details} />}
			<Case title="Can't choose? Don't.">
				<p>
					Say how long you&apos;ve got, what you&apos;re playing on, and whether
					you want a good story, something scary or a world to explore. It picks
					from games you already have, never ones you&apos;d have to buy.
				</p>
			</Case>
			<Case title="See what you actually finished.">
				<p>
					Every year you finish something gets its own page, and a card to save
					or share.
				</p>
				<p className="mt-4">
					<strong className="font-display text-primary mr-2 font-bold">
						My 2026
					</strong>
					Pragmata, Kingdom Hearts HD 1.5 ReMIX
				</p>
				<p className="text-muted-foreground mt-0.5 text-sm">
					The real one, from the person who makes this.
				</p>
			</Case>
			<Case
				title="Then it stays out of the way."
				example={<ExampleLibrary details={details} />}
			>
				<p>
					No star ratings, no feed, no homework. Private until you share it, and
					your list downloads as a spreadsheet if you ever want to leave.
				</p>
			</Case>
			<section className="stack-case stack-case-out bg-primary text-primary-foreground flex flex-wrap items-center justify-between gap-x-12 gap-y-6 rounded px-5 py-9 md:px-9 md:py-16">
				<h2 className="max-w-[12em] text-[2.375rem] leading-none font-bold tracking-[-0.035em] text-balance md:text-[3.5rem]">
					Go on. Admit what&apos;s in the pile.
				</h2>
				{children}
			</section>
		</div>
	);
}

function SteamCase({ details }: { details: ExamplePile }) {
	const games = [
		toExampleGame(details, "4200", "backlog"),
		toExampleGame(details, "9767", "backlog"),
		toExampleGame(details, "10419", "backlog"),
	].filter((game) => game !== null);

	return (
		<Case title="Your Steam library is already a pile.">
			<p>
				Paste your profile link, tick the games you still mean to play, and add
				them in one go. Nothing about your profile is saved.
			</p>
			<div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
				{games.length > 0 && (
					<div className="flex gap-2">
						{games.map((game) => (
							<GameCover
								key={game.id}
								name={game.name}
								coverUrl={game.coverUrl}
								boxArtUrl={game.boxArtUrl}
								size="thumb"
								className="aspect-[3/4] w-11 rounded-sm"
							/>
						))}
					</div>
				)}
				<Link
					to="/import/steam"
					className="hover:text-primary font-medium underline underline-offset-4 transition-colors"
				>
					Import from Steam
				</Link>
			</div>
		</Case>
	);
}

/** What My Games looks like, if there are covers to show. */
function ExampleLibrary({ details }: { details: ExamplePile }) {
	const upNext = toExampleGame(details, FIRST_PICK, "backlog");
	const games = [
		toExampleGame(details, "10419", "playing"),
		toExampleGame(details, "28", "backlog"),
		toExampleGame(details, "4200", "played"),
	].filter((game) => game !== null);
	if (!upNext || games.length < 3) return null;

	return (
		<figure className="mt-3 max-md:-mx-3 md:col-span-2 md:mt-0">
			<div className="bg-background grid items-center gap-4 rounded-lg p-2 sm:p-5 md:grid-cols-2 md:gap-6">
				<UpNextCard game={upNext} />
				<ul className="grid grid-cols-3 gap-3 sm:gap-4">
					{games.map((game) => (
						<li key={game.id} className="min-w-0">
							<PublicGameCard game={game} />
						</li>
					))}
				</ul>
			</div>
			<figcaption className="text-muted-foreground mt-2 text-sm max-md:px-3">
				An example. Yours starts empty.
			</figcaption>
		</figure>
	);
}
