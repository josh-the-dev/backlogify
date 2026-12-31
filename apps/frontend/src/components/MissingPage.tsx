import { Link } from "@tanstack/react-router";
import { Gamepad2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";

interface MissingPageProps {
	title: string;
	message: string;
}

/** Shown, with a 404 status, for a game or backlog that doesn't exist. */
export function MissingPage({ title, message }: MissingPageProps) {
	return (
		<div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-5 px-6 py-24 text-center">
			<div className="border-border bg-card flex size-14 items-center justify-center rounded-2xl border">
				<Gamepad2 className="text-muted-foreground size-7" />
			</div>
			<div>
				<h1 className="font-medium">{title}</h1>
				<p className="text-muted-foreground mt-1 text-sm">{message}</p>
			</div>
			<Button size="sm" asChild>
				<Link to="/games">
					<Search className="size-4" />
					Browse games
				</Link>
			</Button>
		</div>
	);
}
