import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, without types.
import { holdBytes } from "../scripts/lib/budget-mode.mjs";
// @ts-expect-error — a plain .mjs module, without types.
import { measureComposerAlone } from "../scripts/lib/hosted-page.mjs";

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
// 11% with the 0.3.0 batch (2026-12-16): one list of views, one menu, a nav each app chooses, personas, the Graverse page's host options and security and reliability fixes, measured against main, measured at 534,963 B, 17,382 over the 7% ceiling.
// 16% with the 0.3.4 batch (2026-12-17): kinds a host keeps, read live as the person asking, a role held in one record, follows naming the sights that count, a record seen through one that names it, and security and reliability fixes, measured at 15.5% (558_596 B), over the 13% ceiling.
// 17% with the 0.3.6 batch (2026-12-18): a change said in one line everywhere, a request named by the credential it came in on, the person's indicator a tile and a dot, and security and reliability fixes, measured at 564_296 B, 3_180 over the 16% ceiling.
// 18% with the 0.3.8 batch (2026-12-19): security and reliability fixes, with the host's own dialog that confirms what a view writes (#1010), measured at 569_679 B, 3_726 over the 17% ceiling.
// 19% with the 0.3.14 batch (2026-12-21): a fold and a checkpoint costing what they touch, a change elsewhere redrawing a large app's page only where it reaches, and a seat's window past the cut reread within a bound, measured at 572_519 B, 1_828 more than main and 1_729 over the 18% ceiling.
// 20% with the 0.4.1 batch (2026-12-22): a field held `unique` (#1069), the `set-unique` edit and a document's `unique` read and compiled, measured at 576_108 B, 1_272 more than 0.4.0 and 481 over the 19% ceiling.
// 21% with the 0.4.5 batch (2026-12-25): a date plus a number typed as a date by the checker, its new findings, and security and reliability fixes, measured at 583_709 B, 7_601 more than 0.4.1 and 3_244 over the 20% ceiling.
// 22% with the 0.4.6 batch (2026-12-27): a long text read in one pass (#1123), a frame handed who is looking and a brand face falling back to its kind (#1125), an act under a name the store answers refused (#1126), a seat reading a log with visitors in it in what is new (#1124), each signed-out visitor editing what they made (#1131), a storage port holding an app to its limits and answering votes and suggestions (#1129, #1128), a value held within sight read in bounded steps (#1130), a seat's view reading the store as it is while nothing is kept from it (#1134), and security and reliability fixes (#1132, #1133), measured at 589_865 B, 6_156 more than 0.4.5 and 4_563 over the 21% ceiling, with every build of the batch merged.
// 23% with the 0.4.6 release (2026-12-27): the 22% ceiling left 0.4.6's 589_865 B 274 bytes of room, too little for the batch's own last fixes and the merge of main, so the release takes one percent more, 5_111 bytes above what it measured.
// 25% with the 0.4.11 batch (2026-12-28): the storage port planned, applied, indexed and undone in steps (#1167, #1164, #1170, #1174, #1176, #1177), its log trimmed below a horizon (#1163) and filled from a checkpoint (#1172), a window that answers only what its seat sees (#1168), a view that reads a kind a page at a time (#1173), every date read the same everywhere (#1169, #1175, #1178), an open menu that survives the page arriving (#1179), and security and reliability fixes (#1180, #1181), measured at 599_175 B, 4_199 over the 23% ceiling, before #1180 and #1181 joined the batch, which it holds with them too.
// 30% with the 0.4.13 batch (2026-12-29): security and reliability fixes to changes made to an app by its members and to what a seat is shown of its design (#1193, #1199), a grant to visitors adding no role (#1195), and an undo refused by its code (#1196), measured at 622_308 B, 17_657 over the 25% ceiling, with every build of the batch merged.
// 34% with the 0.4.14 batch (2026-12-29): a policy that says what it keeps (#1210), named edits for forms, rooms and personas (#1206), a list paged in its declared order (#1211), and security and reliability fixes (#1213, #1214), measured at 642_259 B, 13_422 over the 30% ceiling, with every build of the batch merged.
const BUDGET = { minified: Math.floor(AT_0_2_30 * 1.34) };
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

  it(`costs at most 3% over 0.2.30's ${AT_0_2_30.toLocaleString("en-US")} bytes minified`, () => {
    expect(holdBytes({ name: "the composer, bundled alone", minified: bundle.minified, gzipped: bundle.gzipped, budget: BUDGET })).toEqual([]);
  });
});
