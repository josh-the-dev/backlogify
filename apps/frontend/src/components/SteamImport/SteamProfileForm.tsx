import { parseSteamProfile } from "@backlogify/types";
import { Loader2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface SteamProfileFormProps {
	onSubmit: (profile: string) => void;
	isLoading: boolean;
}

export function SteamProfileForm({
	onSubmit,
	isLoading,
}: SteamProfileFormProps) {
	const [profile, setProfile] = useState("");
	const [isInvalid, setIsInvalid] = useState(false);

	const handleSubmit = (event: FormEvent) => {
		event.preventDefault();
		const isProfile = parseSteamProfile(profile) !== null;
		setIsInvalid(!isProfile);
		if (isProfile) onSubmit(profile.trim());
	};

	return (
		<form onSubmit={handleSubmit} className="mt-6 max-w-xl" noValidate>
			<label htmlFor="steam-profile" className="text-sm font-medium">
				Your Steam profile link
			</label>
			<div className="mt-2 flex flex-col gap-2 sm:flex-row">
				<Input
					id="steam-profile"
					value={profile}
					onChange={(event) => {
						setProfile(event.target.value);
						setIsInvalid(false);
					}}
					placeholder="steamcommunity.com/id/yourname"
					autoComplete="off"
					autoCapitalize="none"
					spellCheck={false}
					aria-invalid={isInvalid}
					aria-describedby="steam-profile-help"
				/>
				<Button type="submit" disabled={isLoading}>
					{isLoading && <Loader2 className="motion-safe:animate-spin" />}
					{isLoading ? "Asking Steam..." : "Find my games"}
				</Button>
			</div>
			<p
				id="steam-profile-help"
				role={isInvalid ? "alert" : undefined}
				className={`mt-2 text-sm ${isInvalid ? "text-destructive" : "text-muted-foreground"}`}
			>
				{isInvalid
					? "That doesn't look like a Steam profile. Copy the address of your profile page on steamcommunity.com."
					: "Open your profile on steamcommunity.com and copy its address. A 17-digit Steam ID works too."}
			</p>
		</form>
	);
}
