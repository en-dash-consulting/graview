import { describe, expect, it, vi } from "vitest";
import { Graph, OperationLog } from "../../src/index.js";
import { foldOp } from "../../src/ops/log.js";
import { bestOf, largeLog, largeSchema } from "../support/large-log.js";

/**
 * A FOLD COSTS WHAT ITS OPS TOUCH, NOT THE GRAPH (Graview HQ
 * feature:f-large-apps-framework). Each primitive list took a snapshot of
 * the whole graph before and after it, for the way back and for the diff,
 * so folding an op over 20,000 records cost 438 µs where over 50 it cost
 * 9 µs — and a fold, a verify, a reader's past and every live act paid it.
 * Now the way back and the diff are what the list wrote.
 */
describe("a fold", () => {
  it("takes no snapshot of the graph for each op it folds", () => {
    const log = OperationLog.from(largeLog(1000, 500));
    const snapshot = vi.spyOn(Graph.prototype, "snapshot");
    try {
      log.fold(largeSchema);
      // Graph.from loads its base, which compares it with the empty graph it was; nothing more.
      expect(snapshot.mock.calls.length).toBeLessThanOrEqual(2);
    } finally {
      snapshot.mockRestore();
    }
  });

  it("costs per op over 20,000 records within three times what it costs over 200", () => {
    const perOp = (records: number) => {
      const ops = largeLog(records, 3000);
      const adds = ops.filter((op) => op.primitives[0]!.op === "add-node");
      const patches = ops.slice(adds.length);
      const base = OperationLog.from(adds).fold(largeSchema).snapshot();
      let graph!: Graph<typeof largeSchema>;
      const best = bestOf(5, () => {
        // Each run folds onto a fresh copy of the base, outside the timing but for the ops themselves.
        graph = Graph.from(largeSchema, base);
        const began = performance.now();
        for (const op of patches) foldOp(graph, op);
        return performance.now() - began;
      });
      return { usPerOp: (best.ms * 1000) / patches.length / best.factor, said: best.said };
    };
    const small = perOp(200);
    const large = perOp(20_000);
    expect(large.usPerOp, `${large.usPerOp.toFixed(1)} µs an op over 20,000 records, ${small.usPerOp.toFixed(1)} over 200 (${large.said} / ${small.said})`).toBeLessThan(3 * Math.max(small.usPerOp, 5));
  }, 120_000);
});
