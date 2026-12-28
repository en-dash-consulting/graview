import { describe, expect, it } from "vitest";
import { z } from "zod";
import { bindSchema, createSchema, defineNode, epochForExport, nodeRef, Store, STORE_ONLY_EPOCH_FIELDS, type AnySchema, type Epoch, type Principal } from "../../src/index.js";

/*
 * AN EPOCH LEAVES THE STORE WITHOUT WHAT ONLY THE STORE KEEPS
 * (`STORE_ONLY_EPOCH_FIELDS`, `epochForExport`): every seat is served an
 * epoch without them, whether or not anything is kept from it, and so is
 * a bundle a seat exports; the system reads the store's own.
 */
const note = defineNode("note", { fields: z.object({ label: z.string(), about: z.string().optional() }), plural: "Notes" });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ label: z.string().min(1), about: z.string().optional() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "note"), kind: "note", label: args.label, ...(args.about ? { about: args.about } : {}) } as never);
  },
});
const remove = defineMutation("remove-note", {
  title: "Remove a note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]) }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});
const system: Principal = { kind: "system", id: "host" } as Principal;
const pat: Principal = { kind: "human", id: "pat", name: "Pat", roles: ["editor"] } as Principal;

function compacted(): Store<AnySchema> {
  const store = new Store<AnySchema>({ schema, mutations: [add, remove] as never });
  store.apply({ name: "add-note", args: { label: "First" } }, { author: pat });
  store.apply({ name: "add-note", args: { label: "Second", about: "note:first" } }, { author: pat });
  store.apply({ name: "remove-note", args: { id: "note:first" } }, { author: pat });
  const checkpoint = store.checkpoint({ seq: store.log.all().length });
  expect(checkpoint?.removed).toBeDefined();
  store.compact(checkpoint!);
  return store;
}

const holdsNone = (epoch: Epoch | undefined) => {
  expect(epoch).toBeDefined();
  for (const field of [...STORE_ONLY_EPOCH_FIELDS, "whole"]) expect(Object.hasOwn(epoch!, field)).toBe(false);
};

function compactedUnder(policy?: object): Store<AnySchema> {
  const store = new Store<AnySchema>({ schema, mutations: [add, remove] as never, ...(policy ? { policy: policy as never } : {}) });
  store.apply({ name: "add-note", args: { label: "First" } }, { author: pat });
  store.apply({ name: "add-note", args: { label: "Second", about: "note:first" } }, { author: pat });
  store.apply({ name: "remove-note", args: { id: "note:first" } }, { author: pat });
  store.compact(store.checkpoint({ seq: store.log.all().length })!);
  return store;
}

describe("an epoch leaving the store", () => {
  it("is served without them to a seat its sights are judged for", () => {
    const store = compactedUnder({ grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: "*", kinds: ["note"] }] });
    const seat = store.seenBy(pat).log;
    for (const epoch of seat.epochs()) holdsNone(epoch);
    holdsNone(seat.lastEpoch());
    holdsNone(seat.horizonEpoch());
  });

  it("names removed, writers, published, declines, bound and far as the store's only", () => {
    expect([...STORE_ONLY_EPOCH_FIELDS].sort()).toEqual(["bound", "declines", "far", "published", "removed", "writers"]);
    const epoch = { seq: 3, base: { nodes: [], edges: [] }, horizon: true, creators: { a: "pat" }, removed: { b: "note" }, writers: {}, published: [], declines: {}, bound: {}, far: {}, whole: true } as unknown as Epoch;
    const out = epochForExport(epoch);
    holdsNone(out as Epoch);
    expect(out).toEqual({ seq: 3, base: { nodes: [], edges: [] }, horizon: true, creators: { a: "pat" } });
  });

  it("is served to a seat nothing is kept from without them, and to the system with them", () => {
    const store = compacted();
    const seat = store.seenBy(pat).log;
    for (const epoch of seat.epochs()) holdsNone(epoch);
    holdsNone(seat.lastEpoch());
    holdsNone(seat.horizonEpoch());
    holdsNone(seat.checkpointAt(schema, store.log.horizon));
    for (const made of seat.foldThrough(schema, [store.log.horizon]).checkpoints) holdsNone(made);
    expect(store.seenBy(system).log.horizonEpoch()?.removed).toBeDefined();
    expect(store.log.horizonEpoch()?.removed).toBeDefined();
  });
});
