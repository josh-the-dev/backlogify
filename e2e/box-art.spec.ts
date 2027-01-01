import { expect, open, test } from "./fixtures";

const ART = "https://images.igdb.com/igdb/image/upload/t_cover_big/gta1.jpg";
const RAWG = "https://media.rawg.io/media/games/gta.jpg";
// As big as a real one. A 1 x 1 picture counts as 0 wide on sharp screens.
const PICTURE = {
	contentType: "image/svg+xml",
	body: '<svg xmlns="http://www.w3.org/2000/svg" width="264" height="352"/>',
};

const shown = (image: HTMLImageElement) => [
	image.getAttribute("src"),
	image.naturalWidth > 0,
];

test("a game shows its box art", async ({ page, context }) => {
	await context.route("https://images.igdb.com/**", (route) =>
		route.fulfill(PICTURE),
	);
	await open(page, "/games/3498");
	const cover = page.locator('[data-cover="page"]');
	await expect.poll(() => cover.evaluate(shown)).toEqual([ART, true]);
});

// The page is rendered on the server, so the image can fail before React runs
test("RAWG's picture takes over if IGDB's is gone", async ({
	page,
	context,
}) => {
	await context.route("https://media.rawg.io/**", (route) =>
		route.request().url() === RAWG ? route.fulfill(PICTURE) : route.abort(),
	);
	await open(page, "/games/3498");
	const cover = page.locator('[data-cover="page"]');
	await expect.poll(() => cover.evaluate(shown)).toEqual([RAWG, true]);
});

test("the footer credits both sources", async ({ page }) => {
	await open(page, "/");
	const footer = page.getByRole("contentinfo");
	await expect(footer.getByRole("link", { name: /RAWG/ })).toBeVisible();
	await expect(footer.getByRole("link", { name: /IGDB/ })).toHaveAttribute(
		"href",
		"https://www.igdb.com",
	);
});
