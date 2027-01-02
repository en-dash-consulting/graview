#!/usr/bin/env node
/**
 * THE RELEASE WRITES WHAT IT MEASURED (`scripts/sizes.json`, `lib/sizes.mjs`).
 *
 * Measures every byte budget from this checkout (`measureEveryBudget`, the
 * functions each budget's test measures it with; the worker from `dist/`,
 * so after `pnpm build`), and writes each entry's `measured`, moving the
 * last release's to `previous`, so the release record can say each size
 * beside the last release's. No limit moves. `pnpm release:prepare` runs
 * it after `changeset version`, with the version it took.
 *
 *   node scripts/write-sizes.mjs [--version <version>]   a release's measures
 *   node scripts/write-sizes.mjs --add                    only an entry for each budget that has none, counted from its size now
 *
 * It prints each size beside the last release's and its limit, as a table.
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { measureEveryBudget } from "./lib/budget-delta.mjs";
import { readSizes, sizesTable, withAdded, withMeasured, writeSizes } from "./lib/sizes.mjs";

const root = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const at = args.indexOf("--version");
const version = at >= 0 ? args[at + 1] : JSON.parse(readFileSync(join(root, "packages/graview/package.json"), "utf8")).version;

const rows = await measureEveryBudget(root, { log: (name) => process.stderr.write(`measuring ${name}\n`) });
const measures = Object.fromEntries(rows.map((one) => [one.name, { minified: one.minified, ...(one.gzipped === null ? {} : { gzipped: one.gzipped }) }]));
const sizes = readSizes();
const next = args.includes("--add") ? withAdded(sizes, measures, version) : withMeasured(sizes, measures, version);
writeSizes(next);
process.stdout.write(sizesTable(next));
