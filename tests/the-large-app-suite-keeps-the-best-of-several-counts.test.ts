import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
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

  it("budgets each count at both sizes from what runners took, with room for their measured spread and no more", () => {
    const table = suite.slice(suite.indexOf("const RUNNER_COUNTS = {"), suite.indexOf("const COUNT_ROOM"));
    for (const size of ['"100k"', '"1m"']) expect(table).toMatch(new RegExp(`${size}: \\{ countFirst: [\\d_]+, countAgain: [\\d_]+, countAfterAct: [\\d_]+ \\}`));
    const room = Number(/const COUNT_ROOM = ([\d.]+);/.exec(suite)?.[1]);
    expect(room).toBeGreaterThan(1);
    expect(room).toBeLessThan(1.2);
    expect(suite).toContain("onARunner !== undefined ? onARunner * COUNT_ROOM * factor : measured[step] * MARGIN * factor");
  });
});
