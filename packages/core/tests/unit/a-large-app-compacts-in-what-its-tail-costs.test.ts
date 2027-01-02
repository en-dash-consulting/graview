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

  it("folds to the head again once anything is written since, and still refuses a store whose graph drifted from its log", () => {
    const store = opened(200, 300);
    store.compact(store.checkpoint({ seq: store.log.length - 200 })!);
    store.applyPrimitives([{ op: "patch-node", id: "i1", before: {}, after: { note: "Written since" } }]);
    const apply = vi.spyOn(Graph.prototype, "applyPrimitives");
    try {
      store.compact(store.checkpoint({ seq: store.log.horizon + 50 })!);
      // From the horizon to the head: the write since means the store is verified again.
      expect(apply.mock.calls.length).toBe(201);
    } finally {
      apply.mockRestore();
    }
    // Changed behind the log's back, right after a compaction that verified it: refused, in verify()'s words.
    store.graph.applyPrimitives([{ op: "patch-node", id: "i2", before: {}, after: { note: "Drifted" } }]);
    expect(() => store.checkpoint({ seq: store.log.horizon + 50 })).toThrow(/does not verify/);
  });

  it("makes a checkpoint of 11,000 ops over 20,000 records inside a second on the reference machine", () => {
    const store = opened(20_000, 11_000);
    const seq = store.log.length - 1000;
    const best = bestOf(1, () => void store.checkpoint({ seq }));
    expect(best.ms, `${best.ms.toFixed(0)} ms on a machine ${best.factor.toFixed(2)}x the reference (${best.said})`).toBeLessThan(1000 * best.factor);
  }, 300_000);

  /*
   * The folds are counted, exactly: each op behind the horizon once. The time is the backstop — a
   * step that paid the whole fold again took seconds each (a checkpoint alone took 10.6 s on 0.3.7).
   * Twenty steps take about 0.37 s on a laptop that is the reference's pace, but the reference does
   * not keep pace with this work on a runner: at a factor of 1.13 they took 1,177 ms (CI 53323068449),
   * about three times the laptop's, and three CI runs in a week went over a second that way. So they
   * are held to two seconds at the reference's pace, five times what a laptop takes and a fifth of
   * what the old fold cost.
   */
  it("compacts in twenty steps folding each op once, inside two seconds over 20,000 records at the reference's pace", () => {
    const first = (store: Store<typeof largeSchema>) => store.compact(store.checkpoint({ seq: store.log.length - 2000 })!);
    const once = opened(20_000, 3000);
    const stepped = opened(20_000, 3000);
    first(once);
    first(stepped);
    const horizon = once.log.horizon;
    const apply = vi.spyOn(Graph.prototype, "applyPrimitives");
    let whole: number;
    let folded: { once: number; stepped: number };
    const steps: number[] = [];
    let factor = 1;
    try {
      const began = performance.now();
      once.compact(once.checkpoint({ seq: horizon + 1000 })!);
      whole = performance.now() - began;
      const onceFolded = apply.mock.calls.length;
      factor = bestOf(1, () => undefined).factor;
      for (let step = 0; step < 20; step++) {
        const at = performance.now();
        stepped.compact(stepped.checkpoint({ seq: stepped.log.horizon + 50 })!);
        steps.push(performance.now() - at);
      }
      folded = { once: onceFolded, stepped: apply.mock.calls.length - onceFolded };
    } finally {
      apply.mockRestore();
    }
    const total = steps.reduce((sum, ms) => sum + ms, 0);
    expect(stepped.log.horizon).toBe(horizon + 1000);
    expect(stepped.log.horizonEpoch()!.base).toEqual(once.log.horizonEpoch()!.base);
    // Nothing was written since each store last verified, so neither folds past its checkpoint: each op behind it once.
    expect(folded).toEqual({ once: 1000, stepped: 1000 });
    // What is left of a step is reading the records behind the horizon once (who made, wrote and removed what): a few milliseconds over 20,000.
    expect(total, `twenty steps took ${total.toFixed(0)} ms (${steps.map((ms) => ms.toFixed(0)).join(", ")}) on a machine ${factor.toFixed(2)}x the reference; one compaction of the same ops ${whole.toFixed(0)} ms`).toBeLessThan(2000 * factor);
  }, 300_000);
});
