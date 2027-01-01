import { createFileRoute } from "@tanstack/react-router";
import { SetPlatforms } from "../components/SetPlatforms/SetPlatforms";
import { NOINDEX, pageMeta } from "../lib/seo";
import { requireSignIn } from "../server/session";

export const Route = createFileRoute("/my-games_/platforms")({
	beforeLoad: ({ location }) => requireSignIn(location),
	head: () => ({
		meta: [
			...pageMeta({
				title: "Set platforms",
				description: "Say which platform you have each of your games on.",
			}),
			NOINDEX,
		],
	}),
	component: SetPlatforms,
});
