import type { ClerkProvider } from "@clerk/tanstack-react-start";
import type { ComponentProps } from "react";
import { BRAND } from "./brand-colors";

/** Makes Clerk's sign-in box and account menu look like the rest of the site. */
export const clerkAppearance: ComponentProps<
	typeof ClerkProvider
>["appearance"] = {
	options: { logoImageUrl: "/icon.svg" },
	variables: {
		colorPrimary: BRAND.primary,
		colorPrimaryForeground: BRAND.primaryForeground,
		colorBackground: BRAND.card,
		colorForeground: BRAND.foreground,
		colorMuted: BRAND.secondary,
		colorMutedForeground: BRAND.mutedForeground,
		colorInput: BRAND.secondary,
		colorInputForeground: BRAND.foreground,
		// Clerk mixes its borders and hovers from it, so it has to be light
		colorNeutral: BRAND.foreground,
		colorDanger: BRAND.destructive,
		colorRing: BRAND.primary,
		fontFamily: '"Figtree Variable", sans-serif',
		borderRadius: "0.5rem",
	},
};
