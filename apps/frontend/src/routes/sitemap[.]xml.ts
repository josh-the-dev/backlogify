import { createFileRoute } from "@tanstack/react-router";
import { SITE_URL } from "../lib/seo";
import { getCommunityGameIds } from "../server/games";

export const Route = createFileRoute("/sitemap.xml")({
	server: {
		handlers: {
			GET: async () => {
				// Other game pages are noindex, so they don't belong here
				let games;
				try {
					games = await getCommunityGameIds();
				} catch {
					// Better no sitemap for now than one missing most of its pages
					return new Response("Sitemap unavailable", { status: 503 });
				}

				const paths = [
					"/",
					"/games",
					"/privacy",
					...games.ids.map((id) => `/games/${id}`),
				];
				const urls = paths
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
