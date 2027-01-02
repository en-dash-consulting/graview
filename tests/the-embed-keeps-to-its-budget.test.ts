import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, without types.
import { BUDGETS, budgetFailures, measureBudgets } from "../scripts/lib/bundle-budget.mjs";

/**
 * THE EMBED KEEPS TO ITS BUDGET (FR-19). A chat's widget that shows only
 * the pages bundled every face, the studio and the lenses: over a megabyte
 * minified. `@graview/embed/pages` is the routed face alone, and CI holds
 * each entry to a size (`node scripts/inspect-pack.mjs` fails over it).
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
type Measured = { name: string; minified: number; gzipped: number; budget: { minified: number; gzipped: number }; carries: string[]; over: boolean };
/*
 * Only the entries a claim reads. Each full measure bundles every entry
 * (every face twice over, at about 3 MB): three of them in one file ran the
 * claim past its minute beside a harness chain.
 */
const measuredOf = (...names: string[]) => measureBudgets(repo, (BUDGETS as { name: string }[]).filter((one) => names.includes(one.name)));

describe("the embed's bundle budget", () => {
  it("holds the pages face alone under its budget, and well under every face", async () => {
    const measured = (await measureBudgets(repo)) as Measured[];
    // What a bundle carries that it must not fails everywhere; its bytes over, on a pull request that is not a batch, warn (GRAVIEW_BUDGET=warn).
    expect(measured.flatMap((one) => budgetFailures(one))).toEqual([]);
    const pages = measured.find((one) => one.name === "the pages face alone")!;
    const every = measured.find((one) => one.name === "every face")!;
    // No scene, no studio, no lenses: a quarter of the whole, at least.
    expect(pages.minified).toBeLessThan(every.minified * 0.75);
  }, 60_000);

  /*
   * A PAGE THAT DOES NOT TURN THE STUDIO ON DOES NOT LOAD IT. The embed
   * imported the studio outright, so `studio: false` still carried about
   * 104 kB of it; it is now imported when the studio is turned on.
   */
  it("keeps the studio out of what a page first loads, and the studio is most of the difference", async () => {
    const measured = (await measuredOf("embed without the studio", "every face")) as Measured[];
    const without = measured.find((one) => one.name === "embed without the studio")!;
    const every = measured.find((one) => one.name === "every face")!;
    expect(without.carries).toEqual([]);
    expect(every.minified - without.minified).toBeGreaterThan(80_000);
  }, 60_000);

  /*
   * FR-63: A HOST WHOSE PAGE IS THE STUDIO HANDS IT IN, AND WAITS FOR NO
   * CHUNK. The embed's own studio is a lazy chunk, so Graview Cloud's
   * builder paid a round trip of about 109 kB before the studio drew.
   * `studio: { onApply, place: StudioPlace }` puts it in what the page
   * loads first, read off esbuild's metafile: no `@graview/studio` module
   * is in a chunk the entry does not import outright.
   */
  it("puts no @graview/studio module in a lazy chunk when the host hands the studio in", async () => {
    const measured = (await measuredOf("embed with the studio handed in", "every face")) as (Measured & { lazy: string[]; defers: string[]; packages?: string[] })[];
    const handed = measured.find((one) => one.name === "embed with the studio handed in")!;
    const every = measured.find((one) => one.name === "every face")!;
    expect(budgetFailures(handed)).toEqual([]);
    expect(handed.lazy).not.toContain("@graview/studio");
    // The measure can tell: the embed's own studio is a lazy chunk.
    expect(every.lazy).toContain("@graview/studio");
  }, 60_000);

  /*
   * FR-201: A VISITOR'S FORM LOADS LIGHT. Graview Cloud's form page — the
   * form, the compiled app read with `appFrom`, the store over the wire —
   * loaded 668 KB first with React, 468 KB of it Graview's: the derived
   * form imported its controls from the routed pages' barrel, which brought
   * the bar, the lists and the document's blocks and parser. It loaded
   * under 400 KB of Graview's then; its limit is its entry in
   * `scripts/sizes.json`, and it stays well under the pages face.
   */
  it("loads a visitor's form handed a compiled app within its limit, and well under the pages face", async () => {
    const measured = (await measureBudgets(repo, (BUDGETS as { name: string }[]).filter((one) => one.name === "a visitor's form handed a compiled app" || one.name === "the pages face alone"))) as Measured[];
    const form = measured.find((one) => one.name === "a visitor's form handed a compiled app")!;
    const pages = measured.find((one) => one.name === "the pages face alone")!;
    expect(budgetFailures(form)).toEqual([]);
    expect(form.minified).toBeLessThan(pages.minified * 0.6);
  }, 60_000);

  it("fails a bundle that leaves a package it must load at once in a lazy chunk", async () => {
    const waiting = (BUDGETS as { name: string; entry: string }[])
      .filter((budget) => budget.name === "every face")
      .map((budget) => ({ ...budget, minified: 10_000_000, gzipped: 10_000_000, lazyLacks: ["@graview/studio"] }));
    const measured = (await measureBudgets(repo, waiting)) as (Measured & { defers: string[] })[];
    expect(measured.map((one) => [one.over, one.defers])).toEqual([[true, ["@graview/studio"]]]);
  }, 60_000);

  it("fails a bundle that carries a package it must not", async () => {
    const carrying = (BUDGETS as { name: string; entry: string; lacks?: string[] }[]).filter((budget) => budget.entry.includes("@graview/embed")).map((budget) => ({ ...budget, minified: 10_000_000, gzipped: 10_000_000, lacks: ["@graview/core"] }));
    const measured = (await measureBudgets(repo, carrying)) as Measured[];
    expect(measured.every((one) => one.over && one.carries.includes("@graview/core"))).toBe(true);
  }, 60_000);

  it("fails a bundle that is over its budget", async () => {
    const tight = (BUDGETS as { name: string; entry: string }[]).map((budget) => ({ ...budget, minified: 1000, gzipped: 1000 }));
    const measured = (await measureBudgets(repo, tight)) as Measured[];
    expect(measured.every((one) => one.over)).toBe(true);
  }, 60_000);

  it("is checked where CI checks the tarballs", () => {
    const inspect = readFileSync(resolve(repo, "scripts/inspect-pack.mjs"), "utf8");
    expect(inspect).toContain("measureBudgets");
  });
});
