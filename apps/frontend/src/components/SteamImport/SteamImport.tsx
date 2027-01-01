import type { AddUserGame, UserGame } from "@backlogify/types";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { canSetPlatforms } from "@/lib/platforms";
import { NO_CHOICES } from "@/lib/steam-import";
import { useSteamLibrary } from "../../queries/steam";
import { useImportGames, useUserGames } from "../../queries/user-games";
import type { SteamLibraryResult } from "../../server/steam";
import { SteamGameList } from "./SteamGameList";
import { SteamNotice, type SteamProblem } from "./SteamNotice";
import { SteamProfileForm } from "./SteamProfileForm";

const toOwnedIds = (games: UserGame[] = []) =>
	new Set(games.map(({ externalServiceId }) => externalServiceId));

function findProblem(
	isError: boolean,
	result: SteamLibraryResult | undefined,
): SteamProblem | null {
	if (isError) return "failed";
	if (!result) return null;
	if (result.status !== "found") return result.status;
	const { games, pending, unmatched } = result;
	const isEmpty = games.length + pending.length + unmatched.length === 0;
	return isEmpty ? "no-games" : null;
}

/** Pick games from a Steam profile, and add them all at once. */
export function SteamImport() {
	const navigate = useNavigate();
	const [profile, setProfile] = useState<string | null>(null);
	// Kept here, so checking again doesn't lose them
	const [choices, setChoices] = useState(NO_CHOICES);
	const steam = useSteamLibrary(profile);
	const importing = useImportGames();
	const { data: library } = useUserGames();
	const owned = useMemo(() => toOwnedIds(library), [library]);

	const problem = findProblem(steam.isError, steam.data);
	const found = !problem && steam.data?.status === "found" ? steam.data : null;

	const handleFind = (next: string) => {
		if (next === profile) {
			void steam.refetch();
			return;
		}
		setProfile(next);
		setChoices(NO_CHOICES);
	};

	const handleImport = (games: AddUserGame[]) =>
		importing.mutate(games, {
			onSuccess: () => navigate({ to: "/my-games" }),
		});

	return (
		<div className="mx-auto w-full max-w-6xl px-6 py-10">
			<h1 className="font-display text-3xl font-bold tracking-tight">
				Import from Steam
			</h1>
			<p className="text-muted-foreground mt-1 text-sm">
				See what you own, pick the games you care about, and add them in one go.
				{canSetPlatforms(library ?? []) &&
					" They're marked as on PC, which you can change later."}
			</p>
			<SteamProfileForm onSubmit={handleFind} isLoading={steam.isFetching} />
			{problem && <SteamNotice problem={problem} />}
			{found && (
				<SteamGameList
					library={found}
					owned={owned}
					choices={choices}
					onChoose={setChoices}
					onImport={handleImport}
					isImporting={importing.isPending}
					onCheckAgain={() => void steam.refetch()}
					isChecking={steam.isFetching}
				/>
			)}
			<p className="text-muted-foreground mt-10 max-w-xl text-xs leading-relaxed">
				Only import your own profile. We ask Steam for your games when you tell
				us to, and don&apos;t save your profile, only the games you add. See{" "}
				<Link
					to="/privacy"
					className="hover:text-foreground underline underline-offset-4"
				>
					Privacy
				</Link>
				. Steam&apos;s data is provided as is, without any warranty. Backlogify
				isn&apos;t affiliated with or endorsed by Valve. Steam is a trademark of
				Valve Corporation.
			</p>
		</div>
	);
}
