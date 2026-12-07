#!/usr/bin/env node
/**
 * The Software Factory the landing page runs, as one script.
 *
 *   node scripts/site-factory.mjs        (after `pnpm build`)
 *
 * Compiles the starter (`packages/core/starters/software-factory/`) with
 * the built checker, hands the compiled app and the starter's example
 * records to `apps/site/factory.js`, and bundles that with the offline
 * embed and React into `docs/site/factory.js`: one file, minified, no
 * compiler, no studio and no model in it. Like `chapters.js` it is
 * committed; its first line names the starter file it was built from and
 * the compiled format, and `tests/site.test.ts` fails when either has moved
 * on without it.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { OFFLINE_LEAVES_OUT } from "./lib/bundle-budget.mjs";
import { graviewSources } from "./lib/graview-sources.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TEMPLATE = "packages/core/starters/software-factory/software-factory.template.json";

const core = (entry) => import(pathToFileURL(resolve(repoRoot, "packages/core/dist", entry)).href);
const { compileDocument } = await core("check.js");
const { serializeCompiled, COMPILED_FORMAT } = await core("compiled.js");

const text = readFileSync(resolve(repoRoot, TEMPLATE), "utf8");
const template = JSON.parse(text);
const compiled = compileDocument(template.document);
if (!compiled.ok) {
  process.stderr.write(`The Software Factory starter does not compile:\n${compiled.findings.map((f) => `  ${f.message}`).join("\n")}\n`);
  process.exit(1);
}
const stamp = { template: createHash("sha256").update(text).digest("hex").slice(0, 16), format: COMPILED_FORMAT };
const starter = { compiled: serializeCompiled(compiled), seed: { nodes: template.seed.nodes, edges: template.seed.edges }, stamp };

const require = createRequire(join(repoRoot, "packages/embed/package.json"));
const esbuild = require("esbuild");
const result = await esbuild.build({
  entryPoints: [resolve(repoRoot, "apps/site/factory.js")],
  // React and the rest resolve from the embed's own dependencies, as a product's bundler would find them.
  nodePaths: [resolve(repoRoot, "packages/embed/node_modules"), resolve(repoRoot, "node_modules")],
  bundle: true,
  splitting: false,
  format: "iife",
  platform: "browser",
  target: "es2022",
  minify: true,
  jsx: "automatic",
  legalComments: "none",
  // One file, so no chunk is ever fetched again: the retry that reads its own URL has nothing to retry (packages/core/src/retry.ts).
  define: { "process.env.NODE_ENV": '"production"', "import.meta.url": '""' },
  plugins: [
    graviewSources(repoRoot),
    {
      name: "graview-site-factory",
      setup(build) {
        build.onResolve({ filter: /^graview-site:factory$/ }, () => ({ path: "factory", namespace: "graview-site" }));
        build.onLoad({ filter: /.*/, namespace: "graview-site" }, () => ({ contents: JSON.stringify(starter), loader: "json" }));
      },
    },
  ],
  write: false,
  metafile: true,
  logLevel: "warning",
});
/* What the offline embed leaves out stays out of the page's copy too: no compiler, no studio, no AI. */
const inOutput = Object.values(result.metafile.outputs).flatMap((output) => Object.entries(output.inputs).filter(([, { bytesInOutput }]) => bytesInOutput > 0).map(([input]) => input));
const carried = inOutput.filter((input) => input.includes("packages/studio/") || OFFLINE_LEAVES_OUT.some((module) => input.endsWith(module)));
if (carried.length > 0) {
  process.stderr.write(`docs/site/factory.js would carry what the offline embed leaves out:\n${carried.map((input) => `  ${input}`).join("\n")}\n`);
  process.exit(1);
}
const banner = `/* graview-site:factory template=${stamp.template} format=${stamp.format} — built by scripts/site-factory.mjs from ${TEMPLATE}; do not edit. */\n`;
const out = resolve(repoRoot, "docs/site/factory.js");
writeFileSync(out, banner + result.outputFiles[0].text);
process.stdout.write(`wrote docs/site/factory.js (${(Buffer.byteLength(banner + result.outputFiles[0].text) / 1024).toFixed(0)} KB)\n`);
