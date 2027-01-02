import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { describeFinishes } from "@/lib/year-in-review";
import type { YearGame } from "@backlogify/types";
import { Download, Share2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { UsernameTakenError, useProfile } from "../../queries/profiles";
import { useSetYearShared, useSharedYears } from "../../queries/years";
import { CopyLink } from "../CopyLink";
import { isUsernameValid, UsernameField } from "../UsernameField";

interface ShareYearProps {
	year: number;
	finishes: YearGame[];
	/** Changes when the library does, so the picture is fetched again */
	version: number;
}

/**
 * The card for a year, and the switch that puts it online. Needs the library
 * to have loaded, so it never renders on the server.
 */
export function ShareYear({ year, finishes, version }: ShareYearProps) {
	const { data: shared } = useSharedYears();
	const { data: profile, isSuccess: hasProfile } = useProfile();

	// Null means the backend can't do this yet, and then it can't draw the card
	if (!shared || !hasProfile) return null;

	const isShared = shared.years.includes(year);
	const username = profile?.username ?? null;
	if (finishes.length === 0 && !isShared) return null;

	return (
		<section
			aria-labelledby="share-year"
			className="border-border/60 bg-card mt-14 rounded-xl border p-5 sm:p-6"
		>
			<h2 id="share-year" className="text-lg font-semibold">
				{finishes.length > 0 ? "Your card" : `Your ${year} is shared`}
			</h2>
			<div className="mt-4 grid gap-6 lg:grid-cols-2">
				{finishes.length > 0 ? (
					<Card
						year={year}
						finishes={finishes}
						version={`${version}-${isShared}`}
					/>
				) : (
					<p className="text-muted-foreground text-sm">
						Without finish dates there is nothing to show, so the link
						doesn&apos;t work for now.
					</p>
				)}
				{username ? (
					<Sharing year={year} isShared={isShared} username={username} />
				) : (
					<ClaimAndShare year={year} />
				)}
			</div>
		</section>
	);
}

function Card({
	year,
	finishes,
	version,
}: {
	year: number;
	finishes: YearGame[];
	version: string;
}) {
	const card = `/year-in-review/${year}/card.png?v=${version}`;

	return (
		<div>
			<img
				src={card}
				width={1200}
				height={630}
				alt={`Card for ${year}: ${describeFinishes(finishes)}`}
				className="border-border/60 h-auto w-full rounded-lg border"
			/>
			<div className="mt-3 flex flex-wrap gap-2">
				<Button variant="outline" size="sm" asChild>
					<a href={card} download={`backlogify-${year}.png`}>
						<Download className="size-4" />
						Save image
					</a>
				</Button>
				<Button variant="outline" size="sm" asChild>
					<a
						href={`${card}&size=tall`}
						download={`backlogify-${year}-tall.png`}
					>
						<Download className="size-4" />
						Save tall image
					</a>
				</Button>
			</div>
			<p className="text-muted-foreground mt-2 text-xs">
				Saving an image doesn&apos;t make anything public.
			</p>
		</div>
	);
}

function WhatIsShared({ year }: { year: number }) {
	return (
		<p className="text-muted-foreground text-xs">
			Anyone with the link sees your username and the games you finished in{" "}
			{year}, with their dates. Notes and everything else in your library stay
			as they are.
		</p>
	);
}

function Sharing({
	year,
	isShared,
	username,
}: {
	year: number;
	isShared: boolean;
	username: string;
}) {
	const setShared = useSetYearShared();
	const url = `${window.location.origin}/u/${username}/${year}`;

	const handleShare = () =>
		navigator.share({ title: `${username}'s ${year}`, url }).catch(() => {
			// They closed the menu
		});

	return (
		<div className="space-y-4">
			<div className="border-border flex items-center justify-between gap-4 rounded-lg border p-3">
				<div>
					<p className="text-sm font-medium">Public page for {year}</p>
					<WhatIsShared year={year} />
				</div>
				<Switch
					checked={isShared}
					disabled={setShared.isPending}
					onCheckedChange={(next) => setShared.mutate({ year, isShared: next })}
					aria-label={`Share ${year}`}
				/>
			</div>
			{isShared && (
				<>
					<CopyLink url={url} />
					{"share" in navigator && (
						<Button size="sm" onClick={handleShare}>
							<Share2 className="size-4" />
							Share link
						</Button>
					)}
					<p className="text-muted-foreground text-xs">
						Turning this off takes the page down straight away. It can&apos;t
						take back pictures people saved, or previews that chat apps already
						copied.
					</p>
				</>
			)}
		</div>
	);
}

/** For someone who has never shared anything, so has no address yet. */
function ClaimAndShare({ year }: { year: number }) {
	const setShared = useSetYearShared();
	const [username, setUsername] = useState("");
	const isTaken = setShared.error instanceof UsernameTakenError;

	const handleSubmit = (event: FormEvent) => {
		event.preventDefault();
		setShared.mutate({ year, isShared: true, username });
	};

	return (
		<form onSubmit={handleSubmit} className="space-y-4">
			<p className="text-sm">
				Pick a username to share your {year}. Your backlog stays private.
			</p>
			<UsernameField
				id="year-username"
				username={username}
				onChange={(next) => {
					setShared.reset();
					setUsername(next);
				}}
				isTaken={isTaken}
			/>
			<WhatIsShared year={year} />
			<Button
				type="submit"
				size="sm"
				disabled={!isUsernameValid(username) || setShared.isPending}
			>
				<Share2 className="size-4" />
				{setShared.isPending ? "Sharing…" : `Share my ${year}`}
			</Button>
		</form>
	);
}
