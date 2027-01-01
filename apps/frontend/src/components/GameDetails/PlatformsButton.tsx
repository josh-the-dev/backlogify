import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { inSentence, platformLabel, platformsFor } from "@/lib/platforms";
import type { Platform, UserGame } from "@backlogify/types";
import { MonitorSmartphone } from "lucide-react";
import { useState } from "react";
import {
	isBeingAdded,
	useUpdateUserGamePlatforms,
	useUserGames,
} from "../../queries/user-games";
import { Choice, ChoiceGroup } from "../ChoiceGroup";

/**
 * What someone has a game on, on its page, once it is in their library. Render
 * inside <SignedIn> only.
 */
export function PlatformsButton({
	externalServiceId,
	rawgPlatforms,
}: {
	externalServiceId: string;
	/** What RAWG lists, which only decides what is offered first */
	rawgPlatforms: string[];
}) {
	const { data: games } = useUserGames();
	const [open, setOpen] = useState(false);

	const game = games?.find((g) => g.externalServiceId === externalServiceId);
	// Until it is saved, nobody knows if the backend can keep platforms
	if (!game || isBeingAdded(game) || game.platforms == null) return null;

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button
					variant="outline"
					className="h-auto min-h-9 max-w-full text-left whitespace-normal"
				>
					<MonitorSmartphone className="size-4" />
					{game.platforms.length > 0
						? `On ${inSentence(game.platforms)}`
						: "Add platform"}
				</Button>
			</DialogTrigger>
			<DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Platforms</DialogTitle>
					<DialogDescription>
						Where could you play {game.name} today? Only you can see this.
					</DialogDescription>
				</DialogHeader>
				{/* Only there while open, so it starts from what is saved */}
				<PlatformsForm
					game={game}
					options={platformsFor(rawgPlatforms)}
					onDone={() => setOpen(false)}
				/>
			</DialogContent>
		</Dialog>
	);
}

function PlatformsForm({
	game,
	options,
	onDone,
}: {
	game: UserGame;
	options: Platform[];
	onDone: () => void;
}) {
	const updatePlatforms = useUpdateUserGamePlatforms();
	const [chosen, setChosen] = useState(game.platforms);

	const toggle = (platform: Platform) =>
		setChosen(
			chosen.includes(platform)
				? chosen.filter((other) => other !== platform)
				: [...chosen, platform],
		);

	return (
		<>
			<ChoiceGroup label="Pick as many as you like">
				{options.map((platform) => (
					<Choice
						key={platform}
						isActive={chosen.includes(platform)}
						onClick={() => toggle(platform)}
					>
						{platformLabel(platform)}
					</Choice>
				))}
			</ChoiceGroup>
			<p className="text-muted-foreground text-xs">
				PC includes Mac, Linux and Steam Deck. For an emulator, pick what it
				runs on.
			</p>
			<DialogFooter>
				<Button variant="outline" onClick={onDone}>
					Cancel
				</Button>
				<Button
					onClick={() =>
						updatePlatforms.mutate(
							{ gameId: game.id, platforms: chosen },
							{ onSuccess: onDone },
						)
					}
					disabled={updatePlatforms.isPending}
				>
					{updatePlatforms.isPending ? "Saving..." : "Save"}
				</Button>
			</DialogFooter>
		</>
	);
}
