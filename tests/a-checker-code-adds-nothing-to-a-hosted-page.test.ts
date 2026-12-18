import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  CHECKER_WORDS,
  HOSTED_PAGE_COMPILED_ENTRY,
  HOSTED_PAGE_ENTRY,
  measureHostedPage,
  withWordsAdded,
  // @ts-expect-error — a plain .mjs module, without types.
} from "../scripts/lib/hosted-page.mjs";

/**
 * A CHECKER CODE ADDS NOTHING TO A HOSTED PAGE (Graview HQ
 * feature:f-hosted-page-leaves-the-checker-out). 0.3.4's sights put 17.8 KB
 * on every hosted page up front, most of it the document compile's new
 * checks and their words: a page compiled them to draw an app its host had
 * already judged. A page compiles a document with what the app it draws
 * relies on; what tells an author what to fix is the checked compile's and
 * the composer's, fetched only where findings are shown. Here each module
 * those checks are written in is given a kilobyte of words more, and the
 * page is built again as Cloud builds it: up front, it weighs the same.
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
type Measured = { upFront: { minified: number; modules: Record<string, number> }; whenAsked: { doors: { module: string; minified: number }[] } };

let compiles: Measured;
let compilesWithMore: Measured;
let handed: Measured;
let handedWithMore: Measured;
beforeAll(async () => {
  [compiles, compilesWithMore, handed, handedWithMore] = (await Promise.all([
    measureHostedPage(repo, HOSTED_PAGE_ENTRY),
    measureHostedPage(repo, HOSTED_PAGE_ENTRY, { plugins: [withWordsAdded(repo)] }),
    measureHostedPage(repo, HOSTED_PAGE_COMPILED_ENTRY),
    measureHostedPage(repo, HOSTED_PAGE_COMPILED_ENTRY, { plugins: [withWordsAdded(repo)] }),
  ])) as Measured[] as [Measured, Measured, Measured, Measured];
}, 240_000);

describe("a checker code added to compileDocument, with its words", () => {
  it("adds nothing to what a hosted page that compiles its document loads up front", () => {
    expect(compilesWithMore.upFront.minified - compiles.upFront.minified).toBe(0);
  });

  it("adds nothing to what a hosted page handed a compiled app loads up front, nor to the compiler it fetches when it must compile after all", () => {
    expect(handedWithMore.upFront.minified - handed.upFront.minified).toBe(0);
    const compiler = (measured: Measured) => measured.whenAsked.doors.find((door) => door.module === "core/src/document/compile.ts")?.minified;
    expect(compiler(handed)).toBeGreaterThan(0);
    expect(compiler(handedWithMore)).toBe(compiler(handed));
  });

  it("is written where a page does not reach: none of the checks' modules is in what a hosted page loads up front", () => {
    for (const measured of [compiles, handed]) expect(CHECKER_WORDS.filter((module: string) => module in measured.upFront.modules)).toEqual([]);
  });

  it("would show if it were reached: the words added are bytes a bundle that reaches the module keeps", async () => {
    // The probe itself, proved on a module the page does carry: the document compile.
    const reached = (await measureHostedPage(repo, HOSTED_PAGE_ENTRY, { plugins: [withWordsAdded(repo, ["core/src/document/compile.ts"])] })) as Measured;
    expect(reached.upFront.minified - compiles.upFront.minified).toBeGreaterThan(1000);
  }, 120_000);
});
