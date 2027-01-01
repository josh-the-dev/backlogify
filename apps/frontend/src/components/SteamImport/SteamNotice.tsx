import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const PRIVACY_SETTINGS_URL = "https://steamcommunity.com/my/edit/settings";

export type SteamProblem =
	"private" | "no-profile" | "no-games" | "unavailable" | "too-many" | "failed";

const PROBLEMS: Record<SteamProblem, { title: string; text: ReactNode }> = {
	private: {
		title: "Steam didn't share any games",
		text: (
			<p>
				Your game details are probably private. Set{" "}
				<strong className="text-foreground font-medium">Game details</strong> to
				Public in your{" "}
				<a
					href={PRIVACY_SETTINGS_URL}
					target="_blank"
					rel="noopener noreferrer"
					className="text-primary underline underline-offset-4"
				>
					Steam privacy settings
				</a>
				, wait a minute, then try again. You can switch it back once you&apos;re
				done here.
			</p>
		),
	},
	"no-profile": {
		title: "No Steam profile with that address",
		text: "Check the link and try again.",
	},
	"no-games": {
		title: "No games on this profile",
		text: "Steam says this account doesn't own any games.",
	},
	unavailable: {
		title: "Steam isn't answering",
		text: "Nothing was changed. Try again in a few minutes.",
	},
	"too-many": {
		title: "That's a lot of tries",
		text: "Wait a minute, then try again.",
	},
	failed: {
		title: "Something went wrong",
		text: "Nothing was changed. Try again in a minute.",
	},
};

/** Why there is no list of games. */
export function SteamNotice({ problem }: { problem: SteamProblem }) {
	const { title, text } = PROBLEMS[problem];
	return (
		<Alert className="mt-6 max-w-xl">
			<AlertTitle>{title}</AlertTitle>
			<AlertDescription>{text}</AlertDescription>
		</Alert>
	);
}
