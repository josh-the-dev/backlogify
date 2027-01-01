import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { canonicalLink, pageMeta } from "../lib/seo";

const ISSUES_URL = "https://github.com/josh-the-dev/backlogify/issues";

export const Route = createFileRoute("/privacy")({
	head: () => ({
		meta: pageMeta({
			title: "Privacy",
			description:
				"What Backlogify saves about you, where it is kept, who else sees it, and how to export or delete it.",
		}),
		links: [canonicalLink("/privacy")],
	}),
	component: PrivacyPage,
});

function Section({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="mt-8">
			<h2 className="text-lg font-semibold">{title}</h2>
			<div className="text-muted-foreground mt-2 space-y-3 leading-relaxed">
				{children}
			</div>
		</section>
	);
}

function ExternalLink({ href, children }: { href: string; children: string }) {
	return (
		<a
			href={href}
			target="_blank"
			rel="noopener noreferrer"
			className="text-primary underline underline-offset-4"
		>
			{children}
		</a>
	);
}

function ExportLink({ children }: { children: string }) {
	return (
		<Link to="/export" className="text-primary underline underline-offset-4">
			{children}
		</Link>
	);
}

function PrivacyPage() {
	return (
		<div className="mx-auto w-full max-w-2xl px-6 py-10">
			<h1 className="font-display text-3xl font-bold tracking-tight">
				Privacy
			</h1>
			<p className="text-muted-foreground mt-3 leading-relaxed">
				Backlogify keeps what it needs to remember your games. It has no ads and
				no analytics, and your data isn&apos;t sold.
			</p>

			<Section title="What is saved">
				<p>
					Your library: the games you add, with their status, dates, notes and
					the platforms you say you have them on. If you share your backlog or a
					year in review, your username and which years you share too.
				</p>
				<p>
					Your account, including your email address, is handled by{" "}
					<ExternalLink href="https://clerk.com/legal/privacy">
						Clerk
					</ExternalLink>
					, which also sets the cookies that keep you signed in.
				</p>
				<p>
					The games you viewed recently are kept in your own browser, not on our
					servers.
				</p>
			</Section>

			<Section title="Importing from Steam">
				<p>
					When you ask for it, we use the profile link you give us to ask Steam
					for the games on it, and which ones you played in the last two weeks.
					We use that once, to show you the list. Your profile, your Steam ID,
					your playtime and the games you don&apos;t pick are not saved.
				</p>
				<p>
					The games you add become part of your library, like any others, and
					are marked as on PC. Steam data is provided as is, without any
					warranty.
				</p>
			</Section>

			<Section title="Who can see it">
				<p>
					Only you, unless you turn on sharing. Then anyone with your link can
					see your games, their status and dates. Notes and platforms always
					stay private.
				</p>
				<p>
					A year in review is shared on its own, one year at a time. Anyone with
					its link can see your username and the games you finished that year,
					with their dates, even if your backlog is private. Turning it off
					takes the page and its picture down straight away, but not copies
					people or chat apps already made.
				</p>
				<p>
					Game pages show roughly how many people have a game, rounded down and
					only once at least five do.
				</p>
				<p>
					Covers load from RAWG and IGDB, so those sites see your IP address, as
					any site does when your browser loads a picture from it.
				</p>
			</Section>

			<Section title="Where it is kept">
				<p>
					Your library is stored in the Netherlands, on servers run by{" "}
					<ExternalLink href="https://railway.com/legal/privacy">
						Railway
					</ExternalLink>
					. Your IP address is used for a moment to stop abuse.
				</p>
			</Section>

			<Section title="Taking it with you">
				<p>
					You can <ExportLink>export your library</ExportLink> at any time, as a
					spreadsheet or as JSON. The file holds your games with their status,
					dates, platforms and notes, and the JSON also has your username and
					what you share. It is made when you ask for it, only for you, and we
					don&apos;t keep a copy.
				</p>
				<p>
					Covers and times to beat are left out, as they belong to others. So
					are your account details, which are with Clerk.
				</p>
			</Section>

			<Section title="Deleting it">
				<p>
					Deleting can&apos;t be undone, so{" "}
					<ExportLink>export your library</ExportLink> first if you may want it
					later.
				</p>
				<p>
					You can remove any game from My Games. Deleting your account, under
					Manage account in the menu behind your picture, deletes your library
					and your public pages with it. Your account&apos;s ID is kept a little
					longer, so nothing can be saved to it by accident.
				</p>
				<p>
					Questions? Ask on{" "}
					<ExternalLink href={ISSUES_URL}>GitHub</ExternalLink>. That page is
					public, so leave out anything private.
				</p>
			</Section>
		</div>
	);
}
