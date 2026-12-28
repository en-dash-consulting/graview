import { bindSchema, createSchema, defineApp, defineNode, nodeRef, Store, STORE_ONLY_EPOCH_FIELDS, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { exportBundle } from "../../src/index.js";

/*
 * A SEAT'S EXPORT CARRIES THE EPOCH THE SEAT IS SERVED (`epochForExport`):
 * the bundle a person downloads from `/graview/export` begins at the
 * checkpoint as their seat reads it, without what only the store keeps
 * (`STORE_ONLY_EPOCH_FIELDS`), so a bundle uploaded elsewhere holds none of
 * it. The host's own export of its store keeps what a restore reads.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "note"), kind: "note", label: args.label } as never);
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
const app = defineApp({ name: "notes", schema, mutations: [add, remove], invariants: [] });
const pat = { kind: "human", id: "pat", name: "Pat", roles: ["editor"] } as Principal;

describe("a seat's export", () => {
  it("begins at the checkpoint as the seat is served it, keeping none of what only the store keeps", () => {
    const store = new Store<AnySchema>({ schema, mutations: [add, remove] as never });
    store.apply({ name: "add-note", args: { label: "First" } }, { author: pat });
    store.apply({ name: "add-note", args: { label: "Second" } }, { author: pat });
    store.apply({ name: "remove-note", args: { id: "note:first" } }, { author: pat });
    store.apply({ name: "add-note", args: { label: "Third" } }, { author: pat });
    const checkpoint = store.checkpoint({ seq: 3 })!;
    expect(checkpoint.removed).toBeDefined();
    store.compact(checkpoint);
    const seats = exportBundle(app as never, store.seenBy(pat) as never, { log: store.seenBy(pat).log.all() });
    expect(seats.checkpoint).toBeDefined();
    for (const field of [...STORE_ONLY_EPOCH_FIELDS, "whole"]) expect(Object.hasOwn(seats.checkpoint!, field)).toBe(false);
    // The host's own keeps what a restore reads of the records behind it.
    expect(exportBundle(app as never, store as never).checkpoint?.removed).toBeDefined();
  });
});
