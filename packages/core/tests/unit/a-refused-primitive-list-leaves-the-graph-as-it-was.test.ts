import { describe, expect, it } from "vitest";
import { inverted } from "../../src/index.js";
import { random, randomList, reading, seeded } from "../support/random-primitives.js";

/**
 * A REFUSED PRIMITIVE LIST LEAVES THE GRAPH AS IT WAS (FR-26): its records
 * and links, the order they are listed in, each kind's count, the archived,
 * the seats, the links at each record and the links by their own id. The
 * way back used to be a snapshot of the whole graph taken before every
 * list; now it is what the list wrote, so this holds it on random lists with
 * one refused primitive in them, written fresh, put back in place, and
 * taken back after.
 */
describe("a refused primitive list", () => {
  it("leaves records, order, counts, archived, seats and links as they were", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rnd = random(seed);
      const graph = seeded(rnd, 30);
      for (let step = 0; step < 40; step++) {
        const list = randomList(rnd, graph, { fail: rnd() < 0.5 });
        const was = reading(graph);
        let refused = false;
        try {
          graph.applyPrimitives(list);
        } catch {
          refused = true;
        }
        if (refused) expect(reading(graph), `seed ${seed}, step ${step}`).toEqual(was);
        else if (list.length > 0 && rnd() < 0.5) {
          // Taken back in place, as a rebase takes a pending op back — and refused part way, sometimes.
          const back = inverted(list);
          const failing = rnd() < 0.5;
          if (failing) back.splice(Math.floor(rnd() * (back.length + 1)), 0, { op: "patch-node", id: "missing", before: {}, after: { name: "x" } });
          const before = reading(graph);
          try {
            graph.applyPrimitives(back, { restoring: true, inPlace: true });
          } catch {
            expect(reading(graph), `seed ${seed}, step ${step}, put back`).toEqual(before);
          }
        }
      }
    }
  });

  it("says nothing to a listener and counts as a write", () => {
    const rnd = random(7);
    const graph = seeded(rnd, 20);
    const heard: unknown[] = [];
    graph.subscribe((diff) => heard.push(diff));
    const revision = graph.revision;
    expect(() => graph.applyPrimitives([{ op: "patch-node", id: "r0", before: {}, after: { name: "Renamed" } }, { op: "patch-node", id: "missing", before: {}, after: {} }])).toThrow();
    expect(heard).toEqual([]);
    expect(graph.getNode("r0")!.name).toBe("R0");
    expect(graph.revision).toBeGreaterThan(revision);
  });
});
