import { describe, expect, it } from "vitest";
import { createSchema, defineMutation, defineNode, nodeRef, Store, UndoBlockedError, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";

/*
 * AN UNDO IS JUDGED AS THE CHANGE IT PUTS BACK, by what the seat may do now,
 * and an undo past the undo horizon is refused in the words every store
 * says it in.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1), pinned: z.boolean().optional() }), plural: "Tasks" });
const schema = createSchema([task]);
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label } as never);
  },
});
const renameTask = defineMutation("rename-task", {
  title: "Rename a task",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["label"],
  input: z.object({ id: nodeRef(["task"]), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
  },
});
const pinTask = defineMutation("pin-task", {
  title: "Pin a task",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["pinned"],
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { pinned: true } as never);
  },
});
// Grants alone: no sight keeps a change from anybody, so what may be taken back is said by the acts.
const policy: Policy = {
  grants: [
    { roles: ["member"], mutations: ["add-task", "rename-task"] },
    { roles: ["keeper"], mutations: "*" },
  ],
};

const member = (id: string): Principal => ({ kind: "human", id, roles: ["member"] });
const keeper = (id: string): Principal => ({ kind: "human", id, roles: ["keeper"] });
const sam = member("user:sam");
const kim = keeper("user:kim");
const kimAsMember = member("user:kim");

/** A short history of two tasks: the batches of each change, and the seqs a horizon is put at. */
function lived() {
  let n = 0;
  const store = new Store<AnySchema>({ schema, mutations: [addTask, renameTask, pinTask] as never, policy, ids: () => `op${++n}`, now: () => "2026-06-01T09:00:00.000Z" });
  const added = store.apply({ name: "add-task", args: { label: "Mend the gate" } } as never, { author: sam });
  const id = added.ops[0]!.writes[0]!;
  const other = store.apply({ name: "add-task", args: { label: "Paint the shed" } } as never, { author: sam }).ops[0]!.writes[0]!;
  const pinned = store.apply({ name: "pin-task", args: { id } } as never, { author: kim });
  const unpinned = store.undo(pinned.batch, { author: kim });
  const renamed = store.apply({ name: "rename-task", args: { id: other, label: "Paint the north shed" } } as never, { author: sam });
  return { store, id, other, added: added.batch, pinnedSeq: pinned.ops[0]!.seq, unpinned: unpinned.batch, unpinnedSeq: unpinned.ops[0]!.seq, renamed: renamed.batch };
}

/** The store compacted with its horizon at `seq`. */
function compactedAt(store: Store<AnySchema>, seq: number): void {
  store.compact(store.checkpoint({ seq })!);
  expect(store.log.horizon).toBe(seq);
}

const codeOf = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(UndoBlockedError);
    return (error as UndoBlockedError).code;
  }
  throw new Error("it was not refused");
};

const refusal = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("it was not refused");
};

describe("an undo past the horizon", () => {
  it("is refused to a member, and not offered", () => {
    const { store, id, unpinned, unpinnedSeq } = lived();
    compactedAt(store, unpinnedSeq);
    expect(store.mayUndo(unpinned, kimAsMember).ok).toBe(false);
    const said = refusal(() => store.undo(unpinned, { author: kimAsMember }));
    expect(said).toMatch(/the change it puts back was made before the undo horizon at op 3, and undo does not reach behind it/);
    expect(store.graph.getNode(id)).not.toHaveProperty("pinned", true);
    expect(() => store.undo(unpinned, { author: kimAsMember })).toThrow(UndoBlockedError);
    expect(codeOf(() => store.undo(unpinned, { author: kimAsMember }))).toBe("puts-back-before-horizon");
    expect(store.mayUndo(unpinned, kimAsMember)).toMatchObject({ ok: false, check: { code: "puts-back-before-horizon" } });
  });

  it("is refused in the same words to a keeper and to the host", () => {
    const { store, unpinned, unpinnedSeq } = lived();
    compactedAt(store, unpinnedSeq);
    const asKeeper = refusal(() => store.undo(unpinned, { author: kim }));
    expect(asKeeper).toMatch(/before the undo horizon at op 3/);
    expect(refusal(() => store.undo(unpinned))).toBe(asKeeper);
    expect(store.canUndo(unpinned)).toMatchObject({ ok: false, reason: "missing", code: "puts-back-before-horizon", message: asKeeper });
    expect(codeOf(() => store.undo(unpinned, { author: kim }))).toBe("puts-back-before-horizon");
  });

  it("is refused however long the chain", () => {
    const { store, unpinned, unpinnedSeq } = lived();
    const repinned = store.undo(unpinned, { author: kim });
    compactedAt(store, unpinnedSeq);
    expect(refusal(() => store.undo(repinned.batch, { author: kimAsMember }))).toMatch(/before the undo horizon/);
    expect(codeOf(() => store.undo(repinned.batch, { author: kimAsMember }))).toBe("puts-back-before-horizon");
  });
});

describe("an undo inside the horizon", () => {
  it("is judged as the change it puts back for a member", () => {
    const { store, unpinned, pinnedSeq } = lived();
    compactedAt(store, pinnedSeq);
    expect(store.mayUndo(unpinned, kimAsMember).ok).toBe(false);
    expect(refusal(() => store.undo(unpinned, { author: kimAsMember }))).toMatch(/Not permitted/);
  });

  it("puts the change back for a keeper", () => {
    const { store, id, unpinned, pinnedSeq } = lived();
    compactedAt(store, pinnedSeq);
    expect(store.mayUndo(unpinned, kim).ok).toBe(true);
    store.undo(unpinned, { author: kim });
    expect(store.graph.getNode(id)).toHaveProperty("pinned", true);
  });
});

describe("an ordinary undo and redo", () => {
  it("take a change back and put it back as before", () => {
    const { store, other, renamed, unpinnedSeq } = lived();
    compactedAt(store, unpinnedSeq);
    const undone = store.undo(renamed, { author: sam });
    expect(store.graph.getNode(other)).toHaveProperty("label", "Paint the shed");
    store.undo(undone.batch, { author: sam });
    expect(store.graph.getNode(other)).toHaveProperty("label", "Paint the north shed");
  });

  it("still refuse a change made before the horizon in the words they said it in", () => {
    const { store, added, unpinnedSeq } = lived();
    compactedAt(store, unpinnedSeq);
    expect(refusal(() => store.undo(added, { author: sam }))).toMatch(/it is not after the undo horizon at op 3/);
    expect(codeOf(() => store.undo(added, { author: sam }))).toBe("not-after-horizon");
  });

  it("say nothing is there to take back, and what depends on it, each by its code", () => {
    const { store, other, renamed } = lived();
    expect(codeOf(() => store.undo([], { author: sam }))).toBe("nothing-to-undo");
    store.apply({ name: "rename-task", args: { id: other, label: "Paint the south shed" } } as never, { author: sam });
    expect(store.canUndo(renamed)).toMatchObject({ ok: false, code: "depends-on-later" });
    expect(codeOf(() => store.undo(renamed, { author: sam }))).toBe("depends-on-later");
  });
});
