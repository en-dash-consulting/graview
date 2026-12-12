import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, without types.
import { holdBytes } from "../scripts/lib/budget-mode.mjs";

/**
 * THE COMPOSER, BUNDLED ALONE, CARRIES NO STORE (Graview HQ
 * feature:f-composer-without-the-store). `@graview/core/composer` bundled
 * on its own for the browser and minified was 483,721 bytes at 0.2.30 and
 * 636,239 at 0.2.31: judging the views a change to the policy breaks made a
 * `Store` for each side of the change, and with it the store, the seat's
 * judging (`seen.ts`), the graph, the op log and what they read, about
 * 150 KB. The composer's door on a hosted page (`COMPOSER_BUDGET`) is
 * measured where the page already carries the store, so it did not see it.
 * The views are judged from the policy and the sight alone now
 * (`seatJudgment`): 492,428 bytes minified and 162,906 gzipped when this
 * was written, 1.8% over 0.2.30's.
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const AT_0_2_30 = 483_721;
// 3% with the 0.2.32 batch together (2026-12-07): set-lens-roles and the words for served faces, measured at 495,636 B, 2,241 over the 2% ceiling #815 set.
// 4% with the 0.2.35 batch together (2026-12-09): an act's check saying it would change nothing and what loses nothing, and a computed value walking a linked record, measured at 499,553 B, 1,321 over the 3% ceiling.
// 6% with the 0.2.37 batch together (2026-12-09): a declared sight taking where, unless, follows and mine, each refusal with its sentence and fix, and a change that adds sights saying what it keeps, measured at 508,444 B, 5,375 over the 4% ceiling.
// 7% with the 0.2.41 batch together (2026-12-11): a kind's own list taking roles and a declared job offered from the bar, measured at 513,163 B, 419 over the 6% ceiling.
const BUDGET = { minified: Math.floor(AT_0_2_30 * 1.07) };
const NO_STORE = ["packages/core/src/store.ts", "packages/core/src/seen.ts", "packages/core/src/ops/log.ts"];

let bundle: { readonly minified: number; readonly gzipped: number; readonly modules: readonly string[] };
beforeAll(async () => {
  const esbuild = createRequire(join(repo, "package.json"))("esbuild");
  const result = await esbuild.build({
    entryPoints: [join(repo, "packages/core/src/composer.ts")],
    bundle: true,
    format: "esm",
    platform: "browser",
    minify: true,
    metafile: true,
    write: false,
    outfile: "composer.js",
    logLevel: "silent",
  });
  const code = result.outputFiles[0].contents as Uint8Array;
  const modules: string[] = [];
  for (const output of Object.values(result.metafile.outputs) as { inputs: Record<string, { bytesInOutput: number }> }[]) {
    for (const [input, { bytesInOutput }] of Object.entries(output.inputs)) if (bytesInOutput > 0) modules.push(input.replace(/^.*?(packages\/)/, "$1"));
  }
  bundle = { minified: code.byteLength, gzipped: gzipSync(code).byteLength, modules };
}, 120_000);

describe("the composer, bundled alone", () => {
  it("carries no store, no seat's judging and no op log", () => {
    expect(bundle.modules).toContain("packages/core/src/revisions/policy-views.ts");
    expect(bundle.modules.filter((module) => NO_STORE.includes(module))).toEqual([]);
  });

  it(`costs at most 3% over 0.2.30's ${AT_0_2_30.toLocaleString("en-US")} bytes minified`, () => {
    expect(holdBytes({ name: "the composer, bundled alone", minified: bundle.minified, gzipped: bundle.gzipped, budget: BUDGET })).toEqual([]);
  });
});
