import { describe, expect, it } from "vitest";
import { Graph, inverted } from "../../src/index.js";
import { diffTouched } from "../../src/graph/diff.js";
import { random, randomList, schema, seeded } from "../support/random-primitives.js";

/**
 * APPLYING PRIMITIVES SAYS THE SAME DIFF it said when it compared a
 * snapshot of the whole graph before and after (`diffTouched`): the same
 * records and links added, removed and changed, in the same order, and the
 * same ids touched. It is now worked out from what the list wrote; the
 * snapshots are kept here as the oracle, on random lists, written fresh and
 * put back in place.
 */
describe("applyPrimitives says the same diff", () => {
  it("but says a link taken out by its own id with the ends it has, where the list named others", () => {
    const graph = new Graph(schema);
    graph.applyPrimitives(["r0", "r1", "r2", "r3"].map((id) => ({ op: "add-node", node: { id, kind: "item", name: id } as never })));
    graph.applyPrimitives([{ op: "add-edge", edge: { kind: "tags", from: "r0", to: "r1", id: "L1" } }]);
    const diff = graph.applyPrimitives([{ op: "remove-edge", edge: { kind: "tags", from: "r2", to: "r3", id: "L1" } }]);
    expect(diff.removedEdges).toEqual([{ kind: "tags", from: "r0", to: "r1", id: "L1" }]);
    expect(diff.touched).toEqual(["r0", "r1"]);
  });

  it("as comparing the whole graph before and after did", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rnd = random(1000 + seed);
      const graph = seeded(rnd, 30);
      for (let step = 0; step < 40; step++) {
        const list = randomList(rnd, graph, { fail: false });
        const before = graph.snapshot();
        const diff = graph.applyPrimitives(list);
        expect(diff, `seed ${seed}, step ${step}`).toEqual(diffTouched(before, graph.snapshot(), list));
        if (list.length > 0 && rnd() < 0.4) {
          const back = inverted(list);
          const was = graph.snapshot();
          let undone;
          try {
            undone = graph.applyPrimitives(back, { restoring: true, inPlace: true });
          } catch {
            // An inverse made without the links a removal took with it may not apply: nothing to compare.
            continue;
          }
          expect(undone, `seed ${seed}, step ${step}, put back`).toEqual(diffTouched(was, graph.snapshot(), back));
        }
      }
    }
  });
});
