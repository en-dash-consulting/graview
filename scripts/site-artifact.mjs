#!/usr/bin/env node
/**
 * The page, as an artifact body.
 *
 * `docs/site/index.html` is the source and a complete document: it opens by
 * double-clicking and deploys to any static host. Publishing it as a Claude
 * artifact needs the opposite shape — the host supplies the doctype, the head
 * and the body, and rejects a file that brings its own.
 *
 * So there is one source and this strips the wrapper off it, rather than two
 * files drifting apart.
 *
 *   node scripts/site-artifact.mjs [out-path]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(resolve(repoRoot, "docs/site/index.html"), "utf8");

const title = /<title>([\s\S]*?)<\/title>/.exec(source)?.[1] ?? "Graview";
const links = [...source.matchAll(/^<link rel="(?:preconnect|stylesheet)"[^>]*>$/gm)].map((m) => m[0]);
const open = source.indexOf("<body>");
const close = source.lastIndexOf("</body>");
if (open === -1 || close === -1) {
  process.stderr.write("docs/site/index.html has no <body> to strip.\n");
  process.exit(1);
}

/*
 * The chapter pictures live beside the page as files; the artifact host
 * blocks every external image, so they ride along inlined. The page's own
 * copy keeps the file references — one source, two renderings.
 */
const inlined = source.slice(open + "<body>".length, close).trim().replace(
  /src="\.\.\/progression\/([^"]+\.png)"/g,
  (_, file) => `src="data:image/png;base64,${readFileSync(resolve(repoRoot, "docs/progression", file)).toString("base64")}"`,
);
// The chapters' script rides along inlined too: the host loads no external script.
const withScript = inlined.replace(
  /<script src="chapters\.js"><\/script>/,
  () => `<script>${readFileSync(resolve(repoRoot, "docs/site/chapters.js"), "utf8").replace(/<\/script>/g, "<\\/script>")}</script>`,
);
// And the home's map: three.js and the script that draws with it, inline, in that order.
const inline = (file) => readFileSync(resolve(repoRoot, "docs/site", file), "utf8").replace(/<\/script>/g, "<\\/script>");
const withHome = withScript.replace(/<script src="home\.js"><\/script>/, () => `<script>${inline("vendor/three-r128.min.js")}</script>\n<script>${inline("home.js")}</script>`);
// And the Software Factory floor, which the page fetches when its section nears: here it is on the page before
// the loader runs, so the loader mounts it from window.graviewFactory without a fetch.
const withFactory = withHome.replace(/<script>\n\/\*\n \* THE FACTORY, WHEN IT IS NEAR\./, (m) => `<script>${inline("factory.js")}</script>\n${m}`);
if (withFactory === withHome) {
  process.stderr.write("docs/site/index.html's factory loader moved; scripts/site-artifact.mjs no longer finds where to put factory.js.\n");
  process.exit(1);
}
const body = [`<title>${title}</title>`, ...links, "", withFactory, ""].join("\n");

const out = process.argv[2] ?? resolve(tmpdir(), "graview-artifact.html");
writeFileSync(out, body, "utf8");
process.stdout.write(`${out}\n`);
