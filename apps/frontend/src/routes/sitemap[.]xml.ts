import { createFileRoute } from "@tanstack/react-router";
import { SITE_URL } from "../lib/seo";
import { getPopularGames } from "../server/games";

/* 100 games. The backend caches each page for a day, so this costs RAWG
   little however often it is crawled. */
const POPULAR_PAGES = [1, 2, 3, 4, 5];

export const Route = createFileRoute("/sitemap.xml")({
	server: {
		handlers: {
			GET: async () => {
				let games;
				try {
					const pages = await Promise.all(
						POPULAR_PAGES.map((page) => getPopularGames({ data: { page } })),
					);
					games = pages.flat();
				} catch {
					// Better no sitemap for now than one missing most of its pages
					return new Response("Sitemap unavailable", { status: 503 });
				}

				// RAWG can shift a game between pages mid-fetch
				const paths = new Set([
					"/",
					"/games",
					...games.map((game) => `/games/${game.id}`),
				]);
				const urls = [...paths]
					.map((path) => `<url><loc>${SITE_URL}${path}</loc></url>`)
					.join("\n");

				return new Response(
					`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
					{
						headers: {
							"Content-Type": "application/xml; charset=utf-8",
							"Cache-Control": "public, max-age=3600",
						},
					},
				);
			},
		},
	},
});
