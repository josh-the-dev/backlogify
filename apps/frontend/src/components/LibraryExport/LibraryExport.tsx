import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ExportFormat } from "@/lib/library-export";
import { saveFile } from "@/lib/save-file";
import { useAuth } from "@clerk/tanstack-react-start";
import { Link } from "@tanstack/react-router";
import { AlertCircle, Download, RotateCw, Search } from "lucide-react";
import type { ReactNode } from "react";
import {
	useExportLibrary,
	useIsSavingLibrary,
	type ExportResult,
} from "../../queries/library-export";
import { useUserGames } from "../../queries/user-games";

const isEmpty = (result: ExportResult | undefined) =>
	result?.status === "ready" && result.games === 0;

/** Download everything in your library, as a spreadsheet or as JSON. */
export function LibraryExport() {
	const { userId } = useAuth();
	const { data: games } = useUserGames();
	const exporting = useExportLibrary();

	// Signing out takes a moment, as on My Games
	if (!userId) return null;

	return (
		<div className="mx-auto w-full max-w-4xl px-6 py-10">
			<h1 className="font-display text-3xl font-bold tracking-tight">
				Export your library
			</h1>
			{games?.length === 0 || isEmpty(exporting.data) ? (
				<NothingToExport />
			) : (
				<Downloads exporting={exporting} />
			)}
		</div>
	);
}

function NothingToExport() {
	return (
		<div className="mt-6">
			<p className="font-medium">There is nothing to export yet</p>
			<p className="text-muted-foreground mt-1 text-sm">
				Once you add games, you can download them here whenever you like.
			</p>
			<Button size="sm" asChild className="mt-4">
				<Link to="/games">
					<Search className="size-4" />
					Browse games
				</Link>
			</Button>
		</div>
	);
}

function Downloads({
	exporting,
}: {
	exporting: ReturnType<typeof useExportLibrary>;
}) {
	const isSaving = useIsSavingLibrary();
	const { mutate, isPending, variables } = exporting;

	const download = (format: ExportFormat) =>
		mutate(format, {
			onSuccess: (result) => {
				if (result.status === "ready" && result.games > 0) {
					saveFile(result.file);
				}
			},
		});
	const buttonFor = (format: ExportFormat) => ({
		onClick: () => download(format),
		disabled: isSaving || isPending,
		isPending: isPending && variables === format,
	});

	return (
		<>
			<p className="text-muted-foreground mt-1 text-sm">
				It&apos;s your list, so take a copy whenever you like. Nothing here
				changes when you do.
			</p>
			<div className="mt-6 grid gap-4 sm:grid-cols-2">
				<FormatCard
					title="Spreadsheet"
					action={
						<DownloadButton {...buttonFor("csv")}>Download CSV</DownloadButton>
					}
				>
					<p>
						Best for most people. One row per game, with its status, dates,
						platforms and your note, for Excel, Google Sheets or Numbers.
					</p>
				</FormatCard>
				<FormatCard
					title="Full copy"
					action={
						<DownloadButton variant="outline" {...buttonFor("json")}>
							Download JSON
						</DownloadButton>
					}
				>
					<p>
						For a backup or another app. The same games and notes, plus your
						username and what you share.
					</p>
				</FormatCard>
			</div>
			<div className="mt-4 min-h-16 text-sm">
				{isSaving && (
					<p className="text-muted-foreground">
						Your last changes are still being saved.
					</p>
				)}
				<Outcome exporting={exporting} onRetry={download} />
			</div>
			<GoodToKnow />
		</>
	);
}

function FormatCard({
	title,
	action,
	children,
}: {
	title: string;
	action: ReactNode;
	children: ReactNode;
}) {
	return (
		<section className="border-border/60 bg-card flex flex-col rounded-xl border p-5">
			<h2 className="text-lg font-semibold">{title}</h2>
			<div className="text-muted-foreground mt-1 mb-5 text-sm">{children}</div>
			<div className="mt-auto">{action}</div>
		</section>
	);
}

function DownloadButton({
	isPending,
	children,
	...props
}: {
	isPending: boolean;
	disabled: boolean;
	onClick: () => void;
	variant?: "outline";
	children: string;
}) {
	return (
		<Button size="sm" {...props}>
			<Download className="size-4" />
			{isPending ? "Preparing…" : children}
		</Button>
	);
}

function Outcome({
	exporting: { data, isError, variables },
	onRetry,
}: {
	exporting: ReturnType<typeof useExportLibrary>;
	onRetry: (format: ExportFormat) => void;
}) {
	return (
		<>
			{isError && variables && (
				<Alert variant="destructive">
					<AlertCircle className="size-4" />
					<AlertDescription>
						<p>Couldn&apos;t export your library. Nothing was downloaded.</p>
						<Button
							variant="outline"
							size="sm"
							onClick={() => onRetry(variables)}
							className="text-foreground mt-2"
						>
							<RotateCw className="size-4" />
							Try again
						</Button>
					</AlertDescription>
				</Alert>
			)}
			{/* Always there, so screen readers notice when it fills */}
			<div role="status">
				{data?.status === "unavailable" && (
					<p>
						Exporting isn&apos;t ready yet. Nothing was downloaded, so try again
						in a minute.
					</p>
				)}
				{data?.status === "ready" && (
					<p>
						Your file is ready, with {data.games}{" "}
						{data.games === 1 ? "game" : "games"}. Didn&apos;t get it?{" "}
						<button
							type="button"
							onClick={() => saveFile(data.file)}
							className="text-primary underline underline-offset-4"
						>
							Save again
						</button>
					</p>
				)}
			</div>
		</>
	);
}

function GoodToKnow() {
	return (
		<section className="mt-6">
			<h2 className="text-lg font-semibold">Good to know</h2>
			<ul className="text-muted-foreground mt-2 list-disc space-y-2 pl-5 text-sm">
				<li>
					Both files include your private notes, so think twice before passing
					them on.
				</li>
				<li>
					Covers and times to beat are left out, because they aren&apos;t ours
					to give away. Game names and IDs come from{" "}
					<a
						href="https://rawg.io"
						target="_blank"
						rel="noopener noreferrer"
						className="text-primary underline underline-offset-4"
					>
						RAWG
					</a>
					.
				</li>
				<li>
					If Excel puts everything in one column, open the file from its Data
					menu, with From Text/CSV.
				</li>
				<li>
					In the spreadsheet, names and notes that start like a formula get an
					apostrophe in front, so they can&apos;t run as one. The full copy has
					them as you wrote them.
				</li>
			</ul>
		</section>
	);
}
