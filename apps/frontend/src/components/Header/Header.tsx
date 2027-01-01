import { Button } from "@/components/ui/button";
import { Show, SignInButton, UserButton } from "@clerk/tanstack-react-start";
import { Link } from "@tanstack/react-router";
import { Download, Share2 } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { ShareBacklogDialog } from "../UserGames/ShareBacklogDialog";
import { Logo } from "../Logo";
import { MobileNav } from "./MobileNav";
import { useIsMyGamesPage } from "./my-games-pages";

export default function Header() {
	const [shareOpen, setShareOpen] = useState(false);
	const isMyGamesPage = useIsMyGamesPage();

	return (
		<header className="border-border bg-background/95 supports-[backdrop-filter]:bg-background/60 sticky top-0 z-40 border-b backdrop-blur">
			<div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
				{/* Logo */}
				<Link to="/">
					<Logo />
				</Link>

				{/* Right side - Navigation + Auth */}
				<div className="flex items-center gap-4">
					{/* Desktop Navigation */}
					<nav className="hidden items-center gap-1 md:flex">
						<Button
							variant="ghost"
							asChild
							className="text-muted-foreground data-[status=active]:bg-accent/60 data-[status=active]:text-foreground"
						>
							<Link to="/games">Search</Link>
						</Button>
						<Show when="signed-in">
							<Button
								variant="ghost"
								asChild
								className={cn(
									"text-muted-foreground data-[status=active]:bg-accent/60 data-[status=active]:text-foreground",
									isMyGamesPage && "bg-accent/60 text-foreground",
								)}
							>
								<Link to="/my-games">My Games</Link>
							</Button>
						</Show>
					</nav>

					{/* Auth */}
					<Show when="signed-out">
						<SignInButton mode="modal">
							<Button size="sm" className="hidden md:flex">
								Sign in
							</Button>
						</SignInButton>
					</Show>
					<Show when="signed-in">
						<UserButton>
							<UserButton.MenuItems>
								<UserButton.Action
									label="Share your backlog"
									labelIcon={<Share2 className="size-4" />}
									onClick={() => setShareOpen(true)}
								/>
								<UserButton.Link
									label="Export your library"
									labelIcon={<Download className="size-4" />}
									href="/export"
								/>
							</UserButton.MenuItems>
						</UserButton>
						<ShareBacklogDialog open={shareOpen} onOpenChange={setShareOpen} />
					</Show>

					<MobileNav />
				</div>
			</div>
		</header>
	);
}
