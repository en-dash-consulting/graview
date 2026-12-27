import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineNode, nodeRef, readsAsTheStore, Store, z, type AnySchema, type Principal } from "../../src/index.js";

/*
 * A SEAT'S VIEW ACTS AS ITS SEAT, whether it reads the store as it is
 * (nothing kept from the seat yet) or is judged (once something is): an
 * act through it, and a question about one, is the seat's own, so one view
 * answers the same before and after the store begins keeping something.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const jot = defineMutation("jot", {
  title: "Jot a note",
  creates: ["note"],
  input: z.object({ id: z.string(), label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "note", label: args.label } as never);
  },
});
const rename = defineMutation("rename-note", {
  title: "Rename the note",
  subject: { kinds: ["note"], arg: "id" },
  writes: ["label"],
  input: z.object({ id: nodeRef(["note"]), label: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
  },
});

const member: Principal = { kind: "human", id: "ria", roles: ["member"] };
const visitor: Principal = { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "key-of-a-visitor" };
const renameCall = { name: "rename-note", args: { id: "note:one", label: "Renamed" } };

const storeOf = () =>
  new Store<AnySchema>({
    schema,
    mutations: [jot, rename] as never,
    policy: { grants: [{ roles: ["member"], mutations: ["jot"] }] },
    now: () => "2026-12-27T12:00:00.000Z",
    snapshot: { nodes: [{ id: "note:one", kind: "note", label: "One" }] as never, edges: [] },
  });

/** Everything the seat's view says of an act the member may not do. */
function answers(view: Store<AnySchema>) {
  let refused: string | undefined;
  try {
    view.apply(renameCall as never);
  } catch (error) {
    refused = (error as Error).message;
  }
  return {
    permits: (view.permits(renameCall as never) as { ok: boolean }).ok,
    permitted: view.permittedMutations().map((act) => (typeof act === "string" ? act : (act as { name: string }).name)),
    refused,
    label: (view.graph.getNode("note:one") as { label?: string } | undefined)?.label,
  };
}

describe("a member's view of the store", () => {
  it("is refused an act the member may not do, with the same answer before and after the store keeps something from it", () => {
    const store = storeOf();
    const view = store.seenBy(member);
    expect(readsAsTheStore(view, store)).toBe(true);
    const before = answers(view);
    expect(before.permits).toBe(false);
    expect(before.refused).toBeDefined();
    expect(before.label).toBe("One");

    // A visitor's change: from here the store keeps which visitor did what, and the member's view is judged.
    store.applyPrimitives([{ op: "patch-node", id: "note:one", before: {}, after: { label: "One" } }], { author: visitor as never });
    expect(readsAsTheStore(view, store)).toBe(false);
    expect(answers(view)).toEqual(before);
    expect(store.seenBy(member).permits(renameCall as never)).toMatchObject({ ok: false });
  });

  it("does what the member may, as the member", () => {
    const store = storeOf();
    const view = store.seenBy(member);
    view.apply({ name: "jot", args: { id: "note:two", label: "Two" } } as never);
    expect(store.log.all().at(-1)?.author).toMatchObject({ id: "ria" });
  });

  it("takes back and does again what the member did, as the member", () => {
    const store = storeOf();
    const view = store.seenBy(member);
    view.apply({ name: "jot", args: { id: "note:two", label: "Two" } } as never);
    const undone = view.undo(store.log.all().at(-1)!.batch);
    view.redo((undone as { batchId?: string }).batchId ?? store.log.all().at(-1)!.batch);
    expect(store.log.all().slice(-2).map((op) => (op.author as { id?: string }).id)).toEqual(["ria", "ria"]);
  });

  it("tells its subscribers each change before and after the store keeps something from it", () => {
    const store = storeOf();
    const view = store.seenBy(member);
    const heard: { added: string[]; ops: string }[] = [];
    const off = view.subscribe((diff, ops) => heard.push({ added: diff.addedNodes.map((node) => node.id), ops: JSON.stringify(ops) }));
    store.applyPrimitives([{ op: "add-node", node: { id: "note:two", kind: "note", label: "Two" } as never }]);
    store.applyPrimitives([{ op: "patch-node", id: "note:one", before: {}, after: { label: "One" } }], { author: visitor as never });
    store.applyPrimitives([{ op: "add-node", node: { id: "note:three", kind: "note", label: "Three" } as never }]);
    off();
    expect(heard.map((one) => one.added)).toEqual([["note:two"], [], ["note:three"]]);
    for (const one of heard) expect(one.ops).not.toContain("key-of-");
  });

  it("folds its log through checkpoints as the store does while nothing is kept from it", () => {
    const store = storeOf();
    const view = store.seenBy(member);
    expect(view.log.checkpointAt(schema, 0)).toEqual(store.log.checkpointAt(schema, 0));
  });
});

describe("a subscriber of a seat's view", () => {
  it("is told no record the seat may not see", () => {
    const secret = defineNode("secret", { fields: z.object({ label: z.string() }), plural: "Secrets" });
    const store = new Store<AnySchema>({
      schema: createSchema([note, secret]),
      policy: { grants: [], sees: [{ roles: ["member"], kinds: ["note"] }] },
      now: () => "2026-12-27T12:00:00.000Z",
      snapshot: { nodes: [{ id: "note:one", kind: "note", label: "One" }] as never, edges: [] },
    });
    const heard: { added: string[]; touched: string[] }[] = [];
    const off = store.seenBy(member).subscribe((diff) => heard.push({ added: diff.addedNodes.map((node) => node.id), touched: [...diff.touched] }));
    store.applyPrimitives([{ op: "add-node", node: { id: "secret:one", kind: "secret", label: "Kept" } as never }]);
    store.applyPrimitives([{ op: "add-node", node: { id: "note:two", kind: "note", label: "Two" } as never }]);
    off();
    expect(heard).toEqual([
      { added: [], touched: [] },
      { added: ["note:two"], touched: ["note:two"] },
    ]);
  });
});
