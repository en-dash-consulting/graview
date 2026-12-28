import { describe, expect, it } from "vitest";
import { createSchema, defineNode, logSeenBy, seenBy, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import { pastOf } from "../../src/past.js";

/**
 * A STORE PAST ITS NEXT FLIP JUDGES ON THE WALL CLOCK BEFORE IT SERVES
 * (Graview HQ feature:f-sights-say-a-control-plane). No timer fired — a
 * host that slept, a timer that never ran — and still, read after the
 * instant a grant ran out, the store moves its sight clock first and
 * serves nothing of the grant: its seat's graph, its log, a single
 * record. Its subscribers hear it once the read is done.
 */
const grant = defineNode("grant", { fields: z.object({ title: z.string(), expiresAt: z.string().optional() }) });
const schema = createSchema([grant]) as unknown as AnySchema;
const policy: Policy = { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["staff"], kinds: ["grant"], where: { field: "expiresAt", after: "now" } }] };
const staff: Principal = { kind: "human", id: "staff:ada", roles: ["staff"] };

function opened() {
  const clock = { wall: Date.parse("2026-12-16T12:00:00Z") };
  const store = new Store<AnySchema>({
    schema,
    policy,
    sightClock: () => clock.wall,
    snapshot: { nodes: [{ id: "grant:g", kind: "grant", title: "Runs out at one", expiresAt: "2026-12-16T13:00:00Z" }] as never, edges: [] },
  });
  return { store, clock };
}

describe("a store past its next flip", () => {
  it("opens on the machine's clock where its sight clock says no finite instant, as wallClock reads it", () => {
    const store = new Store<AnySchema>({
      schema,
      policy,
      sightClock: () => Number.NaN,
      snapshot: { nodes: [{ id: "grant:g", kind: "grant", title: "Runs out in 2099", expiresAt: "2099-01-01T00:00:00Z" }] as never, edges: [] },
    });
    const before = Date.now();
    const now = store.sightClock().now;
    expect(Number.isFinite(now)).toBe(true);
    expect(now).toBeGreaterThanOrEqual(before - 60_000);
    expect(store.seenBy(staff).graph.getNode("grant:g")).toMatchObject({ title: "Runs out in 2099" });
  });

  it("serves no record whose sight ended, though nothing ticked it", () => {
    const { store, clock } = opened();
    expect(seenBy(store, staff).graph.getNode("grant:g")).toBeDefined();
    expect(logSeenBy(store, staff)).toEqual([]);
    clock.wall = Date.parse("2026-12-16T13:00:00Z");
    expect(seenBy(store, staff).graph.getNode("grant:g")).toBeUndefined();
    expect(store.sees(staff, "grant:g")).toBe(false);
  });

  it("moves every reading kept before, the first time anything is read", () => {
    const { store, clock } = opened();
    const view = seenBy(store, staff);
    expect(view.graph.getNode("grant:g")).toBeDefined();
    const version = store.version;
    clock.wall = Date.parse("2026-12-16T13:00:01Z");
    // A view taken before the instant reads the store as it is now.
    expect(view.graph.getNode("grant:g")).toBeUndefined();
    expect(store.version).toBeGreaterThan(version);
  });

  it("tells its subscribers once the read that found it is done", async () => {
    const { store, clock } = opened();
    const told: number[] = [];
    store.subscribe((_diff, ops) => told.push(ops.length));
    clock.wall = Date.parse("2026-12-16T14:00:00Z");
    expect(store.sees(staff, "grant:g")).toBe(false);
    expect(told).toEqual([]);
    await Promise.resolve();
    expect(told).toEqual([0]);
  });

  it("judges the app as it stood on the wall clock, though nothing in the app now flips", () => {
    const clock = { wall: Date.parse("2026-12-16T12:00:00Z") };
    const store = new Store<AnySchema>({ schema, policy, sightClock: () => clock.wall });
    const host: Principal = { kind: "system", id: "host" };
    store.applyPrimitives([{ op: "add-node", node: { id: "grant:g", kind: "grant", title: "Runs out at one", expiresAt: "2026-12-16T13:00:00Z" } }], { author: host });
    // Moved to run out long ago: the app now holds nothing that flips.
    store.applyPrimitives([{ op: "patch-node", id: "grant:g", before: { expiresAt: "2026-12-16T13:00:00Z" }, after: { expiresAt: "2026-12-01T00:00:00Z" } }], { author: host });
    expect(store.nextSightFlip()).toBeUndefined();
    clock.wall = Date.parse("2026-12-16T14:00:00Z");
    // As it stood after the first op, the grant ran out at one: an hour ago.
    expect(pastOf(store, 1).sees(staff, "grant:g")).toBe(false);
  });
});
