import { describe, expect, it, vi } from "vitest";
import { Graph, Store } from "../../src/index.js";
import { bestOf, largeLog, largeSchema } from "../support/large-log.js";

/**
 * A LARGE APP COMPACTS IN WHAT ITS TAIL COSTS (Graview HQ
 * feature:f-large-apps-framework). Measured on 0.3.7 over 20,000 records
 * and 11,000 ops, a checkpoint took 10.6 s: it folded the tail to verify
 * the store, folded it again for the checkpoint, and once more for each
 * published seq behind it, each fold paying for the whole graph on every
 * op; a host compacting in steps paid all of it on every step. Now one fold
 * from the horizon stops at each seq it is asked for and runs on to the
 * head, where it is compared with the graph held — that compare is the
 * verify — and a store compacted again with nothing written since does not
 * fold past the seqs it is asked for a second time.
 */
const opened = (records: number, patches: number) => new Store({ schema: largeSchema, log: largeLog(records, patches) });

describe("a large app's compaction", () => {
  it("folds the tail once", () => {
    const store = opened(200, 300);
    const length = store.log.length;
    const apply = vi.spyOn(Graph.prototype, "applyPrimitives");
    try {
      const checkpoint = store.checkpoint({ seq: length - 100 })!;
      expect(checkpoint.seq).toBe(length - 100);
      // Each op from the horizon to the head, once: the checkpoint is a stop on the way.
      expect(apply.mock.calls.length).toBe(length);
    } finally {
      apply.mockRestore();
    }
  });

  it("makes a checkpoint of 11,000 ops over 20,000 records inside a second on the reference machine", () => {
    const store = opened(20_000, 11_000);
    const seq = store.log.length - 1000;
    const best = bestOf(1, () => void store.checkpoint({ seq }));
    expect(best.ms, `${best.ms.toFixed(0)} ms on a machine ${best.factor.toFixed(2)}x the reference (${best.said})`).toBeLessThan(1000 * best.factor);
  }, 300_000);

  it("compacts in twenty steps for about what one compaction costs", () => {
    const first = (store: Store<typeof largeSchema>) => store.compact(store.checkpoint({ seq: store.log.length - 2000 })!);
    const once = opened(20_000, 3000);
    const stepped = opened(20_000, 3000);
    first(once);
    first(stepped);
    const horizon = once.log.horizon;
    const began = performance.now();
    once.compact(once.checkpoint({ seq: horizon + 1000 })!);
    const whole = performance.now() - began;
    const steps: number[] = [];
    for (let step = 0; step < 20; step++) {
      const at = performance.now();
      stepped.compact(stepped.checkpoint({ seq: stepped.log.horizon + 50 })!);
      steps.push(performance.now() - at);
    }
    const total = steps.reduce((sum, ms) => sum + ms, 0);
    expect(stepped.log.horizon).toBe(horizon + 1000);
    expect(stepped.log.horizonEpoch()!.base).toEqual(once.log.horizonEpoch()!.base);
    expect(total, `twenty steps took ${total.toFixed(0)} ms (${steps.map((ms) => ms.toFixed(0)).join(", ")}); one compaction of the same ops ${whole.toFixed(0)} ms`).toBeLessThan(Math.max(3 * whole, 200));
  }, 300_000);
});
