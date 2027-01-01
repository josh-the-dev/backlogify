import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogOverlay,
	DialogPortal,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { Show, SignInButton } from "@clerk/tanstack-react-start";
import { Content } from "@radix-ui/react-dialog";
import { Link } from "@tanstack/react-router";
import { Home, Library, Menu, Search, X } from "lucide-react";
import { useState } from "react";

/** The menu button on small screens, and the drawer it opens. */
export function MobileNav() {
	const [isOpen, setIsOpen] = useState(false);
	const close = () => setIsOpen(false);

	return (
		<Dialog open={isOpen} onOpenChange={setIsOpen}>
			<DialogTrigger asChild>
				<Button
					variant="ghost"
					size="icon"
					className="md:hidden"
					aria-label="Open menu"
				>
					<Menu className="size-5" />
				</Button>
			</DialogTrigger>
			<DialogPortal>
				<DialogOverlay className="backdrop-blur-sm" />
				<Content
					aria-describedby={undefined}
					className="bg-background border-border data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right motion-reduce:data-[state=open]:fade-in-0 motion-reduce:data-[state=closed]:fade-out-0 fixed top-0 right-0 z-50 flex h-full w-72 flex-col border-l shadow-2xl duration-300 ease-in-out"
				>
					<DialogTitle className="sr-only">Menu</DialogTitle>

					{/* Header */}
					<div className="border-border flex items-center justify-between border-b p-4">
						<Link
							to="/"
							className="font-display text-lg font-bold tracking-tight"
							onClick={close}
						>
							Backlogify<span className="text-primary">.</span>
						</Link>
						<DialogClose asChild>
							<Button variant="ghost" size="icon" aria-label="Close menu">
								<X className="size-5" />
							</Button>
						</DialogClose>
					</div>

					{/* Navigation */}
					<nav className="flex-1 space-y-1 overflow-y-auto p-4">
						<MobileNavLink to="/" icon={Home} label="Home" onClick={close} />
						<MobileNavLink
							to="/games"
							icon={Search}
							label="Search Games"
							onClick={close}
						/>
						<Show when="signed-in">
							<MobileNavLink
								to="/my-games"
								icon={Library}
								label="My Games"
								onClick={close}
							/>
						</Show>
					</nav>

					{/* Footer - Sign in for signed out users */}
					<Show when="signed-out">
						<div className="border-border border-t p-4">
							<SignInButton mode="modal">
								{/* Two open dialogs would fight over the focus */}
								<Button className="w-full" onClick={close}>
									Sign In
								</Button>
							</SignInButton>
						</div>
					</Show>
				</Content>
			</DialogPortal>
		</Dialog>
	);
}

interface MobileNavLinkProps {
	to: string;
	icon: React.ComponentType<{ className?: string }>;
	label: string;
	onClick?: () => void;
}

function MobileNavLink({ to, icon: Icon, label, onClick }: MobileNavLinkProps) {
	return (
		<Link
			to={to}
			onClick={onClick}
			className="text-foreground hover:bg-accent flex items-center gap-3 rounded-lg p-3 transition-colors"
			activeProps={{
				className:
					"flex items-center gap-3 p-3 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors",
			}}
		>
			<Icon className="size-5" />
			<span className="font-medium">{label}</span>
		</Link>
	);
}
