#!/usr/bin/env node
/**
 * The Software Factory's floor the landing page runs, as one script.
 *
 *   node scripts/site-factory.mjs        (pnpm site:factory)
 *
 * Compiles the starter (`packages/core/starters/software-factory/`) with
 * the checker from the same sources the bundle is built from (never a
 * `dist` that may be last week's), reads its home view (`floor.js`, beside
 * the template) and the light tokens a project made from it draws with, and
 * bundles them with `apps/site/factory.js` — a store, `appFrom`, the worker
 * host's `workerViewProps`, and a small `graview` global the view runs
 * against — into `docs/site/factory.js`: one file, minified, with no
 * compiler, no studio, no model and no React in it. Like `chapters.js` it is
 * committed; its first line names what it was built from and the compiled
 * format, and `tests/site.test.ts` fails when either has moved on without it.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { OFFLINE_LEAVES_OUT } from "./lib/bundle-budget.mjs";
import { graviewSources } from "./lib/graview-sources.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TEMPLATE = "packages/core/starters/software-factory/software-factory.template.json";

const require = createRequire(join(repoRoot, "packages/embed/package.json"));
const esbuild = require("esbuild");

/* The compiler, from source: the compiled app and the page that reads it back come from one tree. */
const compilerAt = join(mkdtempSync(join(tmpdir(), "graview-site-factory-")), "compiler.mjs");
await esbuild.build({
  stdin: {
    contents: [
      `export { compileDocument } from "@graview/core/check";`,
      `export { serializeCompiled, COMPILED_FORMAT } from "@graview/core/compiled";`,
      `export { withDefaults } from ${JSON.stringify(resolve(repoRoot, "packages/core/src/document/graview-template.ts"))};`,
      // The app's look in its light scheme, as a project made from the starter draws it: the tokens the view's CSS reads.
      `export { themeCss } from "@graview/primitives/scene-css";`,
    ].join("\n"),
    resolveDir: resolve(repoRoot, "packages/core"),
    loader: "js",
  },
  bundle: true,
  format: "esm",
  platform: "node",
  outfile: compilerAt,
  plugins: [graviewSources(repoRoot)],
  // Core's own `import "./index.js"` door is a page's concern; the compiler here needs none of it.
  logLevel: "error",
});
const { compileDocument, serializeCompiled, COMPILED_FORMAT, withDefaults, themeCss } = await import(pathToFileURL(compilerAt).href);

const text = readFileSync(resolve(repoRoot, TEMPLATE), "utf8");
const template = JSON.parse(text);
const compiled = compileDocument(template.document);
if (!compiled.ok) {
  process.stderr.write(`The Software Factory starter does not compile:\n${compiled.findings.map((f) => `  ${f.message}`).join("\n")}\n`);
  process.exit(1);
}
/* The starter's home view: its script beside the template, as `graview create` finds it, and its manifest from the template. */
const manifest = (template.views ?? []).find((view) => view.attach === "home");
if (!manifest) {
  process.stderr.write("The Software Factory starter names no home view.\n");
  process.exit(1);
}
const viewAt = `packages/core/starters/software-factory/views/${template.id}/${manifest.name}.js`;
const view = readFileSync(resolve(repoRoot, viewAt), "utf8");
/* The tokens the view reads (`--graview-*`), from the light sheet a project made from the starter draws with; its faces are the page's own. */
const sheet = themeCss("light", compiled.app.brand);
const tokens = new Map();
for (const [, name, value] of sheet.matchAll(/(--graview-[a-z0-9-]+)\s*:\s*([^;}]+)[;}]/g)) if (!tokens.has(name)) tokens.set(name, value.trim());
tokens.set("--graview-font-body", 'var(--sans, "Montserrat", system-ui, sans-serif)');
tokens.set("--graview-font-display", 'var(--sans, "Montserrat", system-ui, sans-serif)');
const stamp = { template: createHash("sha256").update(text).update("\0").update(view).digest("hex").slice(0, 16), format: COMPILED_FORMAT };
/*
 * The examples as `graview create` hands them over: each field's default
 * filled in, and the anchor kept, so the page moves every date by the days
 * since it (apps/site/factory.js) and the examples read as recent on any day.
 */
const seed = { anchor: template.seed.anchor, nodes: template.seed.nodes.map((node) => withDefaults(node, template.document)), edges: template.seed.edges };
const starter = { compiled: serializeCompiled(compiled), seed, view, manifest, tokens: [...tokens].map(([name, value]) => `${name}:${value}`).join(";"), stamp };

const result = await esbuild.build({
  entryPoints: [resolve(repoRoot, "apps/site/factory.js")],
  // What the framework's sources import resolves from the embed's dependencies, as a product's bundler would find it.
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
/* What the offline embed leaves out stays out of the page's copy too: no compiler, no studio, no AI; and no React, which drawing one view needs none of. */
const inOutput = Object.values(result.metafile.outputs).flatMap((output) => Object.entries(output.inputs).filter(([, { bytesInOutput }]) => bytesInOutput > 0).map(([input]) => input));
const carried = inOutput.filter((input) => input.includes("packages/studio/") || /node_modules\/(\.pnpm\/)?react(-dom)?[@/]/.test(input) || OFFLINE_LEAVES_OUT.some((module) => input.endsWith(module)));
if (carried.length > 0) {
  process.stderr.write(`docs/site/factory.js would carry what the offline embed leaves out:\n${carried.map((input) => `  ${input}`).join("\n")}\n`);
  process.exit(1);
}
const banner = `/* graview-site:factory template=${stamp.template} format=${stamp.format} — built by scripts/site-factory.mjs from ${TEMPLATE} and ${viewAt}; do not edit. */\n`;
const out = resolve(repoRoot, "docs/site/factory.js");
writeFileSync(out, banner + result.outputFiles[0].text);
process.stdout.write(`wrote docs/site/factory.js (${(Buffer.byteLength(banner + result.outputFiles[0].text) / 1024).toFixed(0)} KB)\n`);
