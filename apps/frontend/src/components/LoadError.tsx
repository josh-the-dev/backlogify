import { useRouter } from "@tanstack/react-router";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeadEnd } from "./DeadEnd";

/** Route error component: the page exists, but loading it failed. */
export function LoadError() {
	const router = useRouter();

	return (
		<div role="alert">
			<DeadEnd
				title="This didn't load"
				message="Your games are safe. Try again in a minute."
			>
				<Button onClick={() => router.invalidate()}>
					<RotateCw className="size-4" />
					Try again
				</Button>
			</DeadEnd>
		</div>
	);
}
