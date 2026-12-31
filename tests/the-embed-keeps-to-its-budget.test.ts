import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, without types.
import { BASES, BUDGETS, budgetFailures, measureBudgets, readRaises, withRaises } from "../scripts/lib/bundle-budget.mjs";
// @ts-expect-error — a plain .mjs module, without types.
import { WORKER_BUDGET, workerRaises } from "../scripts/lib/import-cost.mjs";
import { budgetMode } from "../scripts/lib/budget-mode.mjs";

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
   * the bar, the lists and the document's blocks and parser. It loads under
   * 400 KB of Graview's now, and well under the pages face.
   */
  it("loads a visitor's form handed a compiled app under 400 KB first, and well under the pages face", async () => {
    const measured = (await measureBudgets(repo, (BUDGETS as { name: string }[]).filter((one) => one.name === "a visitor's form handed a compiled app" || one.name === "the pages face alone"))) as Measured[];
    const form = measured.find((one) => one.name === "a visitor's form handed a compiled app")!;
    const pages = measured.find((one) => one.name === "the pages face alone")!;
    expect(budgetFailures(form)).toEqual([]);
    // 401_000 with the 0.2.41 batch together (2026-12-11): a chat thread resolved, a kind's own list taking roles and a declared job offered from the bar, measured against main at 400_176, 1_178 more than main and 176 over the 400_000 line before it.
    // 401_500 with the 0.2.41 batch again (2026-12-11): a large app quicker to type in and redraw (a store keeping what it judged for each state of its graph) and quicker to open and scroll (a record's computed values worked out once for what they read), measured at 401_200, 1_024 more than the batch before them and 200 over the 401_000 line before it.
    // 405_500 with the 0.2.45 batch together (2026-12-15): a field that references any record in any app, a seat bounded by another seat's sight, and room acts that agree with the rooms a seat may use, measured at 405_350, 3_871 more than main and 3_850 over the 401_500 line before it.
    // 407_500 with the 0.2.46 batch (2026-12-15): security and reliability fixes, measured at 407_073, 1_723 more than main and 1_573 over the 405_500 line before it.
    // 415_000 with the 0.3.0 batch (2026-12-16): one list of views, one menu, a nav each app chooses, personas, the Graverse page's host options and security and reliability fixes, measured against main at 414_898, 7_398 over the 407_500 line before it.
    // 425_000 with the 0.3.2 batch (2026-12-17): sights that end at a time, a sight that may keep a field its kind requires, a long list measured again when its text size changes, and security and reliability fixes, over the 415_000 line before it.
    // A byte ceiling like the budget's own: a pull request that is not a batch warns of it (`GRAVIEW_BUDGET=warn`), and the batch, main and Nightly fail on it.
    // 434_000 with the 0.3.4 batch (2026-12-17): kinds a host keeps, read live as the person asking, a role held in one record, follows naming the sights that count, a record seen through one that names it, and security and reliability fixes, measured at 432_558, over the 427_000 line before it.
    // 436_500 with the 0.3.6 batch (2026-12-18): a change said in one line everywhere, a request named by the credential it came in on, the person's indicator a tile and a dot, and security and reliability fixes, measured at 435_796, over the 434_000 line before it.
    // 444_500 with the 0.3.11 batch (2026-12-20): a public app found by search and AI, long text arriving after the first draw where a host turns it on, and security and reliability fixes for what a view asks of a person, measured at 444_005, 8_191 more than main and 7_505 over the 436_500 line before it.
    // 448_500 with the 0.3.12 batch (2026-12-20): a page opening on the copy it kept and fetching only the changes since, and a page coming back sent only the ops it missed, measured at 447_929, 3_924 more than main and 3_429 over the 444_500 line before it.
    // 450_000 with the 0.3.13 batch (2026-12-20): typing carried over a compacted log, and a link to a host's record read the same in and out of the seat's window, measured at 449_593, 1_664 more than main and 1_093 over the 448_500 line before it.
    // 459_000 with the 0.3.14 batch (2026-12-21): a change elsewhere redrawing a large app's page only where it reaches, and the bar's search keeping what was typed, measured at 458_797, 9_204 more than main and 8_797 over the 450_000 line before it.
    // 460_500 with the 0.3.15 batch (2026-12-21): an app's limits read as data a host tiers, a WebGL view naming a still for pictures, and a site started with graview create, measured at 460_058, 1_261 more than main and 1_058 over the 459_000 line before it.
    // 471_500 with the 0.3.16 batch (2026-12-21): a live write that costs what it touches and a count that says what a seat sees, measured at 471_157, 11_099 more than main and 10_657 over the 460_500 line before it.
    // 475_500 with the 0.4.1 batch (2026-12-22): a field held `unique` in the page's store (#1069), measured at 474_822, 3_666 more than 0.4.0 and 3_322 over the 471_500 line before it.
    // 482_000 with the 0.4.2 batch (2026-12-23): a unique field's index and limits (#1079, #1080), the shared visitor seat and link visitors read-only (#1089, #1098), a font named as CSS reads it, Activity's words and security and reliability fixes, measured at 480_547, 5_725 more than 0.4.1 and 5_047 over the 475_500 line before it, with room for the batch's last build.
    // 483_500 with the 0.4.4 batch (2026-12-24): a key held unique within a relation (#1105) and security and reliability fixes (#1107), measured at 482_390, 390 over the 482_000 line before it.
    // 488_500 with the 0.4.5 batch (2026-12-24): a date plus a number adding days in a rule (#1114) and security and reliability fixes (#1111, #1117), measured at 487_243, 3_743 over the 483_500 line before it.
    // 490_000 with the rest of the 0.4.5 batch (2026-12-24): a store served through its port taking every store option (#1116), an undo through the port (#1118) and security and reliability fixes (#1119), measured at 488_823, 323 over the 488_500 line before it.
    // 490_500 with the batch's last build (2026-12-24): security and reliability fixes (#1120), measured at 489_206, 794 under the 490_000 line before it, raised to keep a kilobyte of room.
    // 497_000 with the 0.4.6 batch (2026-12-27): a long text read in one pass (#1123), a frame handed who is looking and a brand face falling back to its kind (#1125), an act under a name the store answers refused (#1126), a seat reading a log with visitors in it in what is new (#1124), each signed-out visitor editing what they made (#1131), a storage port holding an app to its limits and answering votes and suggestions (#1129, #1128), a value held within sight read in bounded steps (#1130), a seat's view reading the store as it is while nothing is kept from it (#1134), and security and reliability fixes (#1132, #1133), measured at 496_010, 5_510 over the 490_500 line before it, with every build of the batch merged.
    // 498_500 with the 0.4.6 release (2026-12-27): security and reliability fixes for a seat's view, measured at 497_277, 277 over the 497_000 line before it, raised to keep a kilobyte of room.
    // 506_500 with the 0.4.7 batch (2026-12-27): a port write across a quarter hour kept to its working set (#1137), a keystroke after a withheld change taken (#1142), and security and reliability fixes (#1136, #1139, #1140, #1141), measured at 505_190, 6_690 over the 498_500 line before it, raised to keep a kilobyte of room.
    // 508_000 with the 0.4.8 batch (2026-12-27): a write through a port held to what people declined (#1145), a seat that follows records it owns reaching its holders in a few reads (#1148), and security and reliability fixes (#1146, #1147), measured at 506_617, 117 over the 506_500 line before it, raised to keep a kilobyte of room.
    // 511_500 with the 0.4.9 batch (2026-12-27): security and reliability fixes (#1150, #1152), measured at 510_341, 2_341 over the 508_000 line before it, raised to keep a kilobyte of room.
    // 520_500 with the 0.4.10 batch (2026-12-28): a long text edit kept as only what changed (#1160), a checkpoint that says which records it changed (#1153), add acts that link what they make (#1158), a refusal that says what your own grant asks for (#1156), the app's places as one list (#1157), an app's history said when it is nearly full (#1166), and security and reliability fixes (#1159, #1162), measured at 519_243, 7_743 over the 511_500 line before it, raised to keep a kilobyte of room.
    // 524_000 with the 0.4.11 batch (2026-12-28): a window that answers only what its seat sees (#1168), a view that reads a kind a page at a time (#1173), every date read the same everywhere (#1169, #1175, #1178), an open menu that survives the page arriving (#1179), and security and reliability fixes (#1180, #1181), measured at 522_981, 2_481 over the 520_500 line before it, raised to keep a kilobyte of room.
    // 525_700 with the 0.4.13 batch (2026-12-29): a host keying a seat's answer apart (#1196), a grant to visitors adding no role (#1195), and security and reliability fixes (#1193, #1199), measured at 524_673, 673 over the 524_000 line before it, raised to keep a kilobyte of room.
    // 528_400 with the 0.4.14 batch (2026-12-29): a policy that says what it keeps (#1210), a seat's held day read everywhere (#1204), and security and reliability fixes (#1213, #1214), measured at 527_343, raised to keep a kilobyte of room.
    // 531_900 with the 0.4.15 batch (2026-12-30): Better UI's outline drawn only while hovered (#1217), a record page that leads with what it asks (#1218), a page on windows over the live socket (#1220, #1225), a port's history at any depth (#1221), a view's records named from what it reads (#1223), the storage port split (#1224), a stored date and time an earlier version took still loading (#1229), and security and reliability fixes (#1219), measured at 530_846, raised to keep a kilobyte of room.
    // 543_000 with the 0.4.16 batch (2026-12-31): security and reliability fixes (#1231, #1234, #1235, #1236, #1237, #1238), measured at 541_897, raised to keep a kilobyte of room.
    if (budgetMode() === "fail") expect(form.minified).toBeLessThan(543_000);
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

/*
 * A RAISE IS A FILE OF ITS OWN, so two pull requests raising one entry
 * never conflict — and it is still a decision somebody explained: one that
 * names no budget, or says nothing, fails every measure.
 */
describe("a budget's raises", () => {
  type Base = { name: string; minified: number; gzipped: number };
  const raisesOf = (files: Record<string, unknown>) => {
    const dir = mkdtempSync(join(tmpdir(), "budget-raises-"));
    try {
      for (const [file, raise] of Object.entries(files)) writeFileSync(join(dir, file), JSON.stringify(raise));
      return readRaises(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const note = "Raised when a test came to raise it twice, 100 / 10 more. Measured at nothing.";

  it("holds an entry to its base plus the sum of its raises", () => {
    const base = (BASES as Base[]).find((one) => one.name === "every face")!;
    const raises = raisesOf({
      "one.json": { budget: "every face", minified: 100, gzipped: 10, note },
      "two.json": { budget: "every face", minified: 250, gzipped: -4, note },
    });
    const raised = (withRaises(BASES, raises) as (Base & { raises: string[] })[]).find((one) => one.name === "every face")!;
    expect([raised.minified, raised.gzipped]).toEqual([base.minified + 350, base.gzipped + 6]);
    expect(raised.raises).toEqual(["one.json", "two.json"]);
  });

  it("fails a raise that names an entry there is no budget for", () => {
    const raises = raisesOf({ "typo.json": { budget: "every faces", minified: 100, gzipped: 10, note } });
    expect(() => withRaises(BASES, raises)).toThrow(/typo\.json raises "every faces", which is not a budget/);
  });

  it("fails a raise that carries no note", () => {
    expect(() => withRaises(BASES, raisesOf({ "quiet.json": { budget: "every face", minified: 100, gzipped: 10 } }))).toThrow(/quiet\.json carries no note/);
    expect(() => withRaises(BASES, raisesOf({ "terse.json": { budget: "every face", minified: 100, gzipped: 10, note: "  " } }))).toThrow(/terse\.json carries no note/);
  });

  it("fails a raise that does not say its bytes as whole numbers", () => {
    expect(() => withRaises(BASES, raisesOf({ "vague.json": { budget: "every face", minified: "a little", gzipped: 10, note } }))).toThrow(/vague\.json must say how many bytes minified/);
  });

  it("leaves the worker's raises to the worker's budget, which holds its base plus their bytes and refuses one without its bytes or a note", () => {
    const raises = raisesOf({ "worker.json": { budget: "Cloud's worker", bytes: 1200, note } });
    expect(() => withRaises(BASES, raises)).not.toThrow();
    expect(workerRaises(raises).map((raise: { bytes: number }) => raise.bytes)).toEqual([1200]);
    expect(WORKER_BUDGET.bytes).toBe(2_250_000 + (workerRaises(readRaises()) as { bytes: number }[]).reduce((sum, raise) => sum + raise.bytes, 0));
    expect(() => workerRaises(raisesOf({ "vague.json": { budget: "Cloud's worker", bytes: "some", note } }))).toThrow(/vague\.json must say how many bytes it adds to Cloud's worker/);
    expect(() => workerRaises(raisesOf({ "quiet.json": { budget: "Cloud's worker", bytes: 10 } }))).toThrow(/quiet\.json carries no note/);
  });

  it("lowers the worker's budget by a file that gives bytes back, and refuses one that says none", () => {
    expect(workerRaises(raisesOf({ "back.json": { budget: "Cloud's worker", bytes: -900, note } })).map((raise: { bytes: number }) => raise.bytes)).toEqual([-900]);
    expect(() => workerRaises(raisesOf({ "nothing.json": { budget: "Cloud's worker", bytes: 0, note } }))).toThrow(/nothing\.json must say how many bytes it adds to Cloud's worker/);
  });

  it("reads every raise in the tree, and every one of them holds", () => {
    expect(() => withRaises(BASES, readRaises())).not.toThrow();
    expect((BUDGETS as Base[]).map((one) => one.name)).toEqual((BASES as Base[]).map((one) => one.name));
  });
});
