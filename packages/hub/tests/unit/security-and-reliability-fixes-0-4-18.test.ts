import "@graview/core/publishing";
import { bindSchema, createSchema, defineNode, PUBLISH, Store, z, type AnySchema, type Principal, type Publishing } from "@graview/core";
import { describe, expect, it } from "vitest";
import { actInApp } from "../../src/runtime/far.js";

/*
 * Security and reliability fixes (0.4.18): a change another app makes for
 * a reader of an app that publishes, taken back again.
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
const editor: Principal = { kind: "human", id: "pat", roles: ["editor"] };
const reader: Principal = { kind: "human", id: "rae", roles: ["reader"] };
const publishing: Publishing = { mode: "on-publish", working: ["editor"], publishers: ["editor"] };
const policy = { grants: [{ roles: ["editor"], mutations: "*" as const }, { roles: ["reader"], mutations: ["add-note"] }] };

describe("security and reliability fixes 0.4.18, a far change", () => {
  it("takes back a reader's far change made since what was published, and says so only once it has", async () => {
    const store = new Store<AnySchema>({ schema: schema as never, mutations: [add] as never, policy: policy as never, publishing, snapshot: { nodes: [{ id: "note:one", kind: "note", label: "One" }], edges: [] } as never });
    store.apply({ name: PUBLISH, args: {} }, { author: editor });
    const write = { key: "plan:a.part:a", act: "add-note", args: { label: "Far" }, as: "apply" as const, author: { id: "plan:a@graverse", name: "Plan A" }, lineage: { basis: "A" }, via: "plan:a" };
    const made = await actInApp(store, reader, write);
    expect(made, JSON.stringify(made)).toMatchObject({ as: "applied" });
    const batch = (made as { batch: string }).batch;
    expect(store.graph.nodesOfKind("note" as never)).toHaveLength(2);
    const undone = await actInApp(store, reader, { ...write, key: "u", act: "undo", args: {}, undo: [batch] });
    expect(undone).toMatchObject({ as: "applied" });
    expect(store.graph.nodesOfKind("note" as never)).toHaveLength(1);
    // Asked again: taken back already, and nothing again.
    expect(await actInApp(store, reader, { ...write, key: "u", act: "undo", args: {}, undo: [batch] })).toMatchObject({ as: "applied" });
    expect(store.graph.nodesOfKind("note" as never)).toHaveLength(1);
  });
});
