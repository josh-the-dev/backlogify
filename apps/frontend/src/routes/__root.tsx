import Footer from "@/components/Footer/Footer";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ClerkProvider, useAuth } from "@clerk/tanstack-react-start";
import { Toaster } from "sonner";
import { TanStackDevtools } from "@tanstack/react-devtools";
import type { QueryClient } from "@tanstack/react-query";
import {
	createRootRouteWithContext,
	HeadContent,
	Outlet,
	Scripts,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { MotionConfig } from "motion/react";
import { BRAND } from "../lib/brand-colors";
import { clerkAppearance } from "../lib/clerk-appearance";
import { SHARE_IMAGE } from "../lib/seo";
import { SearchCommand } from "../components/SearchCommand";
import Header from "../components/Header";
import TanStackQueryDevtools from "../integrations/tanstack-query/devtools";
// Start adds the link, or puts the styles in the page (see server.ts)
import "../styles.css";

interface MyRouterContext {
	queryClient: QueryClient;
}

const SITE_TITLE = "Backlogify: every game you swore you'd get to";
const SITE_DESCRIPTION =
	"Track your game backlog. Import it from Steam or search half a million titles, see how long it would take, and let it pick what to play next.";

export const Route = createRootRouteWithContext<MyRouterContext>()({
	// Site-wide defaults. Child routes that set the same name/property
	// (games/$id, u/$username) override these.
	head: () => ({
		meta: [
			{
				charSet: "utf-8",
			},
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1",
			},
			{ name: "theme-color", content: BRAND.background },
			{ title: SITE_TITLE },
			{ name: "description", content: SITE_DESCRIPTION },
			{ property: "og:site_name", content: "Backlogify" },
			{ property: "og:type", content: "website" },
			{ property: "og:title", content: SITE_TITLE },
			{ property: "og:description", content: SITE_DESCRIPTION },
			{ name: "twitter:title", content: SITE_TITLE },
			{ name: "twitter:description", content: SITE_DESCRIPTION },
			{ property: "og:image", content: SHARE_IMAGE },
			{ name: "twitter:card", content: "summary_large_image" },
			{ name: "twitter:image", content: SHARE_IMAGE },
		],
		links: [
			{
				rel: "icon",
				type: "image/svg+xml",
				href: "/icon.svg",
			},
			{
				rel: "icon",
				sizes: "48x48",
				href: "/favicon.ico",
			},
			{
				rel: "apple-touch-icon",
				href: "/apple-touch-icon.png",
			},
			{
				rel: "manifest",
				href: "/manifest.json",
			},
		],
	}),

	component: RootComponent,
	shellComponent: RootDocument,
});

function RootComponent() {
	const { userId } = useAuth();

	// Starts afresh for each account, so half-written notes, open dialogs and
	// messages don't carry over to the next person
	return (
		<MotionConfig key={userId ?? "signed-out"} reducedMotion="user">
			<div className="flex flex-1 flex-col">
				<Header />
				<ErrorBoundary>
					<Outlet />
				</ErrorBoundary>
			</div>

			<Footer />
			<SearchCommand />
			<Toaster richColors position="bottom-right" />
		</MotionConfig>
	);
}

function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		<ClerkProvider appearance={clerkAppearance}>
			<html lang="en">
				<head>
					<HeadContent />
				</head>
				<body className="flex min-h-screen flex-col">
					{children}
					{import.meta.env.MODE !== "production" && (
						<TanStackDevtools
							config={{
								position: "bottom-right",
							}}
							plugins={[
								{
									name: "Tanstack Router",
									render: <TanStackRouterDevtoolsPanel />,
								},
								TanStackQueryDevtools,
							]}
						/>
					)}
					<Scripts />
				</body>
			</html>
		</ClerkProvider>
	);
}
