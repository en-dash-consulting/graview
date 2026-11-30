#!/usr/bin/env node
/**
 * THE GRAVERSE PAGE THE HUB SERVES, BUILT ONCE (FR-245).
 *
 * `graview hub start` serves every app a person registered as one page, the
 * Graverse, at the hub's own address. Like the preview page, it is bundled
 * here at `pnpm build`, from the workspace's sources, into
 * `packages/graview/dist/graverse/`: inside the `graview` package's
 * `files`, so it rides with the tool a person runs and never with a
 * product's runtime dependencies. Two entries: `page.js`, the plain page
 * (the index, find, every panel; no `three`), and `space.js`, the drawing,
 * which the page fetches only where WebGL is there and which carries
 * `three`. Their assets are served under `/graverse/`.
 *
 *   node scripts/build-graverse-page.mjs
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { workspaceSources } from "./lib/hosted-page.mjs";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(repo, "packages/graview/dist/graverse");
const esbuild = createRequire(join(repo, "packages/embed/package.json"))("esbuild");

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#070910">
<title>Graverse</title>
<link rel="modulepreload" href="/graverse/page.js">
<style>html,body{margin:0;height:100%;background:#070910}</style>
</head>
<body>
<main id="graverse"></main>
<script type="module" src="/graverse/page.js"></script>
</body>
</html>
`;

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const built = await esbuild.build({
  entryPoints: { page: join(repo, "packages/graview/graverse/page.js"), space: join(repo, "packages/graverse/src/space.ts") },
  bundle: true,
  format: "esm",
  splitting: true,
  platform: "browser",
  target: "es2022",
  minify: true,
  outdir: out,
  publicPath: "/graverse/",
  entryNames: "[name]",
  chunkNames: "chunk.[hash]",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [workspaceSources(repo)],
  metafile: true,
  logLevel: "warning",
});
writeFileSync(join(out, "index.html"), PAGE);
const outputs = Object.entries(built.metafile.outputs);
const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;
const pageBytes = outputs.filter(([path]) => /page\.js$/.test(path)).reduce((sum, [, one]) => sum + one.bytes, 0);
const all = outputs.reduce((sum, [, one]) => sum + one.bytes, 0);
process.stdout.write(`the Graverse page: ${kb(pageBytes)} up front, ${kb(all)} with its drawing, in packages/graview/dist/graverse\n`);
