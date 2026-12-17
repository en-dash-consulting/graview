import { describe, expect, it } from "vitest";
import { createSchema, defineNode, logSeenBy, redact, seatLens, seenBy, Store, z, type AnySchema, type Operation, type Policy, type Principal } from "../../src/index.js";
import { seesEveryRecord } from "../../src/seen.js";

/**
 * A SIGHT THAT READS THE CLOCK MOVES WITH A TICK, AND NEVER WITHOUT ONE
 * (Graview HQ feature:f-sights-say-a-control-plane). A store judges every
 * sight that reads the clock at its sight clock. Moved past the instant a
 * grant runs out (`tickSight`), with nothing written, the grant leaves
 * every surface at once — the seat's graph, its served log, whether it
 * sees every record of the kind — and every subscriber hears it. Moved
 * where no answer flips, nothing moves: no reading is judged again.
 */
const grant = defineNode("grant", { fields: z.object({ title: z.string(), expiresAt: z.string().optional() }) });
const schema = createSchema([grant]) as unknown as AnySchema;
const policy: Policy = { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["staff"], kinds: ["grant"], where: { field: "expiresAt", after: "now" } }] };
const staff: Principal = { kind: "human", id: "staff:ada", roles: ["staff"] };
const T = (at: string) => Date.parse(`2026-12-16T${at}:00Z`);

const op = (seq: number, primitives: Operation["primitives"]): Operation => ({ id: `op${seq + 1}`, seq, batch: `batch:${seq + 1}`, author: { kind: "human", id: "u9" }, intent: `step ${seq}`, mutation: null, primitives, inverse: [], reads: [], writes: [], at: "2026-12-16T00:00:00.000Z" });

function opened() {
  // The wall clock stands still at noon: only a tick moves the sight clock.
  const store = new Store<AnySchema>({ schema, policy, sightClock: () => T("12:00") });
  store.receive([
    op(0, [{ op: "add-node", node: { id: "grant:soon", kind: "grant", title: "Soon", expiresAt: "2026-12-16T13:00:00Z" } }]),
    op(1, [{ op: "add-node", node: { id: "grant:later", kind: "grant", title: "Later", expiresAt: "2026-12-16T15:00:00Z" } }]),
  ]);
  return store;
}

const ids = (store: Store<AnySchema>) => seenBy(store, staff).graph.allNodes().map((node) => node.id).sort();
const fresh = (store: Store<AnySchema>) => redact(store.log.all(), seatLens(store, staff));

describe("a sight that reads the clock", () => {
  it("takes a record off every surface once the clock passes its time, with nothing written", () => {
    const store = opened();
    const told: number[] = [];
    store.subscribe((_diff, ops) => told.push(ops.length));
    expect(ids(store)).toEqual(["grant:later", "grant:soon"]);
    expect(JSON.stringify(logSeenBy(store, staff))).toContain("Soon");
    expect(store.nextSightFlip()).toBe(T("13:00"));
    const length = store.log.length;
    expect(store.tickSight(T("13:00"))).toBe(true);
    expect(store.log.length).toBe(length);
    expect(told).toEqual([0]);
    expect(ids(store)).toEqual(["grant:later"]);
    expect(store.sees(staff, "grant:soon")).toBe(false);
    const kept = logSeenBy(store, staff);
    expect(kept).toEqual(fresh(store));
    expect(JSON.stringify(kept)).not.toContain("Soon");
    expect(store.nextSightFlip()).toBe(T("15:00"));
  });

  it("moves nothing between two flips: the same version, the same readings", () => {
    const store = opened();
    const version = store.version;
    const served = logSeenBy(store, staff);
    expect(store.tickSight(T("12:30"))).toBe(false);
    expect(store.tickSight(T("12:59"))).toBe(false);
    expect(store.version).toBe(version);
    // The served log kept, not served again: the very same ops.
    expect(logSeenBy(store, staff)).toBe(served);
    expect(ids(store)).toEqual(["grant:later", "grant:soon"]);
  });

  it("never makes a kind whole for a seat, whatever the clock", () => {
    const store = opened();
    expect(seesEveryRecord(store as never, staff)("grant")).toBe(false);
    store.tickSight(T("16:00"));
    expect(ids(store)).toEqual([]);
    expect(seesEveryRecord(store as never, staff)("grant")).toBe(false);
  });

  it("brings a record back when the clock is moved back past its time", () => {
    const store = opened();
    store.tickSight(T("14:00"));
    expect(ids(store)).toEqual(["grant:later"]);
    expect(store.tickSight(T("12:00"))).toBe(true);
    expect(ids(store)).toEqual(["grant:later", "grant:soon"]);
    expect(logSeenBy(store, staff)).toEqual(fresh(store));
  });

  it("works out the next flip again as the graph changes", () => {
    const store = opened();
    store.receive([op(2, [{ op: "add-node", node: { id: "grant:sooner", kind: "grant", title: "Sooner", expiresAt: "2026-12-16T12:15:00Z" } }])]);
    expect(store.nextSightFlip()).toBe(T("12:15"));
    store.receive([op(3, [{ op: "remove-node", node: { id: "grant:sooner", kind: "grant", title: "Sooner", expiresAt: "2026-12-16T12:15:00Z" } }])]);
    expect(store.nextSightFlip()).toBe(T("13:00"));
  });
});
