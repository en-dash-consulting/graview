#!/usr/bin/env node
/**
 * THE PAGE `graview preview` SERVES, BUILT ONCE.
 *
 * `graview preview <document>` has to draw Graview's own faces for a
 * stranger who has a document and a snapshot and no product: from `npx
 * graview`, with no vite, no React in their tree and nothing to bundle. So
 * the page is bundled here, at `pnpm build`, the way Graview Cloud bundles
 * its shell (`lib/hosted-page.mjs`: esbuild, ESM, split, minified, React
 * inside, zod's locales cut to English, the studio stubbed out), from the
 * workspace's sources, into `packages/graview/dist/preview/` — inside the
 * `graview` package's `files`, so it rides with the tool a person runs and
 * never with a product's runtime dependencies. `@graview/ship/cli`'s
 * `preview` serves it; the dispatcher hands it the directory.
 *
 *   node scripts/build-preview-page.mjs
 */
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { firstDrawChunks } from "../packages/embed/dist/first-draw.js";
import { writePreviewInputs } from "./lib/coverage.mjs";
import { doorsOpenAtOnce, englishOnly, noStudio, preloadLinks, workspaceSources } from "./lib/hosted-page.mjs";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(repo, "packages/graview/dist/preview");
const esbuild = createRequire(join(repo, "packages/embed/package.json"))("esbuild");

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Graview preview</title>
<!--preloads-->
<style>html,body{margin:0;height:100%}#graview-app{min-height:100dvh}</style>
</head>
<body>
<div id="graview-app"></div>
<script type="module" src="/page.js"></script>
</body>
</html>
`;

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const built = await esbuild.build({
  entryPoints: { page: join(repo, "packages/graview/preview/page.js") },
  bundle: true,
  format: "esm",
  splitting: true,
  platform: "browser",
  target: "es2022",
  minify: true,
  outdir: out,
  entryNames: "[name]",
  chunkNames: "chunk.[hash]",
  define: { "process.env.NODE_ENV": '"production"' },
  // Every workspace source is written for the automatic runtime; said here, since a door a plain script opens (`import("@graview/embed/form")`) is not read with its package's tsconfig.
  jsx: "automatic",
  plugins: [englishOnly, noStudio, workspaceSources(repo)],
  metafile: true,
  write: false,
  logLevel: "warning",
});
for (const file of doorsOpenAtOnce(built.outputFiles, built.metafile)) writeFileSync(file.path, file.text);
// What the page was built from: a harness that opens it read every one of these (lib/coverage.mjs, for `pnpm verify --changed`).
writePreviewInputs(built.metafile, repo);
// The head names the pages face's chunks and what it opens as it first draws (FR-194), as a host names them from its own build.
const head = preloadLinks(built.metafile, { entry: "page.js", faces: ["pages"], fetches: ["/graview/document"], chunks: firstDrawChunks(built.metafile, "pages") });
writeFileSync(join(out, "index.html"), PAGE.replace("<!--preloads-->", head));
/*
 * THE OPENING SCREEN'S RENDERER, BESIDE THE PAGE (Roadmap f-splash-in-document):
 * `@graview/pages/splash` has no import, so it bundles to one small module
 * the dispatcher hands `preview`, and the tool takes no dependency on the
 * pages face (whose React peer `npx graview` would otherwise install).
 */
await esbuild.build({
  entryPoints: { splash: join(repo, "packages/pages/src/splash.ts") },
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  minify: true,
  outdir: out,
  entryNames: "[name]",
  logLevel: "warning",
});

/*
 * WHAT SEARCH AND AI ARE ANSWERED, FOR `graview serve` (Graview HQ
 * feature:f-app-found-by-search-and-ai): `@graview/pages/found` and the
 * static page it writes with, which import no React, bundled to one module
 * the dispatcher hands `serve`, `@graview/core` left to the copy the tool
 * already installs, so the store it is handed and the module that reads it
 * share one core.
 */
await esbuild.build({
  entryPoints: { found: join(repo, "packages/pages/src/found.ts") },
  bundle: true,
  format: "esm",
  platform: "node",
  target: "es2022",
  external: ["@graview/core", "@graview/core/*"],
  outdir: join(repo, "packages/graview/dist/found"),
  entryNames: "[name]",
  logLevel: "warning",
});

const bytes = readdirSync(out).reduce((sum, file) => sum + statSync(join(out, file)).size, 0);
process.stdout.write(`the preview page: ${readdirSync(out).length} files, ${Math.round(bytes / 1024)} KB, in packages/graview/dist/preview\n`);
