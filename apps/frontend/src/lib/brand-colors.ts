// The colours in styles.css, in hex, for what can't read CSS: pictures, icons
// and Clerk's sign-in box. brand-colors.test.ts fails if the two differ.
export const BRAND = {
	background: "#080b10",
	card: "#0f1319",
	secondary: "#181d24",
	border: "#1f242b",
	foreground: "#edebe7",
	mutedForeground: "#9a9fa6",
	primary: "#f47f46",
	primaryForeground: "#1a0b05",
	destructive: "#e62b34",
} as const;
