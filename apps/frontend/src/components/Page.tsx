import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

/** The frame every page shares, so their left edges line up with the header. */
export function Page({
	className,
	children,
}: {
	className?: string;
	children: ReactNode;
}) {
	return (
		<div className={cn("mx-auto w-full max-w-6xl px-6 py-10", className)}>
			{children}
		</div>
	);
}

interface PageHeaderProps {
	title: string;
	/** A few words above the title, which are part of it */
	label?: string;
	/** What the page is for, or a line or two about it */
	children?: ReactNode;
	actions?: ReactNode;
	/** For pages reached from My Games */
	backToMyGames?: boolean;
	/** For a page whose title is its news */
	isLarge?: boolean;
}

export function PageHeader({
	title,
	label,
	children,
	actions,
	backToMyGames = false,
	isLarge = false,
}: PageHeaderProps) {
	return (
		<>
			{backToMyGames && (
				<Link
					to="/my-games"
					className="text-muted-foreground hover:text-foreground mb-3 inline-flex items-center gap-1.5 text-sm transition-colors"
				>
					<ArrowLeft className="size-4" />
					My Games
				</Link>
			)}
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div className="min-w-0">
					<h1 className="font-bold tracking-tight break-words">
						{label && (
							<span className="text-primary mb-1 block text-base font-semibold tracking-normal">
								{label}{" "}
							</span>
						)}
						<span
							className={
								isLarge ? "block text-4xl sm:text-6xl" : "block text-3xl"
							}
						>
							{title}
						</span>
					</h1>
					{children && (
						<div className="text-muted-foreground mt-1 max-w-2xl space-y-0.5 text-sm">
							{children}
						</div>
					)}
				</div>
				{actions}
			</div>
		</>
	);
}
