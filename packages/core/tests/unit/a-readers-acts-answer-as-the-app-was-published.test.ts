import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import "../../src/publishing.js";
import { bindSchema, createSchema, defineNode, nodeRef, PUBLISH, Store, z, type AnySchema, type Principal, type Publishing } from "../../src/index.js";

/*
 * A READER'S ACTS ANSWER AS THE APP WAS PUBLISHED (Roadmap
 * f-publishing-lifecycle). A reader who may act asks of an act through its
 * view — what it would do, whether it changes anything, a preview, the
 * answer to the change and a refusal — and is answered over the app as it
 * stood at the last publish, as it reads it; the change itself is made at
 * the head.
 */
const note = defineNode("note", { fields: z.object({ label: z.string(), stamped: z.string().optional(), size: z.number().max(5).optional() }), plural: "Notes" });
const member = defineNode("member", { fields: z.object({ label: z.string().min(1) }), label: (node) => node.label, people: true });
const schema = createSchema([note, member]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ id: z.string(), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "note", label: args.label } as never);
  },
});
const rename = defineMutation("rename-note", {
  title: "Rename the note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label });
  },
});
const stamp = defineMutation("stamp-note", {
  title: "Stamp the note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { stamped: ctx.now ?? "never" });
  },
});
const size = defineMutation("size-note", {
  title: "Size the note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]), size: z.number() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { size: args.size });
  },
});
const editor: Principal = { kind: "human", id: "pat", name: "Pat", roles: ["editor"] };
const reader: Principal = { kind: "human", id: "rae", name: "Rae", roles: ["reader"] };
const publishing: Publishing = { mode: "on-publish", working: ["editor"], publishers: ["editor"] };
const policy = {
  grants: [
    { roles: ["editor"], mutations: "*" as const },
    { roles: ["reader"], mutations: ["rename-note", "add-note", "stamp-note", "size-note"] },
  ],
  sees: [{ roles: "*" as const, kinds: ["note", "member"] }],
};

/** One note published as "One"; after the publish, "One" renamed "One again" and "Two" added, neither published. */
function drafted(now?: () => string) {
  const store = new Store<AnySchema>({ schema: schema as never, mutations: [add, rename, stamp, size] as never, policy, publishing, seatMarks: () => "m", ...(now ? { now } : {}), snapshot: { nodes: [{ id: "note:one", kind: "note", label: "One" }], edges: [] } as never });
  store.apply({ name: PUBLISH, args: {} }, { author: editor });
  const draft = () => {
    store.apply({ name: "rename-note", args: { id: "note:one", label: "One again" } }, { author: editor });
    store.apply({ name: "add-note", args: { id: "note:two", label: "Two" } }, { author: editor });
  };
  return { store, draft };
}

const renamed = (label: string) => ({ name: "rename-note", args: { id: "note:one", label } });
const label = (store: Store<AnySchema>, id: string) => (store.graph.getNode(id) as { readonly label?: string } | undefined)?.label;
/** What a refusal says, or undefined when there was none. */
const refusal = (run: () => unknown): string | undefined => {
  try {
    run();
  } catch (error) {
    return (error as Error).message;
  }
  return undefined;
};

describe("a reader's acts answer as the app was published", () => {
  it("previews a change from the record as it was published", () => {
    const { store, draft } = drafted();
    draft();
    const view = store.seenBy(reader);
    const one = view.preview(renamed("Uno"), undefined, { author: reader });
    expect(one.diff.changedNodes.map((change) => (change.before as { label?: string }).label)).toEqual(["One"]);
    expect(JSON.stringify(one)).not.toContain("again");
    const all = view.previewAll([renamed("Uno")], { author: reader });
    expect(JSON.stringify(all)).not.toContain("again");
    expect(all.primitives).toEqual([{ op: "patch-node", id: "note:one", before: { label: "One" }, after: { label: "Uno" } }]);
  });

  it("says whether a call changes anything of the app as it was published", () => {
    const { store, draft } = drafted();
    draft();
    const view = store.seenBy(reader);
    expect(view.wouldChange(renamed("One again") as never, reader)).toBe(true);
    expect(view.wouldChange(renamed("One") as never, reader)).toBe(false);
    expect(view.wouldDo([renamed("One again"), renamed("One")] as never, reader)).toEqual(["changes", "nothing"]);
    // The editor asks of the head.
    expect(store.seenBy(editor).wouldChange(renamed("One again") as never, editor)).toBe(false);
  });

  it("answers a change as it was judged over what was published, and makes it at the head", () => {
    const { store, draft } = drafted();
    draft();
    const view = store.seenBy(reader);
    const done = view.apply(renamed("Uno"), { author: reader });
    expect(JSON.stringify(done)).not.toContain("again");
    expect(done.diff.changedNodes.map((change) => (change.before as { label?: string }).label)).toEqual(["One"]);
    expect(done.ops.flatMap((op) => op.primitives)).toEqual([{ op: "patch-node", id: "note:one", before: { label: "One" }, after: { label: "Uno" } }]);
    // Made at the head, under the batch it answered with.
    expect(label(store, "note:one")).toBe("Uno");
    expect(store.log.opsInBatch(done.batch)).toHaveLength(done.ops.length);
    // Under a batch and ids of its own, never the head's count of what came before.
    const published = store.seenBy(reader).log.all().at(-1)!;
    expect(done.batch).not.toMatch(/:\d+$/);
    expect(done.ops.map((op) => op.id)).toEqual([`${done.batch}:0`]);
    expect(published.batch).not.toBe(done.batch);
    // Read by readers once it is published.
    expect(label(view, "note:one")).toBe("One");
    store.apply({ name: PUBLISH, args: {} }, { author: editor });
    expect(label(view, "note:one")).toBe("Uno");
  });

  it("refuses a change the head cannot make in the words of any change that came too late", () => {
    const { store, draft } = drafted();
    const view = store.seenBy(reader);
    // An id of the reader's own (ending in its mark, ".m" here), free before anything waits to be published.
    const mine = "note:mine.m";
    const free = refusal(() => store.seenBy(editor).preview({ name: "add-note", args: { id: mine, label: "Mine" } }, undefined, { author: editor }));
    expect(free).toBeUndefined();
    draft();
    store.apply({ name: "add-note", args: { id: mine, label: "Two" } }, { author: editor });
    const taken = refusal(() => view.apply({ name: "add-note", args: { id: mine, label: "Mine" } }, { author: reader }));
    expect(taken).toBeDefined();
    expect(taken).not.toMatch(/duplicate|note:mine|Two/i);
    // An id not its own is refused whatever holds it.
    expect(refusal(() => view.apply({ name: "add-note", args: { id: "note:two", label: "Mine" } }, { author: reader }))).toBe(refusal(() => view.apply({ name: "add-note", args: { id: "note:nobody", label: "Mine" } }, { author: reader })));
    // A record the head changed since is changed as the head has it: the call lands there, as the head does it.
    expect(refusal(() => view.apply(renamed("One again"), { author: reader }))).toBeUndefined();
    expect(label(store, "note:one")).toBe("One again");
    expect(store.graph.getNode(mine)).toMatchObject({ label: "Two" });
  });

  it("refuses a record only the head holds as one nobody holds", () => {
    const { store, draft } = drafted();
    draft();
    const view = store.seenBy(reader);
    const two = refusal(() => view.apply({ name: "rename-note", args: { id: "note:two", label: "Deux" } }, { author: reader }));
    const none = refusal(() => view.apply({ name: "rename-note", args: { id: "note:zed", label: "Deux" } }, { author: reader }));
    expect(two).toBeDefined();
    expect(two!.replaceAll("note:two", "note:zed")).toBe(none);
    expect(refusal(() => view.preview({ name: "rename-note", args: { id: "note:two", label: "Deux" } }, undefined, { author: reader }))!.replaceAll("note:two", "note:zed")).toBe(
      refusal(() => view.preview({ name: "rename-note", args: { id: "note:zed", label: "Deux" } }, undefined, { author: reader })),
    );
    const missing = (id: string) => String((view.missingFor({ name: "rename-note", args: { id, label: "Deux" } } as never, reader) as Error | undefined)?.message);
    expect(missing("note:two").replaceAll("note:two", "note:zed")).toBe(missing("note:zed"));
  });

  it("previews a write its kind refuses as refused", () => {
    const { store, draft } = drafted();
    draft();
    const sized = { name: "size-note", args: { id: "note:one", size: 9 } };
    expect(refusal(() => store.seenBy(reader).preview(sized, undefined, { author: reader }))).toBeDefined();
    expect(refusal(() => store.seenBy(reader).previewAll([sized], { author: reader }))).toBeDefined();
  });

  it("makes a change that says when it was made", () => {
    let tick = 0;
    const { store, draft } = drafted(() => new Date(Date.UTC(2030, 0, 1) + tick++ * 1000).toISOString());
    draft();
    const done = store.seenBy(reader).apply({ name: "stamp-note", args: { id: "note:one" } }, { author: reader });
    expect((store.graph.getNode("note:one") as { stamped?: string }).stamped).toBe((done.ops[0]!.primitives[0] as unknown as { after: { stamped: string } }).after.stamped);
  });

  it("acts again, as a seat with a profile, before what it did first is published", () => {
    const { store, draft } = drafted();
    draft();
    const rae = { ...reader, profile: { id: "prf_rae", name: "Rae" } } as Principal;
    const view = store.seenBy(rae);
    expect(refusal(() => view.apply(renamed("Uno"), { author: rae }))).toBeUndefined();
    expect(refusal(() => view.apply(renamed("Eins"), { author: rae }))).toBeUndefined();
    expect(label(store, "note:one")).toBe("Eins");
  });

  it("names its own person as it was published", () => {
    const { store } = drafted();
    const view = store.seenBy(reader);
    const before = view.personOf(reader);
    // The host binds the reader to a record, and nothing of it is published yet.
    store.append([{ primitives: [{ op: "add-node", node: { id: "member:rae", kind: "member", label: "Rae", $seat: "rae" } }], author: editor, intent: "Bind Rae" }] as never);
    expect(store.personOfHere(reader)).toBe("member:rae");
    expect(view.personOf(reader)).toBe(before);
    expect(store.personOf(reader)).toBe(before);
    expect((view.personOf as (seat?: Principal) => string | undefined)()).toBe(before);
  });

  it("is told a new version only when what it is served moves", () => {
    const { store, draft } = drafted();
    const view = store.seenBy(reader);
    const was = view.version;
    draft();
    expect(view.version).toBe(was);
    store.apply({ name: PUBLISH, args: {} }, { author: editor });
    expect(view.version).not.toBe(was);
    // A day turning beside a change still moves it.
    const now = view.version;
    store.tick("2032-06-06");
    store.apply(renamed("Four"), { author: editor });
    expect(view.version).not.toBe(now);
    // And something read beside the graph again, beside a change.
    const read = view.version;
    store.reread();
    store.apply(renamed("Five"), { author: editor });
    expect(view.version).not.toBe(read);
    // A store tells its own a new version as the head moves.
    const editing = store.version;
    store.apply(renamed("Three"), { author: editor });
    expect(store.version).not.toBe(editing);
  });
});
