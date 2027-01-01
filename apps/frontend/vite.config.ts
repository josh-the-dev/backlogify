import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { nitro } from "nitro/vite";

const config = defineConfig({
	resolve: { tsconfigPaths: true },
	plugins: [
		tailwindcss(),
		tanstackStart({ server: { build: { inlineCss: true } } }),
		nitro(),
		viteReact(),
	],
	optimizeDeps: {
		include: ["@clerk/tanstack-react-start"],
	},
	css: {
		transformer: "postcss",
	},
	server: {
		port: 3000,
	},
});

export default config;
