import "@graview/core/serving";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { bindSchema, createSchema, defineNode, makerIdOf, nodeRef, recordsOf, Store, visitorMeOf, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { madeByFor } from "../../src/view-host.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";

/*
 * EACH SIGNED-OUT VISITOR EDITS WHAT THEY MADE. A host serves every
 * signed-out visitor as one seat and names the one visitor behind it
 * (`visitorKey`). The log keeps who made a record as that one visitor
 * (`makerIdOf`), so a derived edit that rides only a grant to everybody
 * reaches what the same visitor made, and no other visitor's; a seat that
 * names no visitor still reaches nothing, and is asked to sign in.
 */

const board = JSON.parse(readFileSync(new URL("../document/fixtures/idea-board.gdd.json", import.meta.url), "utf8"));
board.policy.grants[0].visitors = true;
const compiled = compileDocument(board);
if (!compiled.ok) throw new Error("the idea board does not compile");
const app = compiled.app;
const seat: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };
const keyed = (key: string): Principal => ({ ...seat, visitorKey: key });
const open = () => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy!, snapshot: { nodes: [], edges: [] } as never });
const madeIn = (ops: readonly Operation[]): string => (ops.flatMap((op) => op.primitives).find((one) => one.op === "add-node") as { node: { id: string } }).node.id;
const addIdea = (store: Store<AnySchema>, author: Principal, title: string): string => {
  const made = store.apply({ name: "add-idea", args: { title } } as never, { author });
  return madeIn(store.log.all().filter((op) => op.batch === made.batch));
};

describe("who made a record, as the log keeps it", () => {
  it("is the one visitor the shared seat names, as a digest and never the host's key", () => {
    const store = open();
    const id = addIdea(store, keyed("key-of-ann"), "A picnic");
    const maker = recordsOf(store.log).creatorOf(id);
    expect(maker).toBe(visitorMeOf(keyed("key-of-ann")));
    expect(maker).toMatch(/^visitor~[0-9a-f]{24}$/);
    expect(maker).not.toContain("key-of-ann");
    expect(makerIdOf(keyed("key-of-bea"))).not.toBe(maker);
  });

  it("is a person's own id, and the shared seat's id where it names no visitor", () => {
    expect(makerIdOf({ kind: "human", id: "ann", roles: [] })).toBe("ann");
    expect(makerIdOf(seat)).toBe("anonymous");
  });
});

describe("a derived edit riding a grant to everyone, visitors too", () => {
  it("reaches what the same visitor made, and no other visitor's", () => {
    const store = open();
    const id = addIdea(store, keyed("A"), "Mine");
    expect(store.permittedMutations(keyed("A")).map((one) => one.name)).toContain("edit-idea");
    expect(store.permits({ name: "edit-idea", args: { id, title: "Still mine" } }, keyed("A")).ok).toBe(true);
    store.apply({ name: "edit-idea", args: { id, title: "Still mine" } } as never, { author: keyed("A") });
    expect((store.graph.getNode(id) as unknown as { title: string }).title).toBe("Still mine");
    const other = store.permits({ name: "edit-idea", args: { id, title: "Ours" } }, keyed("B"));
    expect(other.ok).toBe(false);
    expect(other.ok ? "" : other.refusal.message).toMatch(/only on what you made/);
  });

  it("is no account's whose id is shaped as a visitor's", () => {
    const store = open();
    const id = addIdea(store, keyed("A"), "Mine");
    const shaped: Principal = { kind: "human", id: visitorMeOf(keyed("A"))!, roles: [] };
    expect(store.permits({ name: "edit-idea", args: { id, title: "Ours" } }, shaped).ok).toBe(false);
    expect(madeByFor(store as never, shaped)({ id, kind: "idea" }).$mine).toBeUndefined();
  });

  it("takes out what the same visitor made, and no other visitor's", () => {
    const store = open();
    const id = addIdea(store, keyed("A"), "Mine");
    expect(store.permits({ name: "remove-idea", args: { id } }, keyed("B")).ok).toBe(false);
    expect(store.permits({ name: "remove-idea", args: { id } }, keyed("A")).ok).toBe(true);
  });

  it("is not offered to a shared seat that names no visitor, and asks it to sign in", () => {
    const store = open();
    const id = addIdea(store, keyed("A"), "Mine");
    expect(store.permittedMutations(seat).map((one) => one.name).filter((name) => /^(edit|remove|archive|merge)-idea$/.test(name))).toEqual([]);
    const verdict = store.permits({ name: "edit-idea", args: { id, title: "Ours" } }, seat);
    expect(verdict.ok).toBe(false);
    expect(verdict.ok ? "" : verdict.refusal.message).toMatch(/sign in/);
  });

  it("is judged alike through a store served by its port", () => {
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema: app.schema, mutations: app.mutations as never, policy: app.policy! } });
    const made = port.apply({ name: "add-idea", args: { title: "Mine" } }, { author: keyed("A") });
    if (!made.ok) throw made.error;
    const id = madeIn(made.ops);
    expect(port.makerOf(id)).toBe(visitorMeOf(keyed("A")));
    expect(port.apply({ name: "edit-idea", args: { id, title: "Ours" } }, { author: keyed("B") }).ok).toBe(false);
    expect(port.apply({ name: "edit-idea", args: { id, title: "Still mine" } }, { author: keyed("A") }).ok).toBe(true);
  });
});

describe("what a view is told of who made a record", () => {
  it("says it is the visitor's own only to the same visitor", () => {
    const store = open();
    const id = addIdea(store, keyed("A"), "Mine");
    const node = { id, kind: "idea" };
    expect(madeByFor(store as never, keyed("A"))(node).$mine).toBe(true);
    expect(madeByFor(store as never, keyed("B"))(node).$mine).toBeUndefined();
    expect(madeByFor(store as never, seat)(node).$mine).toBeUndefined();
  });
});

describe("a compacted log, as a visitor reads it", () => {
  it("keeps what that visitor made as theirs", () => {
    const store = open();
    const ann = addIdea(store, keyed("A"), "Ann's");
    const bea = addIdea(store, keyed("B"), "Bea's");
    const at = store.checkpoint({ seq: store.log.length });
    store.compact(at!);
    const creators = store.seenBy(keyed("B")).log.horizonEpoch?.()?.creators ?? {};
    expect(creators[bea]).toBe(visitorMeOf(keyed("B")));
    expect(creators[ann]).toBeUndefined();
    expect(store.log.horizonEpoch?.()?.creators?.[ann]).toBe(visitorMeOf(keyed("A")));
  });
});

describe("a checkpoint taken through a visitor's view", () => {
  it("keeps what that visitor made as theirs", () => {
    const store = open();
    const ann = addIdea(store, keyed("A"), "Ann's");
    const bea = addIdea(store, keyed("B"), "Bea's");
    const creators = store.seenBy(keyed("B")).checkpoint({ seq: store.log.length } as never)?.creators ?? {};
    expect(creators[bea]).toBe(visitorMeOf(keyed("B")));
    expect(creators[ann]).toBeUndefined();
  });
});

describe("an act that carries a value to linked records, riding a grant to everyone", () => {
  const task = defineNode("task", { fields: z.object({ title: z.string() }) });
  const doc = defineNode("doc", { fields: z.object({ title: z.string() }), edges: { tasks: { to: ["task"], cardinality: "many" } } });
  const linked = createSchema([task, doc]);
  const { defineMutation } = bindSchema(linked);
  const addTask = defineMutation("add-task", { creates: ["task"], input: z.object({ id: z.string(), title: z.string() }), apply(ctx, args) { ctx.addNode({ id: args.id, kind: "task", title: args.title } as never); } });
  // A task's every field is its retitle's, so no edit of it is derived: the linked change is judged by the acts that write it.
  const retitleTask = defineMutation("retitle-task", { subject: { kinds: ["task"], arg: "id" }, writes: ["title"], input: z.object({ id: nodeRef(["task"]), title: z.string() }), apply(ctx, args) { ctx.patchNode(args.id, { title: args.title } as never); } });
  const addDoc = defineMutation("add-doc", { creates: ["doc"], input: z.object({ id: z.string(), task: nodeRef(["task"]) }), apply(ctx, args) { ctx.addNode({ id: args.id, kind: "doc", title: "Doc" } as never); ctx.addEdge({ kind: "tasks", from: args.id, to: args.task } as never); } });
  const renameDoc = defineMutation("rename-doc", {
    subject: { kinds: ["doc"], arg: "id" },
    writes: ["title"],
    writesLinked: { tasks: ["title"] },
    input: z.object({ id: nodeRef(["doc"]), title: z.string() }),
    apply(ctx, args) {
      ctx.patchNode(args.id, { title: args.title } as never);
      for (const one of ctx.graph.out(args.id, "tasks")) ctx.patchNode(one.id, { title: args.title } as never);
    },
  });
  const store = () => new Store<AnySchema>({ schema: linked as never, mutations: [addTask, retitleTask, addDoc, renameDoc] as never, policy: { grants: [{ roles: "*", visitors: true, mutations: ["add-task", "add-doc", "rename-doc"] }] } });

  it("carries it onto what the same visitor made, and not onto another visitor's", () => {
    const one = store();
    one.apply({ name: "add-task", args: { id: "task:a", title: "Ann's" } }, { author: keyed("A") });
    one.apply({ name: "add-doc", args: { id: "doc:b", task: "task:a" } }, { author: keyed("B") });
    expect(one.permits({ name: "rename-doc", args: { id: "doc:b", title: "Bea's now" } }, keyed("B")).ok).toBe(false);
    one.apply({ name: "add-doc", args: { id: "doc:a", task: "task:a" } }, { author: keyed("A") });
    expect(one.permits({ name: "rename-doc", args: { id: "doc:a", title: "Still Ann's" } }, keyed("A")).ok).toBe(true);
  });
});
