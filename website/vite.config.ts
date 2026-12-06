// The Agentopia website: the landing page (index.html) and the Office Builder demo it shows in an iframe
// (builder.html). Both import the app's own code from ../src. Run from the repository root: npm run site.
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
// @ts-expect-error no @types/node in this project
import process from "node:process";
// @ts-expect-error no @types/node in this project
import { fileURLToPath } from "node:url";

const root: string = fileURLToPath(new URL(".", import.meta.url));

// Social cards need absolute links. Vercel sets VERCEL_PROJECT_PRODUCTION_URL at build time; SITE_URL overrides it.
const site: string =
  process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");

/** The website is silent: every UI and builder sound plays through src/sound/play.ts, so that one module becomes a no-op. */
const silent: Plugin = {
  name: "agentopia-silent",
  enforce: "pre",
  load(id) {
    if (id.replace(/\\/g, "/").endsWith("/src/sound/play.ts")) return "export function play() {}";
  },
};

const siteUrl: Plugin = {
  name: "agentopia-site-url",
  transformIndexHtml: (html) => html.replaceAll("%SITE_URL%", site),
};

export default defineConfig({
  root,
  plugins: [silent, siteUrl, react(), tailwindcss()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: { main: `${root}index.html`, builder: `${root}builder.html` },
    },
  },
});
