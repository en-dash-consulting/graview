import { describe, expect, it } from "vitest";
import { z } from "zod";
import { bindSchema, createSchema, defineNode, deriveEditMutations, Graph, Store, touchedOf, type AnySchema, type GraphSnapshot, type Operation, type Principal } from "../../src/index.js";

/**
 * A RECORD'S LAST TOUCH SURVIVES A HOST THAT FOLDS PRIMITIVES ALONE. The
 * four are written by the fold (`Graph.touch`), never by an op's
 * primitives, so a host that refolds a checkpoint and its tail with
 * `applyPrimitives` alone, and opens a store on that graph and the tail,
 * held a record made behind the checkpoint and changed in the tail at the
 * time of its making: `updatedAt` went back to an earlier change while
 * every field was right, and a record made in the tail, which held no
 * touch at all, was stamped from the log. The fingerprint leaves the four
 * out, so nothing noticed. Now a store opened on a graph and its log
 * stamps each record that says it was last touched before an op of that
 * log touched it, by that op; and a graph whose stamps went back is mended
 * from the ops it was folded from, archived ones too. An op served
 * withheld, a migration and a removal mend nothing.
 */

const feature = defineNode("feature", { fields: z.object({ label: z.string().min(1), status: z.enum(["open", "waiting", "shipped"]), notes: z.optional(z.string()) }).strict() });
const schema = createSchema([feature]);
const { defineMutation } = bindSchema(schema);
const addFeature = defineMutation("add-feature", {
  title: "Add a feature",
  creates: ["feature"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "f"), kind: "feature", label: args.label, status: "open" });
  },
});
const waitOnHuman = defineMutation("wait-on-human", {
  title: "Wait on a person",
  subject: { kinds: ["feature"], arg: "id" },
  writes: ["status"],
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { status: "waiting" });
  },
});
const mutations = [addFeature, waitOnHuman, ...deriveEditMutations(schema, [addFeature, waitOnHuman] as never)];
const ann: Principal = { kind: "human", id: "ann", roles: ["member"] };
const bo: Principal = { kind: "human", id: "bo", roles: ["member"] };
const policy = { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: "*", kinds: ["feature"] }] };

/** A clock that moves a minute each time it is read. */
function clock(start = Date.UTC(2026, 10, 20, 12)): () => string {
  let at = start;
  return () => new Date((at += 60_000)).toISOString();
}

const opened = (options: { snapshot?: GraphSnapshot; log?: readonly Operation[]; epochs?: unknown; horizon?: number } = {}): Store<AnySchema> =>
  new Store<AnySchema>({ schema, mutations, policy, now: clock(Date.UTC(2027, 0, 1)), ...(options.snapshot ? { snapshot: options.snapshot } : options.log ? {} : { snapshot: { nodes: [], edges: [] } }), ...(options.log ? { log: options.log } : {}), ...(options.epochs ? { epochs: options.epochs } : {}), ...(options.horizon !== undefined ? { horizon: options.horizon } : {}) } as never);

/** A store with a feature made behind a checkpoint and changed by `edit-feature` after it, and one made and waited on after it, compacted there. */
function compacted() {
  const store = new Store<AnySchema>({ schema, mutations, policy, now: clock(), snapshot: { nodes: [], edges: [] } } as never);
  store.apply({ name: "add-feature", args: { label: "Old" } }, { author: ann });
  const seq = store.log.length;
  store.apply({ name: "add-feature", args: { label: "New" } }, { author: ann });
  store.apply({ name: "edit-feature", args: { id: "f:old", notes: "Kept in step with the brief" } }, { author: bo });
  store.apply({ name: "wait-on-human", args: { id: "f:new" } }, { author: bo });
  const live = store.snapshot();
  const checkpoint = store.checkpoint({ seq })!;
  const archive = store.compact(checkpoint);
  return { store, live, checkpoint, archive };
}

/** The graph a host folds by applying each op's primitives alone, from `base`. */
function primitivesAlone(base: GraphSnapshot, ops: readonly Operation[]): GraphSnapshot {
  const graph = Graph.from(schema, base as never, { validate: false });
  for (const op of ops) graph.applyPrimitives(op.primitives);
  return graph.snapshot() as GraphSnapshot;
}

const touches = (snapshot: GraphSnapshot) => Object.fromEntries(snapshot.nodes.map((node) => [node.id, touchedOf(node)]));

describe("a record's last touch survives a refold of a checkpoint and its tail", () => {
  it("core's own refold, from the checkpoint and the tail, stamps an edit-<kind> as it was stamped when it landed", () => {
    const { store, live } = compacted();
    expect(touches(store.log.fold(schema, { from: store.log.epochs()[0]! }).snapshot() as GraphSnapshot)).toEqual(touches(live));
    expect(touches(opened({ log: store.log.all(), epochs: store.log.epochs(), horizon: store.log.horizon }).snapshot())).toEqual(touches(live));
  });

  it("a graph a host folded from primitives alone went back to the record's making, and its fields were right", () => {
    const { store, live, checkpoint } = compacted();
    const folded = primitivesAlone(checkpoint.base, store.log.all());
    expect(touchedOf(folded.nodes.find((node) => node.id === "f:old"))).toEqual({ ...touchedOf(checkpoint.base.nodes[0]) });
    expect(folded.nodes.find((node) => node.id === "f:old")).toMatchObject({ notes: "Kept in step with the brief" });
    expect(touchedOf(live.nodes.find((node) => node.id === "f:old")).updatedAt).not.toBe(touchedOf(checkpoint.base.nodes[0]).updatedAt);
  });

  it("a store opened on that graph and its tail says each record's last touch as the store that made them did", () => {
    const { store, live, checkpoint } = compacted();
    const reopened = opened({ snapshot: primitivesAlone(checkpoint.base, store.log.all()), log: store.log.all(), epochs: store.log.epochs(), horizon: store.log.horizon });
    expect(touches(reopened.snapshot())).toEqual(touches(live));
    expect(touchedOf(reopened.graph.getNode("f:old"))).toMatchObject({ updatedBy: "bo" });
  });

  it("a checkpoint whose stamps went back, with the edit behind it, is mended from the archived ops it was folded from", () => {
    const store = new Store<AnySchema>({ schema, mutations, policy, now: clock(), snapshot: { nodes: [], edges: [] } } as never);
    store.apply({ name: "add-feature", args: { label: "Old" } }, { author: ann });
    const seq = store.log.length;
    store.apply({ name: "edit-feature", args: { id: "f:old", notes: "Kept in step with the brief" } }, { author: bo });
    const live = store.snapshot();
    // The host's checkpoint at the head, folded from the one before it by primitives alone; every op is archived behind it.
    const stale = primitivesAlone(store.checkpoint({ seq })!.base, store.log.all().slice(seq));
    const archive = store.compact(store.checkpoint({ seq: store.log.length })!);
    expect(store.log.all()).toEqual([]);
    expect(touches(stale)).not.toEqual(touches(live));
    const graph = Graph.from(schema, stale as never, { validate: false });
    graph.touchFrom(archive.ops);
    expect(touches(graph.snapshot() as GraphSnapshot)).toEqual(touches(live));
  });

  it("an op served withheld, a migration and a removal that left the record out mend nothing", () => {
    const { store, live } = compacted();
    const tail = store.log.all();
    const later = "2026-11-21T00:00:00.000Z";
    const patch = { op: "patch-node", id: "f:old", before: { status: "open" }, after: { status: "shipped" } } as const;
    const shipped = { ...live, nodes: live.nodes.map((node) => (node.id === "f:old" ? { ...node, status: "shipped" } : node)) } as GraphSnapshot;
    const base = { ...tail.at(-1)!, mutation: null, reads: [], writes: ["f:old"], primitives: [patch] };
    const withheld = { ...base, id: "withheld-1", seq: tail.at(-1)!.seq + 1, at: later, author: { kind: "system", id: "withheld" }, withheld: true } as unknown as Operation;
    const migration = { ...base, id: "migration-1", seq: tail.at(-1)!.seq + 1, at: later, author: { kind: "system", id: "ship:migration" } } as unknown as Operation;
    for (const op of [withheld, migration]) {
      const reopened = opened({ snapshot: shipped, log: [...tail, op], epochs: store.log.epochs(), horizon: store.log.horizon });
      expect(touchedOf(reopened.graph.getNode("f:old"))).toEqual(touchedOf(live.nodes.find((node) => node.id === "f:old")));
    }
    // Taken out, and put back by a migration that keeps what it carried: as the migration put it back.
    const old = live.nodes.find((node) => node.id === "f:old")!;
    const removed = { ...base, id: "remove-1", seq: tail.at(-1)!.seq + 1, at: later, author: bo, primitives: [{ op: "remove-node", node: old }] } as unknown as Operation;
    const back = { ...base, id: "back-1", seq: tail.at(-1)!.seq + 2, at: "2026-11-21T00:01:00.000Z", author: { kind: "system", id: "ship:migration" }, primitives: [{ op: "add-node", node: old }] } as unknown as Operation;
    const reopened = opened({ snapshot: live, log: [...tail, removed, back], epochs: store.log.epochs(), horizon: store.log.horizon });
    expect(touchedOf(reopened.graph.getNode("f:old"))).toEqual(touchedOf(old));
  });

  it("never takes a touch back, nor adds one a record does not hold", () => {
    const { store, live, checkpoint } = compacted();
    // Later than the log says: kept.
    const later = live.nodes.map((node) => ({ ...node, updatedAt: "2027-06-01T00:00:00.000Z" }));
    expect(opened({ snapshot: { nodes: later, edges: [] }, log: store.log.all(), epochs: store.log.epochs(), horizon: store.log.horizon }).graph.getNode("f:old")).toMatchObject({ updatedAt: "2027-06-01T00:00:00.000Z" });
    // Who, held by none: when is mended, and who is not said.
    const folded = primitivesAlone(checkpoint.base, store.log.all());
    const noWho = folded.nodes.map(({ updatedBy: _updatedBy, ...node }) => node);
    const reopened = opened({ snapshot: { nodes: noWho, edges: folded.edges } as GraphSnapshot, log: store.log.all(), epochs: store.log.epochs(), horizon: store.log.horizon });
    expect(touchedOf(reopened.graph.getNode("f:old"))).toEqual({ createdAt: touchedOf(live.nodes.find((node) => node.id === "f:old")).createdAt, createdBy: "ann", updatedAt: touchedOf(live.nodes.find((node) => node.id === "f:old")).updatedAt });
  });

  it("an op that stamps nothing (served to a seat told none of them) mends nothing", () => {
    const { store, checkpoint } = compacted();
    const folded = primitivesAlone(checkpoint.base, store.log.all());
    const told = store.log.all().map((op) => ({ ...op, stamps: false as const }));
    const reopened = opened({ snapshot: folded, log: told, epochs: store.log.epochs(), horizon: store.log.horizon });
    expect(touchedOf(reopened.graph.getNode("f:old"))).toEqual(touchedOf(folded.nodes.find((node) => node.id === "f:old")));
  });
});
