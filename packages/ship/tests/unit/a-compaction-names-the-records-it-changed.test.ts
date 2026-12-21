import { bindSchema, createMemoryAdapter, createSchema, defineApp, defineNode, type Epoch } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { openStore } from "../../src/index.js";

/**
 * A COMPACTION NAMES THE RECORDS IT CHANGED (Graview HQ
 * feature:f-large-apps-framework). A host that keeps a checkpoint as a row
 * a record rewrote every row on every compaction, 20,000 of them for an app
 * that changed fifty. `Compaction.changed` names the records the new
 * checkpoint holds otherwise than the one before it (`upserted`) and those
 * it no longer holds (`removed`): the old rows with those rewritten are the
 * new checkpoint, whatever happened between — a record edited, linked,
 * made, or removed.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), edges: { refs: { to: ["note"] } }, plural: "Notes" });
const schema = createSchema([note]);
const add = bindSchema(schema).defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "n"), kind: "note", label: args.label } as never);
  },
});
const app = defineApp({ name: "notes", schema, mutations: [add], version: 1 });

/** The rows a host keeps of a checkpoint, by record id. */
const rowsOf = (epoch: Epoch | undefined) => new Map((epoch?.base.nodes ?? []).map((node) => [node.id, node]));

describe("a compaction names the records it changed", () => {
  it("so the rows of the checkpoint before, with those rewritten, are the new checkpoint", async () => {
    const opened = await openStore({ app, adapter: createMemoryAdapter(), seed: { nodes: [], edges: [] } as never });
    const store = opened.store;
    const labels = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
    const ids = labels.map((label) => store.apply({ name: "add-note", args: { label } }).ops[0]!.writes[0]!);
    const first = await opened.compact({ keepOps: 0, keepDays: 0 });
    expect(first.changed.upserted).toEqual(ids);
    expect(first.changed.removed).toEqual([]);

    const rows = rowsOf(store.log.horizonEpoch());
    store.apply({ name: "edit-note", args: { id: ids[0], label: "One, renamed" } });
    store.apply({ name: "remove-note", args: { id: ids[1] } });
    store.apply({ name: "connect-note-refs", args: { id: ids[2], to: ids[3] } });
    const made = store.apply({ name: "add-note", args: { label: "Nine" } }).ops[0]!.writes[0]!;
    // Behind the horizon it goes to: made and removed there, so no row ever held it.
    const passing = store.apply({ name: "add-note", args: { label: "Passing" } }).ops[0]!.writes[0]!;
    store.apply({ name: "remove-note", args: { id: passing } });
    // After it: not the new checkpoint's.
    store.apply({ name: "edit-note", args: { id: ids[7], label: "Eight, later" } });
    const second = await opened.compact({ keepOps: 1, keepDays: 0 });
    expect(second.archived).toBe(6);

    expect(new Set(second.changed.upserted)).toEqual(new Set([ids[0], ids[2], ids[3], made]));
    expect(second.changed.removed).toEqual([ids[1]]);
    for (const id of second.changed.removed) rows.delete(id);
    const now = rowsOf(store.log.horizonEpoch());
    for (const id of second.changed.upserted) rows.set(id, now.get(id)!);
    expect(rows).toEqual(now);

    // Nothing old enough: nothing changed.
    const third = await opened.compact({ keepOps: 1, keepDays: 0 });
    expect(third).toMatchObject({ archived: 0, changed: { upserted: [], removed: [] } });
  });
});
