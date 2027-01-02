import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { claimsOf } from "../scripts/large-apps.mjs";
import { bestOf, timedBestOf } from "../scripts/lib/best-of.mjs";

/*
 * The large-app suite's counts sat inside a runner's noise: one slow sample
 * stood for the run. Each is now the best of several (scripts/lib/best-of.mjs).
 */
describe("the best of several timings", () => {
  it("is the least of them, with every sample and how far the slowest is from it", () => {
    expect(bestOf([657, 412, 466, 431, 645])).toEqual({ best: 412, samples: [657, 412, 466, 431, 645], spread: 1.59 });
  });

  it("is not moved by one slow sample", () => {
    expect(bestOf([408, 409, 410, 411, 9_000]).best).toBe(408);
  });

  it("refuses to be taken of nothing, and leaves out what is not a time", () => {
    expect(() => bestOf([])).toThrow(/No timing/);
    expect(bestOf([Number.NaN, 30, undefined as never]).samples).toEqual([30]);
  });

  it("times the work as many times as asked, makes each sample a fresh one untimed, and keeps the least", () => {
    const ticks = [0, 50, 50, 70, 70, 75, 75, 140];
    let at = 0;
    const clock = () => ticks[at++]!;
    const done: number[] = [];
    const fresh: number[] = [];
    const timed = timedBestOf(4, (n: number) => done.push(n), { before: (n: number) => fresh.push(n), clock });
    expect(done).toEqual([0, 1, 2, 3]);
    expect(fresh).toEqual([0, 1, 2, 3]);
    expect(timed).toEqual({ best: 5, samples: [50, 20, 5, 65], spread: 13 });
  });

  it("refuses to time the work no times at all", () => {
    expect(() => timedBestOf(0, () => {})).toThrow(/at least once/);
  });
});

describe("the large-app suite", () => {
  const suite = readFileSync(resolve(__dirname, "../scripts/large-apps.mjs"), "utf8");
  const reads = suite.slice(suite.indexOf("  // The reads, a live act among them."));

  it("takes every count as the best of several: the first of a view made anew each time, again, and after an act", () => {
    expect(suite).toMatch(/const COUNTS = [3-9];/);
    expect(reads).toMatch(/const fresh = timedBestOf\(COUNTS - 1, count, \{\s*before: \(\) => \{\s*forgetSeatView\(store, staff\);/);
    expect(reads).toContain("const cached = timedBestOf(COUNTS - 1, count);");
    expect(reads).toMatch(/const acted = timedBestOf\(COUNTS - 1, count, \{\s*before: \(at\) => \{\s*store\.apply\(/);
    expect(reads).toContain("say({ countFirst: first.best, countAgain: again.best, countAfterAct: after.best");
  });

  it("takes the samples past the first only once the most heap held is said, so the views they make do not move it", () => {
    expect(reads.indexOf("heapMost: Math.round(most / 1e6)")).toBeGreaterThan(0);
    expect(reads.indexOf("heapMost: Math.round(most / 1e6)")).toBeLessThan(reads.indexOf("const fresh = timedBestOf("));
    expect(reads.slice(reads.indexOf("const fresh = timedBestOf("))).not.toContain("sample()");
  });

  it("budgets each count and the find at both sizes from what runners took, with room for their measured spread and no more", () => {
    const table = suite.slice(suite.indexOf("const RUNNER_TIMES = {"), suite.indexOf("const RUNNER_ROOM"));
    for (const size of ['"100k"', '"1m"']) expect(table).toMatch(new RegExp(`${size}: \\{ find: [\\d_]+, countFirst: [\\d_]+, countAgain: [\\d_]+, countAfterAct: [\\d_]+ \\}`));
    const room = Number(/const RUNNER_ROOM = ([\d.]+);/.exec(suite)?.[1]);
    expect(room).toBeGreaterThan(1);
    expect(room).toBeLessThan(1.2);
    expect(suite).toContain("onARunner !== undefined ? onARunner * RUNNER_ROOM * factor : measured[step] * MARGIN * factor");
  });

  it("judges each count and the find by the runners' budget at both sizes and every other step by main's, stretched by the machine's pace", () => {
    const factor = 1.2;
    const checks = claimsOf({ "100k": { find: 700, countFirst: 400, countAgain: 9, countAfterAct: 430, open: 900, heap: 200 }, "1m": { find: 9_000, countFirst: 6_000, countAgain: 130, countAfterAct: 6_500 } }, factor);
    const budget = (size: string, step: string) => checks[`at${size}TheAppNoSlowerThanMainWas.${step}`]!.budget;
    expect(budget("100k", "find")).toBe(Math.round(630 * 1.1 * factor));
    expect(budget("100k", "countFirst")).toBe(Math.round(380 * 1.1 * factor));
    expect(budget("100k", "countAfterAct")).toBe(Math.round(363 * 1.1 * factor));
    expect(budget("100k", "countAgain")).toBe(50);
    expect(budget("1m", "find")).toBe(Math.round(8_791 * 1.1 * factor));
    expect(budget("1m", "countFirst")).toBe(Math.round(4_982 * 1.1 * factor));
    expect(budget("1m", "countAgain")).toBe(Math.round(100 * 1.1 * factor));
    expect(budget("1m", "countAfterAct")).toBe(Math.round(5_136 * 1.1 * factor));
    expect(budget("100k", "open")).toBe(Math.round(633 * 2 * factor));
    expect(budget("100k", "heap")).toBe(Math.round(205 * 1.3));
    expect(checks["at100kTheAppNoSlowerThanMainWas.find"]!.ok).toBe(true);
    expect(checks["at100kTheAppNoSlowerThanMainWas.countFirst"]!.ok).toBe(true);
    expect(checks["at1mTheAppNoSlowerThanMainWas.countAgain"]!.ok).toBe(true);
  });

  it("passes the find and the first count of the night they went over, 2 January 2027, and no run of the slowest runner's pace 20 per cent slower", () => {
    // Nightly 53311108659: the reference at 75.1 ms (factor 1), the find 630 over 594, the first count 380 over 379.
    const night = claimsOf({ "100k": { find: 630, countFirst: 380 } }, 1);
    expect(night["at100kTheAppNoSlowerThanMainWas.find"]!.ok).toBe(true);
    expect(night["at100kTheAppNoSlowerThanMainWas.countFirst"]!.ok).toBe(true);
    const factor = 1.2;
    const slower = claimsOf({ "100k": { find: Math.round(630 * factor * 1.2), countFirst: Math.round(380 * factor * 1.2) }, "1m": { find: Math.round(8_791 * factor * 1.2), countFirst: Math.round(4_982 * factor * 1.2), countAfterAct: { over: 600_000 } } }, factor);
    expect(slower["at100kTheAppNoSlowerThanMainWas.find"]!.ok).toBe(false);
    expect(slower["at100kTheAppNoSlowerThanMainWas.countFirst"]!.ok).toBe(false);
    expect(slower["at1mTheAppNoSlowerThanMainWas.find"]!.ok).toBe(false);
    expect(slower["at1mTheAppNoSlowerThanMainWas.countFirst"]!.ok).toBe(false);
    expect(slower["at1mTheAppNoSlowerThanMainWas.countAfterAct"]).toMatchObject({ ok: false, said: expect.stringContaining("not done in 600000 ms") });
  });

  it("says the counts only as the best of five, so a run stopped before then has them over its deadline, never one sample", () => {
    const says = reads.split("\n").filter((line) => line.includes("say({"));
    expect(says.filter((line) => /\bcount(First|Again|AfterAct)\b/.test(line))).toEqual([expect.stringContaining("say({ countFirst: first.best, countAgain: again.best, countAfterAct: after.best")]);
  });
});
