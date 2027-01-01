import { auth } from "@clerk/tanstack-react-start/server";
import { type ParsedLocation, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";

const isSignedInFn = createServerFn({ method: "GET" }).handler(
	async () => (await auth()).isAuthenticated,
);

/** For beforeLoad: sends signed-out visitors to sign in, and back afterwards. */
export async function requireSignIn(location: ParsedLocation) {
	if (await isSignedInFn()) return;
	throw redirect({ to: "/sign-in", search: { redirect: location.href } });
}
