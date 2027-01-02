import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, without types.
import { holdBytes } from "../scripts/lib/budget-mode.mjs";
// @ts-expect-error — a plain .mjs module, without types.
import { measureComposerAlone } from "../scripts/lib/hosted-page.mjs";
// @ts-expect-error — a plain .mjs module, without types.
import { limitOf } from "../scripts/lib/sizes.mjs";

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
// Its limit is its entry in scripts/sizes.json, 5% over its size at 0.4.18; it was held to a share over 0.2.30's, raised by each batch from 2% to 34%.
const BUDGET = limitOf("the composer, bundled alone");
const NO_STORE = ["packages/core/src/store.ts", "packages/core/src/seen.ts", "packages/core/src/ops/log.ts"];

let bundle: { readonly minified: number; readonly gzipped: number; readonly modules: readonly string[] };
beforeAll(async () => {
  bundle = (await measureComposerAlone(repo)) as typeof bundle;
}, 120_000);

describe("the composer, bundled alone", () => {
  it("carries no store, no seat's judging and no op log", () => {
    expect(bundle.modules).toContain("packages/core/src/revisions/policy-views.ts");
    expect(bundle.modules.filter((module) => NO_STORE.includes(module) || module.startsWith("packages/core/src/store/"))).toEqual([]);
  });

  it(`costs at most its limit: ${BUDGET.minified.toLocaleString("en-US")} bytes minified, against 0.2.30's ${AT_0_2_30.toLocaleString("en-US")}`, () => {
    expect(holdBytes({ name: "the composer, bundled alone", minified: bundle.minified, gzipped: bundle.gzipped, budget: BUDGET })).toEqual([]);
  });
});
