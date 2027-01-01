import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { DeadEnd } from "./DeadEnd";

/** Shown, with a 404 status, for a game or backlog that doesn't exist. */
export function MissingPage(props: { title: string; message: string }) {
	return (
		<DeadEnd {...props}>
			<Button asChild>
				<Link to="/games">Browse games</Link>
			</Button>
		</DeadEnd>
	);
}
