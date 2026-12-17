import { describe, expect, it } from "vitest";
import { ARCHIVED, createSchema, defineNode, logSeenBy, redact, seatLens, seenBy, seesId, Store, z, type AnySchema, type Operation, type Policy, type Principal, type Sight } from "../../src/index.js";
import { seesEveryRecord } from "../../src/seen.js";

/**
 * SUPPORT SEES AN APP ONLY WHILE ITS GRANT IS LIVE (Graview HQ
 * feature:f-sights-say-a-control-plane).
 *
 * A support grant names the app it is for (`supportFor`), and staff see a
 * grant while nobody ended it and it has not run out. An app is shown to
 * staff when some grant that names it is seen by them as a live one
 * (`reachedFrom`). The grant changes, the clock runs on, the link goes —
 * none of which touches the app — and the app leaves staff's sight at
 * once on every surface: the graph, the served log kept or served afresh,
 * an id asked about, and whether they see every app.
 */
const app = defineNode("app", { fields: z.object({ title: z.string(), status: z.string().optional() }) });
const grant = defineNode("support-grant", {
  fields: z.object({ title: z.string(), expiresAt: z.string().optional(), revokedAt: z.string().optional() }),
  edges: { supportFor: { to: ["app"], cardinality: "one" } },
});
const schema = createSchema([app, grant]) as unknown as AnySchema;

const T0 = Date.parse("2026-12-17T12:00:00Z");
const LIVE: Sight = { name: "live-support", roles: ["support"], kinds: ["support-grant"], where: [{ field: "revokedAt", empty: true }, { field: "expiresAt", after: "now" }] };
const AUDIT: Sight = { name: "every-grant", roles: ["auditor"], kinds: ["support-grant"] };
const REACHED: Sight = { roles: ["support"], kinds: ["app"], reachedFrom: { kind: "support-grant", relation: "supportFor", seenBy: ["live-support"] }, unless: { field: "status", is: ["deleted"] } };
const policy: Policy = { grants: [{ roles: "*", mutations: "*" }], sees: [LIVE, AUDIT, REACHED] };

const staff: Principal = { kind: "human", id: "staff:sam", roles: ["support"] };
const host: Principal = { kind: "system", id: "host" };

const op = (seq: number, primitives: Operation["primitives"]): Operation => ({
  id: `op${seq + 1}`,
  seq,
  batch: `batch:${seq + 1}`,
  author: { kind: "human", id: "u9" },
  intent: `step ${seq}`,
  mutation: null,
  primitives,
  inverse: [],
  reads: [],
  writes: [],
  at: "2026-12-17T12:00:00.000Z",
});

const GRANT = { id: "support-grant:g", kind: "support-grant", title: "Ticket 41", expiresAt: "2026-12-17T14:00:00.000Z" };
const LINK = { id: "edge:g", kind: "supportFor", from: "support-grant:g", to: "app:a" };
const made = [
  op(0, [{ op: "add-node", node: { id: "app:a", kind: "app", title: "Roadmap" } }]),
  op(1, [{ op: "add-node", node: { id: "app:b", kind: "app", title: "Payroll" } }]),
  op(2, [{ op: "add-node", node: GRANT }]),
  op(3, [{ op: "add-edge", edge: LINK }]),
];

function opened(sees: Policy = policy, ops: readonly Operation[] = made) {
  const clock = { wall: T0 };
  const store = new Store<AnySchema>({ schema, policy: sees, sightClock: () => clock.wall });
  store.receive(ops);
  return { store, clock };
}

const fresh = (store: Store<AnySchema>, seat: Principal): Operation[] => redact(store.log.all(), seatLens(store, seat));
const holds = (store: Store<AnySchema>, seat: Principal = staff) => seenBy(store, seat).graph.allNodes().map((node) => node.id).sort();
/** Every surface agrees the app is out of sight, and the kept log is the one served afresh. */
function unseen(store: Store<AnySchema>, id = "app:a") {
  expect(holds(store)).not.toContain(id);
  expect(seesId(store, staff)(id)).toBe(false);
  const kept = logSeenBy(store, staff);
  expect(kept).toEqual(fresh(store, staff));
  expect(JSON.stringify(kept)).not.toContain(id);
}

describe("support sees an app only while its grant is live", () => {
  it("sees the app a live grant names, and no other", () => {
    const { store } = opened();
    expect(holds(store)).toEqual(["app:a", "support-grant:g"]);
    expect(seesId(store, staff)("app:b")).toBe(false);
    expect(JSON.stringify(logSeenBy(store, staff))).not.toContain("app:b");
    expect(seesEveryRecord(store, staff)("app")).toBe(false);
  });

  it("sees none before a grant names it", () => {
    const { store } = opened(policy, made.slice(0, 3));
    expect(holds(store)).toEqual(["support-grant:g"]);
    expect(JSON.stringify(logSeenBy(store, staff))).not.toContain("app:a");
    store.receive([made[3]!]);
    expect(holds(store)).toEqual(["app:a", "support-grant:g"]);
    expect(logSeenBy(store, staff)).toEqual(fresh(store, staff));
  });

  it("loses it once the grant is revoked, an op on the grant alone", () => {
    const { store } = opened();
    expect(JSON.stringify(logSeenBy(store, staff))).toContain("app:a");
    store.receive([op(4, [{ op: "patch-node", id: "support-grant:g", before: { revokedAt: "\u0000graview:unset" }, after: { revokedAt: "2026-12-17T12:30:00.000Z" } }])]);
    unseen(store);
  });

  it("loses it once the grant runs out, with no op and no tick", () => {
    const { store, clock } = opened();
    expect(JSON.stringify(logSeenBy(store, staff))).toContain("app:a");
    clock.wall = Date.parse("2026-12-17T14:00:01Z");
    unseen(store);
  });

  it("loses it once the grant is set aside, removed, or unlinked", () => {
    const archived = opened().store;
    logSeenBy(archived, staff);
    archived.applyPrimitives([{ op: "patch-node", id: "support-grant:g", before: { [ARCHIVED]: "\u0000graview:unset" }, after: { [ARCHIVED]: true } }], { author: host });
    unseen(archived);

    const removed = opened().store;
    logSeenBy(removed, staff);
    removed.receive([op(4, [{ op: "remove-edge", edge: LINK }]), op(5, [{ op: "remove-node", node: GRANT }])]);
    unseen(removed);

    const unlinked = opened().store;
    logSeenBy(unlinked, staff);
    unlinked.receive([op(4, [{ op: "remove-edge", edge: LINK }])]);
    unseen(unlinked);
  });

  it("keeps its own conditions: a deleted app is not shown however live the grant", () => {
    const { store } = opened();
    store.receive([op(4, [{ op: "patch-node", id: "app:a", before: { status: "\u0000graview:unset" }, after: { status: "deleted" } }])]);
    unseen(store);
  });

  it("a removed app, judged without its links, is not seen", () => {
    const { store } = opened();
    store.receive([op(4, [{ op: "remove-edge", edge: LINK }]), op(5, [{ op: "remove-node", node: { id: "app:a", kind: "app", title: "Roadmap" } }])]);
    unseen(store);
  });

  it("a grant seen only by another sight reaches nothing, and without seenBy any sight will do", () => {
    const auditor: Principal = { kind: "human", id: "audit:al", roles: ["auditor"] };
    const narrow = opened({ ...policy, sees: [LIVE, AUDIT, { ...REACHED, roles: ["support", "auditor"] }] }).store;
    expect(holds(narrow, auditor)).toEqual(["support-grant:g"]);
    const { seenBy: _named, ...anySight } = REACHED.reachedFrom!;
    const wide = opened({ ...policy, sees: [LIVE, AUDIT, { ...REACHED, roles: ["support", "auditor"], reachedFrom: anySight }] }).store;
    expect(holds(wide, auditor)).toEqual(["app:a", "support-grant:g"]);
  });

  it("a kind reached from itself reaches nothing", () => {
    const self = opened({ ...policy, sees: [{ roles: ["support"], kinds: ["support-grant"], reachedFrom: { kind: "support-grant", relation: "supportFor" } }] }).store;
    expect(holds(self)).toEqual([]);
  });
});

describe("support sees an app only while what opened its grant is open, two records away", () => {
  const ticket = defineNode("ticket", { fields: z.object({ title: z.string(), open: z.boolean() }) });
  const opened2 = defineNode("support-grant", { fields: z.object({ title: z.string() }), edges: { supportFor: { to: ["app"], cardinality: "one" }, forTicket: { to: ["ticket"], cardinality: "one" } } });
  const chain = createSchema([app, opened2, ticket]) as unknown as AnySchema;
  const sees: Policy = {
    grants: [{ roles: "*", mutations: "*" }],
    sees: [
      { roles: ["support"], kinds: ["ticket"], where: { field: "open", is: [true] } },
      { roles: ["support"], kinds: ["support-grant"], follows: "forTicket" },
      { roles: ["support"], kinds: ["app"], reachedFrom: { kind: "support-grant", relation: "supportFor" } },
    ],
  };
  const ops = [
    op(0, [{ op: "add-node", node: { id: "app:a", kind: "app", title: "Roadmap" } }]),
    op(1, [{ op: "add-node", node: { id: "ticket:t", kind: "ticket", title: "Ticket 41", open: true } }]),
    op(2, [{ op: "add-node", node: { id: "support-grant:g", kind: "support-grant", title: "For 41" } }]),
    op(3, [{ op: "add-edge", edge: LINK }]),
    op(4, [{ op: "add-edge", edge: { id: "edge:t", kind: "forTicket", from: "support-grant:g", to: "ticket:t" } }]),
  ];

  it("loses it once the ticket closes, an op on neither the app nor the grant", () => {
    const store = new Store<AnySchema>({ schema: chain, policy: sees });
    store.receive(ops);
    expect(holds(store)).toEqual(["app:a", "support-grant:g", "ticket:t"]);
    expect(JSON.stringify(logSeenBy(store, staff))).toContain("Roadmap");
    store.receive([op(5, [{ op: "patch-node", id: "ticket:t", before: { open: true }, after: { open: false } }])]);
    unseen(store);
  });

  it("and when each sight reads only the one before it, by name", () => {
    const named: Policy = {
      grants: sees.grants,
      sees: [
        { name: "open-tickets", roles: ["support"], kinds: ["ticket"], where: { field: "open", is: [true] } },
        { name: "grants-for-open-tickets", roles: ["support"], kinds: ["support-grant"], reachedFrom: { kind: "ticket", relation: "openedBy", seenBy: ["open-tickets"] } },
        { roles: ["support"], kinds: ["app"], reachedFrom: { kind: "support-grant", relation: "supportFor", seenBy: ["grants-for-open-tickets"] } },
      ],
    };
    const ticketFirst = defineNode("ticket", { fields: z.object({ title: z.string(), open: z.boolean() }), edges: { openedBy: { to: ["support-grant"], cardinality: "one" } } });
    const plain = defineNode("support-grant", { fields: z.object({ title: z.string() }), edges: { supportFor: { to: ["app"], cardinality: "one" } } });
    const store = new Store<AnySchema>({ schema: createSchema([app, plain, ticketFirst]) as unknown as AnySchema, policy: named });
    store.receive([...ops.slice(0, 4), op(4, [{ op: "add-edge", edge: { id: "edge:t", kind: "openedBy", from: "ticket:t", to: "support-grant:g" } }])]);
    expect(holds(store)).toEqual(["app:a", "support-grant:g", "ticket:t"]);
    expect(JSON.stringify(logSeenBy(store, staff))).toContain("Roadmap");
    store.receive([op(5, [{ op: "patch-node", id: "ticket:t", before: { open: true }, after: { open: false } }])]);
    unseen(store);
  });

  it("in a store opened past the ops that made the grant, whose log names only the app", () => {
    const made = new Store<AnySchema>({ schema: chain, policy: sees });
    made.receive(ops);
    const store = new Store<AnySchema>({ schema: chain, policy: sees, snapshot: made.graph.snapshot(), log: [], horizon: 5 });
    store.receive([op(5, [{ op: "patch-node", id: "app:a", before: { title: "Roadmap" }, after: { title: "Roadmap, renamed" } }])]);
    expect(JSON.stringify(logSeenBy(store, staff))).toContain("Roadmap, renamed");
    store.receive([op(6, [{ op: "patch-node", id: "ticket:t", before: { open: true }, after: { open: false } }])]);
    const kept = logSeenBy(store, staff);
    expect(kept).toEqual(fresh(store, staff));
    expect(JSON.stringify(kept)).not.toContain("Roadmap, renamed");
  });
});

describe("kinds reached from one another", () => {
  it("are judged in time that grows with the records, not with the ways between them, and show nothing by each other alone", () => {
    const a = defineNode("a", { fields: z.object({ title: z.string() }), edges: { s: { to: ["b"], cardinality: "many" } } });
    const b = defineNode("b", { fields: z.object({ title: z.string() }), edges: { r: { to: ["a"], cardinality: "many" } } });
    const looped: Policy = {
      grants: [{ roles: "*", mutations: "*" }],
      sees: [
        { roles: ["support"], kinds: ["a"], reachedFrom: { kind: "b", relation: "r" } },
        { roles: ["support"], kinds: ["b"], reachedFrom: { kind: "a", relation: "s" } },
      ],
    };
    const store = new Store<AnySchema>({ schema: createSchema([a, b]) as unknown as AnySchema, policy: looped });
    const nodes = Array.from({ length: 10 }, (_, i) => [{ op: "add-node" as const, node: { id: `a:${i}`, kind: "a", title: `A${i}` } }, { op: "add-node" as const, node: { id: `b:${i}`, kind: "b", title: `B${i}` } }]).flat();
    const links = Array.from({ length: 10 }, (_, i) => Array.from({ length: 10 }, (_, j) => [{ op: "add-edge" as const, edge: { id: `r:${i}:${j}`, kind: "r", from: `b:${i}`, to: `a:${j}` } }, { op: "add-edge" as const, edge: { id: `s:${i}:${j}`, kind: "s", from: `a:${i}`, to: `b:${j}` } }]).flat()).flat();
    store.receive([op(0, nodes), op(1, links)]);
    const started = performance.now();
    expect(holds(store)).toEqual([]);
    expect(performance.now() - started).toBeLessThan(5_000);
  });
});
