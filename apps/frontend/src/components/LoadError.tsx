import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { AlertCircle, RotateCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/** Route error component: the page exists, but loading it failed. */
export function LoadError({ error }: ErrorComponentProps) {
	const router = useRouter();

	return (
		<div className="container mx-auto max-w-4xl p-6">
			<Alert variant="destructive">
				<AlertCircle className="size-4" />
				<AlertTitle>Error</AlertTitle>
				<AlertDescription>
					{error instanceof Error ? error.message : "Something went wrong."}
				</AlertDescription>
			</Alert>
			<Button
				variant="outline"
				size="sm"
				onClick={() => router.invalidate()}
				className="mt-4"
			>
				<RotateCw className="size-4" />
				Try again
			</Button>
		</div>
	);
}
