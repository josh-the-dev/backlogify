import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Check, Copy } from "lucide-react";
import { useState } from "react";

/** A link to read, with a button that copies it. */
export function CopyLink({ url }: { url: string }) {
	const [copied, setCopied] = useState(false);

	const handleCopy = async () => {
		await navigator.clipboard.writeText(url);
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	};

	return (
		<div className="space-y-1.5">
			<p className="text-sm font-medium">Your link</p>
			<div className="flex items-center gap-2">
				<Input
					readOnly
					value={url}
					aria-label="Your link"
					className="text-xs"
				/>
				<Button
					type="button"
					variant="outline"
					size="icon"
					onClick={handleCopy}
					aria-label="Copy link"
				>
					{copied ? <Check className="size-4" /> : <Copy className="size-4" />}
				</Button>
			</div>
		</div>
	);
}
