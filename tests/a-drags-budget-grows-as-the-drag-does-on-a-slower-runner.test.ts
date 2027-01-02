import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * scene-at-scale's drag grew faster than its reference on a slow runner
 * (Nightly 53311108659: 1,771 ms over a budget of 1,617 at a factor of
 * 2.31), so its budget grows as the factor to a measured power; and
 * frame-lines, which reads every frame, never runs beside another timed harness.
 */
const scene = readFileSync(resolve(__dirname, "../scripts/verify-scene-at-scale.mjs"), "utf8");
const chain = readFileSync(resolve(__dirname, "../scripts/verify-all.mjs"), "utf8");

const dragBase = Number(/"drag-moves": ([\d_]+),/.exec(scene)?.[1]?.replace(/_/g, ""));
const dragGrowth = Number(/const GROWTH = \{ "drag-moves": ([\d.]+) \};/.exec(scene)?.[1]);
const dragBudget = (factor: number) => Math.round(dragBase * factor ** dragGrowth);

describe("a drag's budget on a slower runner", () => {
  it("grows as the factor to the power the runners measured, the rest by the factor alone", () => {
    expect(scene).toContain("const budget = (name) => Math.round(BUDGET[name] * factor ** (GROWTH[name] ?? 1));");
    expect(dragGrowth).toBeGreaterThan(1);
    expect(dragGrowth).toBeLessThanOrEqual(1.5);
  });

  it("is what it was on the machine the budgets were set on", () => {
    expect(dragBudget(1)).toBe(700);
  });

  it("passes the drags of the two nights it failed on healthy runners", () => {
    expect(1_771).toBeLessThanOrEqual(dragBudget(2.31));
    expect(1_677).toBeLessThanOrEqual(dragBudget(2.03));
  });

  it("fails a drag 50 per cent slower than those nights took", () => {
    expect(1_771 * 1.5).toBeGreaterThan(dragBudget(2.31));
    expect(1_677 * 1.5).toBeGreaterThan(dragBudget(2.03));
  });
});

describe("the harnesses that time against a budget", () => {
  it("count frame-lines among them, so it never runs beside another", () => {
    const timing = /const TIMING = new Set\(\[([^\]]*)\]\);/.exec(chain)?.[1] ?? "";
    expect(timing).toContain('"frame-lines"');
    expect(timing).toContain('"scene-at-scale"');
  });
});
