import { Input } from "@/components/ui/input";
import { RESERVED_USERNAMES, USERNAME_PATTERN } from "@backlogify/types";

/** The rules the backend enforces, for instant feedback. */
export function isUsernameValid(username: string): boolean {
	return USERNAME_PATTERN.test(username) && !RESERVED_USERNAMES.has(username);
}

function getProblem(username: string, isTaken: boolean): string | null {
	if (isTaken) return "That username is taken. Try another.";
	if (RESERVED_USERNAMES.has(username)) {
		return "That username isn't available. Try another.";
	}
	if (username && !isUsernameValid(username)) {
		return "3-30 characters: letters, numbers, hyphens or underscores, starting and ending with a letter or number.";
	}
	return null;
}

export function UsernameField({
	id,
	username,
	onChange,
	isTaken,
}: {
	id: string;
	username: string;
	onChange: (username: string) => void;
	isTaken: boolean;
}) {
	const problem = getProblem(username, isTaken);

	return (
		<div className="space-y-1.5">
			<label htmlFor={id} className="text-sm font-medium">
				Username
			</label>
			<div className="flex items-center gap-2">
				<span className="text-muted-foreground text-sm">/u/</span>
				<Input
					id={id}
					value={username}
					onChange={(e) => onChange(e.target.value.toLowerCase().trim())}
					placeholder="your-name"
					maxLength={30}
					aria-invalid={problem !== null}
					autoComplete="off"
				/>
			</div>
			{problem && <p className="text-destructive text-xs">{problem}</p>}
		</div>
	);
}
