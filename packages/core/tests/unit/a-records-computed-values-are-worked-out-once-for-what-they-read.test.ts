import { describe, expect, it, vi } from "vitest";
import { Store, type AnyGraphNode, type AnySchema, type GraviewApp } from "../../src/index.js";
import { compileDocument } from "../../src/check.js";
import { computedValues } from "../../src/blocks.js";

/*
 * A RECORD'S COMPUTED VALUES ARE WORKED OUT ONCE FOR WHAT THEY READ (HQ
 * feature:f-large-app-lists-and-views-quick).
 *
 * A list sorted by a computed field, its rows, a worker view handed every
 * record and a record's page each asked every record's computed values
 * again on every change: on an app of some 2,000 records, a lease renewed
 * by somebody else cost an open page most of its main thread there. What a
 * record's values read is kept beside them, and they are worked out again
 * only once something they read has moved. A value worked out again is a
 * new set; one kept is the set handed before, which is how these tests see
 * which it was.
 */
const doc = {
  format: "graview-document",
  formatVersion: 1,
  name: "Factory",
  kinds: {
    feature: { fields: { name: { type: "string", required: true } }, computed: { demand: { expr: "sum(in('became'), votes)" }, asking: { expr: "in('became')" } } },
    request: { fields: { name: { type: "string", required: true } }, edges: { became: { to: ["feature"] }, votedBy: { to: ["person"] } }, computed: { votes: { expr: "count(out('votedBy'))" } } },
    person: { fields: { name: { type: "string", required: true } } },
    lease: { fields: { name: { type: "string", required: true }, until: { type: "string" } }, computed: { held: { expr: "all('feature')" } } },
  },
  acts: {
    renew: { title: "Renew", on: "lease", args: { until: { type: "string", required: true } }, effects: [{ set: { until: "$until" } }] },
    rename: { title: "Rename", on: "request", args: { to: { type: "string", required: true } }, effects: [{ set: { name: "$to" } }] },
    "rename-feature": { title: "Rename", on: "feature", args: { to: { type: "string", required: true } }, effects: [{ set: { name: "$to" } }] },
    vote: { title: "Vote", on: "request", connects: "votedBy" },
  },
};

function storeOf(document: unknown = doc, more: readonly Record<string, unknown>[] = []) {
  const compiled = compileDocument(document, { today: () => "2026-12-11" });
  if (!compiled.ok) throw new Error(`the document compiles: ${JSON.stringify(compiled.findings.filter((f) => f.severity === "error"))}`);
  const app = compiled.app as GraviewApp<AnySchema>;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: (app.mutations ?? []) as never,
    ...(app.policy ? { policy: app.policy } : {}),
    snapshot: {
      nodes: [
        { id: "f1", kind: "feature", name: "Lists stay quick" },
        { id: "f2", kind: "feature", name: "Views stay quick" },
        { id: "r1", kind: "request", name: "Quicker lists" },
        { id: "r2", kind: "request", name: "Quicker views" },
        { id: "p1", kind: "person", name: "Ada" },
        { id: "p2", kind: "person", name: "Grace" },
        { id: "l1", kind: "lease", name: "A lease", until: "2026-12-11T10:00:00Z" },
        ...more,
      ] as never,
      edges: [
        { kind: "became", from: "r1", to: "f1" },
        { kind: "became", from: "r2", to: "f2" },
        { kind: "votedBy", from: "r1", to: "p1" },
      ] as never,
    },
  });
}

const valuesOf = (store: Store<AnySchema>, id: string) => computedValues(store.schema, store.graph, store.graph.getNode(id) as AnyGraphNode, { today: "2026-12-11" });

describe("a record's computed values are worked out once for what they read", () => {
  it("asked again with nothing changed, hands back what it worked out", () => {
    const store = storeOf();
    const first = valuesOf(store, "f1");
    expect(first.values.demand).toBe(1);
    expect(valuesOf(store, "f1").values.asking).toBe(first.values.asking);
  });

  it("a change to a record they never read leaves them as they were", () => {
    const store = storeOf();
    const first = valuesOf(store, "f1");
    store.apply({ name: "renew", args: { id: "l1", until: "2026-12-11T13:00:00Z" } });
    store.apply({ name: "rename", args: { id: "r2", to: "Views quicker" } });
    expect(valuesOf(store, "f1").values.asking).toBe(first.values.asking);
  });

  it("a record they read, written, has them worked out again, and the answer is what holds after it", () => {
    const store = storeOf();
    const first = valuesOf(store, "f1");
    store.apply({ name: "rename", args: { id: "r1", to: "Lists quicker" } });
    const again = valuesOf(store, "f1");
    expect(again.values.asking).not.toBe(first.values.asking);
    expect(again.values.asking).toEqual([{ id: "r1", kind: "request", label: "Lists quicker" }]);
  });

  it("a link made further along what they read has them worked out again", () => {
    const store = storeOf();
    expect(valuesOf(store, "f1").values.demand).toBe(1);
    store.apply({ name: "vote", args: { id: "r1", to: "p2" } });
    expect(valuesOf(store, "f1").values.demand).toBe(2);
  });

  it("a record itself written has them worked out again", () => {
    const store = storeOf();
    const first = valuesOf(store, "f1");
    store.apply({ name: "rename-feature", args: { id: "f1", to: "Lists stay quicker" } });
    expect(valuesOf(store, "f1").values.asking).not.toBe(first.values.asking);
  });

  it("a change put back has them worked out again", () => {
    const store = storeOf();
    const { batch } = store.apply({ name: "vote", args: { id: "r1", to: "p2" } });
    expect(valuesOf(store, "f1").values.demand).toBe(2);
    store.undo(batch);
    expect(valuesOf(store, "f1").values.demand).toBe(1);
  });

  it("a sweep of a kind is worked out again once a record of that kind moves, and not before", () => {
    const store = storeOf();
    const first = valuesOf(store, "l1");
    expect((first.values.held as readonly unknown[]).length).toBe(2);
    store.apply({ name: "rename", args: { id: "r1", to: "Lists quicker" } });
    expect(valuesOf(store, "l1").values.held).toBe(first.values.held);
    store.apply({ name: "rename-feature", args: { id: "f2", to: "Views stay quicker" } });
    expect(valuesOf(store, "l1").values.held).toEqual([
      { id: "f1", kind: "feature", label: "Lists stay quick" },
      { id: "f2", kind: "feature", label: "Views stay quicker" },
    ]);
  });

  it("another day, another graph or another zone has them worked out again", () => {
    const store = storeOf();
    const first = valuesOf(store, "f1");
    const node = store.graph.getNode("f1") as AnyGraphNode;
    expect(computedValues(store.schema, store.graph, node, { today: "2026-12-12" }).values.asking).not.toBe(first.values.asking);
    expect(computedValues(store.schema, store.graph, node, { today: "2026-12-11", timeZone: "Asia/Tokyo" }).values.asking).not.toBe(first.values.asking);
    const other = storeOf();
    expect(computedValues(other.schema, other.graph, other.graph.getNode("f1") as AnyGraphNode, { today: "2026-12-11" }).values.asking).not.toBe(first.values.asking);
  });

  it("a computed value that reads the time of day is worked out fresh every time", () => {
    const clocked = structuredClone(doc) as typeof doc & { kinds: { feature: { computed: Record<string, { expr: string }> } } };
    clocked.kinds.feature.computed.seen = { expr: "if(now() > '2000-01-01', in('became'), in('became'))" };
    const store = storeOf(clocked);
    const first = valuesOf(store, "f1");
    expect(valuesOf(store, "f1").values.asking).not.toBe(first.values.asking);
  });

  it("each caller gets values of its own to change", () => {
    const store = storeOf();
    const first = valuesOf(store, "f1") as { values: Record<string, unknown> };
    first.values.demand = 99;
    expect(valuesOf(store, "f1").values.demand).toBe(1);
  });

  it("a seat's reading is worked out again once the store moves, though its graph has not", () => {
    // A sight that keeps something: the seat is served a reading of its own, not the store's graph.
    const store = storeOf({ ...doc, roles: ["staff", "guest"], policy: { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["staff"], kinds: ["feature", "request", "person", "lease"] }, { roles: ["guest"], kinds: ["feature", "request"] }] } });
    const seat = store.seenBy({ kind: "human", id: "g1", roles: ["guest"] }).graph;
    expect(seat).not.toBe(store.graph);
    const node = store.graph.getNode("f1") as AnyGraphNode;
    const first = computedValues(store.schema, seat, node, { today: "2026-12-11" });
    expect(computedValues(store.schema, seat, node, { today: "2026-12-11" }).values.asking).toBe(first.values.asking);
    // Something read beside the graph answered: nothing in the graph moved, and what the seat is served may have.
    const revision = (seat as { readonly revision?: unknown }).revision;
    store.reread();
    expect((seat as { readonly revision?: unknown }).revision).not.toBe(revision);
  });

  it("every record that sweeps a kind shares the one sweep, and sees what it holds once it moves", () => {
    const store = storeOf(doc, Array.from({ length: 30 }, (_, at) => ({ id: `m${at}`, kind: "lease", name: `Lease ${at}` })));
    const sweeps = vi.spyOn(store.graph, "nodesOfKind");
    const ids = Array.from({ length: 30 }, (_, at) => `m${at}`);
    ids.forEach((id) => valuesOf(store, id));
    expect(sweeps.mock.calls.filter(([kind]) => kind === "feature")).toHaveLength(1);
    store.apply({ name: "rename-feature", args: { id: "f2", to: "Views stay quicker" } });
    sweeps.mockClear();
    const after = ids.map((id) => valuesOf(store, id).values.held as unknown as { label: string }[]);
    // Checked once for the thirty, and worked out again once each, from that one sweep.
    expect(sweeps.mock.calls.filter(([kind]) => kind === "feature")).toHaveLength(1);
    expect(after.every((held) => held.map((one) => one.label).includes("Views stay quicker"))).toBe(true);
  });
});

