import { createSchema, defineNode, Store, type AnySchema, type Policy, type Principal } from "@graview/core";
import { hostSeat } from "@graview/core/binding";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { liveProtocol } from "../../src/index.js";

/**
 * AN OPEN ON A COPY THAT DOES NOT HOLD COSTS NO MORE THAN A WHOLE OPEN
 * (Graview HQ feature:f-page-keeps-its-copy). Checking a copy is weighed
 * from what the seat is served now and the ops since, never by folding the
 * app's past, so a copy that does not hold — stale, or never kept at all —
 * costs the server about one more whole open, however long the app's log is
 * and however far back the copy says it ends.
 */
const task = defineNode("task", { fields: z.object({ title: z.string(), status: z.string() }) });
const schema = createSchema([task]) as unknown as AnySchema;
const policy: Policy = { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["reader"], kinds: ["task"], where: { field: "status", is: ["open"] } }] };
const host: Principal = hostSeat({ id: "host" });
const ada: Principal = { kind: "human", id: "ada", roles: ["reader"] };
const RECORDS = 5000;

function large(): Store<AnySchema> {
  const store = new Store<AnySchema>({ schema, policy, snapshot: { nodes: Array.from({ length: RECORDS }, (_, at) => ({ id: `task:${at}`, kind: "task", title: `Task ${at}`, status: "open" })) as never, edges: [] } });
  for (let at = 0; at < RECORDS; at++) store.applyPrimitives([{ op: "patch-node", id: `task:${at}`, before: { title: `Task ${at}` }, after: { title: `Task ${at}, renamed` } }] as never, { author: host });
  return store;
}
const timed = (run: () => unknown): number => {
  const start = performance.now();
  run();
  return performance.now() - start;
};
const median = (all: number[]) => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)]!;

describe("an open on a copy that does not hold", () => {
  it("costs about one more whole open, the first time and every time, near the head or far back", () => {
    // A whole open, the first time, on a store just like it.
    const other = large();
    const otherLive = liveProtocol({ store: other, version: 1 });
    const coldWhole = timed(() => JSON.stringify(otherLive.state({ seat: ada, via: "web", opFormat: 3 }).body));
    const store = large();
    const live = liveProtocol({ store, version: 1 });
    const whole = () => JSON.stringify(live.state({ seat: ada, via: "web", opFormat: 3 }).body);
    const sight = (live.state({ seat: ada, via: "web", opFormat: 3 }).body as { sight: string }).sight;
    const forged = (since: number) => () => JSON.stringify(live.state({ seat: ada, via: "web", opFormat: 3, kept: { since, doc: 1, sight, held: "0000000000000000" } }).body);
    // The first, before anything is warm: no fold of the log.
    const cold = timed(forged(RECORDS - 2));
    // Each whole open just after the log moved, as a page's open meets it: nothing of the last answer kept.
    let moved = 0;
    const wholes = Array.from({ length: 5 }, () => {
      store.applyPrimitives([{ op: "patch-node", id: "task:0", before: { title: `Task 0, ${moved === 0 ? "renamed" : moved}` }, after: { title: `Task 0, ${++moved}` } }] as never, { author: host });
      return timed(whole);
    });
    const near = Array.from({ length: 5 }, (_, at) => timed(forged(store.log.length - 3 - at)));
    const far = Array.from({ length: 5 }, (_, at) => timed(forged(10 + at)));
    const bound = 2 * median(wholes) + 10;
    console.log(`whole ${median(wholes).toFixed(1)}ms, first ${coldWhole.toFixed(1)}ms; a copy that does not hold: first ${cold.toFixed(1)}ms, near ${median(near).toFixed(1)}ms, far ${median(far).toFixed(1)}ms`);
    expect(cold).toBeLessThan(3 * coldWhole + 20);
    expect(median(near)).toBeLessThan(bound);
    expect(median(far)).toBeLessThan(bound);
  }, 120_000);
});
