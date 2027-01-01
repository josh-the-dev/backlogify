import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useState } from "react";
import {
	useProfile,
	useUpdateProfile,
	UsernameTakenError,
} from "../../queries/profiles";
import { CopyLink } from "../CopyLink";
import { isUsernameValid, UsernameField } from "../UsernameField";

interface ShareBacklogDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export function ShareBacklogDialog({
	open,
	onOpenChange,
}: ShareBacklogDialogProps) {
	const profileQuery = useProfile();
	const updateProfile = useUpdateProfile();

	// The form reads from the saved profile by default; `draft` holds the
	// user's in-progress edits and overrides it. Clearing draft on close means
	// the next open reflects the latest saved values - no prop-sync Effect.
	const [draft, setDraft] = useState<{
		username: string;
		isPublic: boolean;
	} | null>(null);
	const [taken, setTaken] = useState(false);

	const profile = profileQuery.data;
	const username = draft?.username ?? profile?.username ?? "";
	const isPublic = draft?.isPublic ?? profile?.isPublic ?? false;

	const setOpen = (next: boolean) => {
		if (!next) {
			setDraft(null);
			setTaken(false);
		}
		onOpenChange(next);
	};

	// The saved, currently-public link is what visitors can actually reach.
	const liveUrl =
		profile?.isPublic && profile.username
			? `${typeof window !== "undefined" ? window.location.origin : ""}/u/${profile.username}`
			: null;

	const handleSave = () => {
		setTaken(false);
		updateProfile.mutate(
			{ username, isPublic },
			{
				onSuccess: () => setOpen(false),
				onError: (error) => {
					if (error instanceof UsernameTakenError) setTaken(true);
				},
			},
		);
	};

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Share your backlog</DialogTitle>
					<DialogDescription>
						Pick a username, turn it on, and send the link. Anyone who has it
						can see your games.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-4">
					<UsernameField
						id="share-username"
						username={username}
						onChange={(next) => {
							setTaken(false);
							setDraft({ username: next, isPublic });
						}}
						isTaken={taken}
					/>

					<div className="border-border flex items-center justify-between rounded-lg border p-3">
						<div className="pr-4">
							<p className="text-sm font-medium">Public backlog</p>
							<p className="text-muted-foreground text-xs">
								Anyone with the link can view it. Your notes stay private.
							</p>
						</div>
						<Switch
							checked={isPublic}
							onCheckedChange={(next) => setDraft({ username, isPublic: next })}
							aria-label="Make backlog public"
						/>
					</div>

					{liveUrl && <CopyLink url={liveUrl} />}
				</div>

				<DialogFooter>
					<Button variant="outline" onClick={() => setOpen(false)}>
						Cancel
					</Button>
					<Button
						onClick={handleSave}
						disabled={!isUsernameValid(username) || updateProfile.isPending}
					>
						{updateProfile.isPending ? "Saving…" : "Save"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
