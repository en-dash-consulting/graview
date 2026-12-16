import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSchema, defineNode, Store, tickEachSightFlip, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";

/**
 * A STORE IS TICKED AT EACH INSTANT A SIGHT FLIPS (Graview HQ
 * feature:f-sights-say-a-control-plane). `tickEachSightFlip` — what
 * `openStore`, the served handler and `openRemote` start — sets a timer to
 * the store's next flip, sets it again as the graph changes, and tells the
 * store's subscribers when a grant runs out, with nothing written. Asked
 * twice of one store it keeps one timer; stopped, it keeps none.
 */
const grant = defineNode("grant", { fields: z.object({ title: z.string(), expiresAt: z.string().optional() }) });
const schema = createSchema([grant]) as unknown as AnySchema;
const policy: Policy = { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["staff"], kinds: ["grant"], where: { field: "expiresAt", after: "now" } }] };
const staff: Principal = { kind: "human", id: "staff:ada", roles: ["staff"] };
const host: Principal = { kind: "system", id: "host" };
const NOON = Date.parse("2026-12-16T12:00:00Z");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOON);
});
afterEach(() => vi.useRealTimers());

const opened = () =>
  new Store<AnySchema>({ schema, policy, snapshot: { nodes: [{ id: "grant:g", kind: "grant", title: "Keys", expiresAt: "2026-12-16T13:00:00Z" }] as never, edges: [] } });

describe("a store ticked at each flip", () => {
  it("tells its subscribers the instant a grant runs out, with nothing written", () => {
    const store = opened();
    const told: number[] = [];
    store.subscribe((_diff, ops) => told.push(ops.length));
    const stop = tickEachSightFlip(store);
    expect(store.sees(staff, "grant:g")).toBe(true);
    vi.advanceTimersByTime(60 * 60_000 - 1);
    expect(told).toEqual([]);
    vi.advanceTimersByTime(2);
    expect(told).toEqual([0]);
    expect(store.sees(staff, "grant:g")).toBe(false);
    expect(store.log.length).toBe(0);
    stop();
  });

  it("sets its timer again when a change brings a flip nearer", () => {
    const store = opened();
    const told: number[] = [];
    const stop = tickEachSightFlip(store);
    store.applyPrimitives([{ op: "add-node", node: { id: "grant:soon", kind: "grant", title: "Soon", expiresAt: "2026-12-16T12:10:00Z" } }], { author: host });
    store.subscribe((_diff, ops) => told.push(ops.length));
    vi.advanceTimersByTime(10 * 60_000 + 1);
    expect(told).toEqual([0]);
    expect(store.sees(staff, "grant:soon")).toBe(false);
    expect(store.sees(staff, "grant:g")).toBe(true);
    stop();
  });

  it("keeps one timer for a store however many ask, and none once every one has stopped", () => {
    const store = opened();
    const [one, two] = [tickEachSightFlip(store), tickEachSightFlip(store)];
    expect(vi.getTimerCount()).toBe(1);
    one();
    expect(vi.getTimerCount()).toBe(1);
    two();
    two();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("sets no timer for a store whose sights never read the clock", () => {
    const store = new Store<AnySchema>({ schema, policy: { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["staff"], kinds: ["grant"] }] } });
    const stop = tickEachSightFlip(store);
    expect(vi.getTimerCount()).toBe(0);
    stop();
  });
});
