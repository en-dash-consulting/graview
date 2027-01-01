import { describe, expect, it } from "vitest";
import { z } from "zod";
import { bindSchema, createSchema, defineNode, PUBLISH, Store, type Principal, type Publishing } from "../../src/index.js";
import { countSeen, readSeen } from "../../src/count.js";
import "../../src/publishing.js";

/*
 * A READER IS COUNTED WHAT WAS PUBLISHED (Graview HQ feature:f-sighted-count).
 * A reader of an app that publishes is served the app as it was published,
 * not the head an editor is changing. The sighted count reads what the
 * reader is served, so the number of records an editor has not published
 * never shows to a reader — through the store, or through the reader's view
 * a page holds — with a filter, and around a record.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), edges: { follows: { to: ["note"] } }, plural: "Notes" });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "n"), kind: "note", label: args.label } as never);
  },
});
const remove = defineMutation("remove-note", {
  title: "Remove a note",
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});
const link = defineMutation("link-notes", {
  title: "Link two notes",
  input: z.object({ from: z.string(), to: z.string() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "follows", from: args.from, to: args.to });
  },
});
const editor: Principal = { kind: "human", id: "pat", name: "Pat", roles: ["editor"] };
const reader: Principal = { kind: "human", id: "rae", name: "Rae", roles: ["reader"] };
const publishing: Publishing = { mode: "on-publish", working: ["editor"], publishers: ["editor"] };
const policy = { grants: [{ roles: ["editor"], mutations: "*" as const }], sees: [{ roles: "*" as const, kinds: ["note"] }] };

describe("a reader is counted what was published", () => {
  it("counts a reader what it is served, never the head's unpublished records, links or removals", () => {
    const store = new Store({ schema, mutations: [add, remove, link], policy, publishing, snapshot: { nodes: [], edges: [] } as never });
    const made = (label: string) => store.apply({ name: "add-note", args: { label } }, { author: editor }).minted?.[0] as string;
    const one = made("One");
    store.apply({ name: PUBLISH, args: {} }, { author: editor });
    const two = made("Two");
    made("Three");
    store.apply({ name: "link-notes", args: { from: two, to: one } }, { author: editor });
    const served = () => store.seenBy(reader).graph.nodesOfKind("note" as never).length;
    const asOf = (store.seenBy(reader) as unknown as { servedSeq: number }).servedSeq;
    expect(served()).toBe(1);
    expect(countSeen(store, reader, { kind: "note" })).toEqual({ count: 1, exact: true, asOf });
    expect(countSeen(store.seenBy(reader), undefined, { kind: "note" })).toEqual({ count: 1, exact: true, asOf });
    expect(countSeen(store, reader, { kind: "note", where: { label: ["One", "Two"] } }).count).toBe(1);
    expect(countSeen(store, reader, { kind: "note", linkedTo: { id: one, relation: "follows" } }).count).toBe(0);
    expect(readSeen(store, reader, { kind: "note" }, { limit: 5 }).records.map((node) => (node as unknown as { label: string }).label)).toEqual(["One"]);
    // The editor sees the head.
    expect(countSeen(store, editor, { kind: "note" }).count).toBe(3);

    // Removed in the head, still published: the reader is still counted it.
    store.apply({ name: "remove-note", args: { id: one } }, { author: editor });
    expect(served()).toBe(1);
    expect(countSeen(store, reader, { kind: "note" }).count).toBe(1);
    expect(countSeen(store, reader, { kind: "note", where: { label: "One" } }).count).toBe(1);
  });
});
