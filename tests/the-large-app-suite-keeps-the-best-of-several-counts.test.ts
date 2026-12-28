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

  it("times the work as many times as asked, makes each sample after the first a fresh one, and keeps the least", () => {
    const ticks = [0, 50, 50, 70, 70, 75, 75, 140];
    let at = 0;
    const clock = () => ticks[at++]!;
    const done: number[] = [];
    const fresh: number[] = [];
    const timed = timedBestOf(4, (n: number) => done.push(n), { before: (n: number) => fresh.push(n), clock });
    expect(done).toEqual([0, 1, 2, 3]);
    expect(fresh).toEqual([1, 2, 3]);
    expect(timed).toEqual({ best: 5, samples: [50, 20, 5, 65], spread: 13 });
  });

  it("refuses to time the work no times at all", () => {
    expect(() => timedBestOf(0, () => {})).toThrow(/at least once/);
  });
});

describe("the large-app suite", () => {
  const suite = readFileSync(resolve(__dirname, "../scripts/large-apps.mjs"), "utf8");

  it("takes every count as the best of several, the first of a view made anew each time", () => {
    expect(suite).toMatch(/const COUNTS = [3-9];/);
    expect(suite).toMatch(/timedBestOf\(COUNTS, count, \{\s*before: \(\) => \{\s*forgetSeatView\(store, staff\);\s*globalThis\.gc\?\.\(\);/);
    expect(suite).toContain("timedBestOf(COUNTS, count)");
    expect(suite).toMatch(/timedBestOf\(COUNTS, count, \{ before: \(at\) => store\.apply\(/);
  });
});
