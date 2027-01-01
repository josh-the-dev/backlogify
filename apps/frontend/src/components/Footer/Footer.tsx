import { Button } from "@/components/ui/button";
import { useCurrentYear } from "@/lib/current-year";
import { Link } from "@tanstack/react-router";
import { Coffee } from "lucide-react";

function GitHubIcon({ className }: { className?: string }) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 24 24"
			fill="currentColor"
			className={className}
		>
			<path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
		</svg>
	);
}

function LinkedInIcon({ className }: { className?: string }) {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 24 24"
			fill="currentColor"
			className={className}
		>
			<path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
		</svg>
	);
}

export default function Footer() {
	const year = useCurrentYear();

	return (
		<footer className="border-border bg-background text-muted-foreground w-full border-t py-6">
			<div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-6">
				<div className="flex items-center gap-3">
					<Button variant="outline" size="sm" asChild className="gap-2">
						<a
							href="https://ko-fi.com/joshthedev"
							target="_blank"
							rel="noopener noreferrer"
						>
							<Coffee className="size-4" />
							<span>Support on Ko-fi</span>
						</a>
					</Button>

					<Button variant="outline" size="icon-sm" asChild>
						<a
							href="https://github.com/josh-the-dev/backlogify"
							target="_blank"
							rel="noopener noreferrer"
							aria-label="View on GitHub"
						>
							<GitHubIcon className="size-4" />
						</a>
					</Button>

					<Button variant="outline" size="icon-sm" asChild>
						<a
							href="https://www.linkedin.com/in/joshua-h-grant/"
							target="_blank"
							rel="noopener noreferrer"
							aria-label="Connect on LinkedIn"
						>
							<LinkedInIcon className="size-4" />
						</a>
					</Button>
				</div>

				<div className="flex flex-col items-center gap-1">
					<p className="text-sm">&copy; {year} Joshua Grant</p>

					<Link
						to="/privacy"
						className="hover:text-foreground text-xs underline transition"
					>
						Privacy
					</Link>
					<a
						href="https://rawg.io"
						target="_blank"
						rel="noopener noreferrer"
						className="hover:text-foreground text-xs transition"
					>
						Powered by <span className="font-semibold underline">RAWG</span>
					</a>
					<a
						href="https://www.igdb.com"
						target="_blank"
						rel="noopener noreferrer"
						className="hover:text-foreground text-xs transition"
					>
						Covers and times from{" "}
						<span className="font-semibold underline">IGDB</span>
					</a>
				</div>
			</div>
		</footer>
	);
}
