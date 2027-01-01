import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import "../../src/publishing.js";
import { bindSchema, createSchema, defineNode, nodeRef, PUBLISH, Store, z, type AnySchema, type GraviewApp, type Principal, type Publishing } from "../../src/index.js";
import { mayRun } from "../../src/may-run.js";
import { runVisitorForm } from "../../src/mutations/visitor-form-answer.js";

/*
 * Security and reliability fixes (0.4.18): what a reader of an app that
 * publishes asks of an act, asked of the store or of its own view.
 */
const note = defineNode("note", { fields: z.object({ label: z.string(), stamped: z.string().optional(), count: z.number().optional() }), plural: "Notes" });
const schema = createSchema([note]);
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
const remove = defineMutation("remove-note", {
  title: "Remove the note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]) }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});
/** Reads a record by a plain string. */
const copy = defineMutation("copy-label", {
  title: "Copy a label",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]), from: z.string() }),
  apply(ctx, args) {
    const from = ctx.graph.getNode(args.from) as { readonly label?: string } | undefined;
    ctx.patchNode(args.id, { stamped: from?.label ?? "none" });
  },
});
/** Counts one more, from the count the record holds. */
const count = defineMutation("count-note", {
  title: "Count me in",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]) }),
  apply(ctx, args) {
    const held = ctx.graph.getNode(args.id) as { readonly count?: number } | undefined;
    ctx.patchNode(args.id, { count: (held?.count ?? 0) + 1 });
  },
});
const MUTATIONS = [add, rename, remove, copy, count];
const editor: Principal = { kind: "human", id: "pat", name: "Pat", roles: ["editor"] };
const reader: Principal = { kind: "human", id: "rae", name: "Rae", roles: ["reader"] };
const publishing: Publishing = { mode: "on-publish", working: ["editor"], publishers: ["editor"] };
const grants = [
  { roles: ["editor"], mutations: "*" as const },
  { roles: ["reader", "visitor"], mutations: ["rename-note", "add-note", "remove-note", "copy-label", "count-note"] },
];
const POLICIES = {
  "one": { grants },
  "two": { grants, sees: [{ roles: "*" as const, kinds: ["note"] }] },
};

/** "One" and "Gone" published; then an editor renames "One", adds "Two" and removes "Gone". */
function drafted(policy: object, principal?: Principal) {
  const store = new Store<AnySchema>({
    ...(principal ? { principal } : {}),
    schema: schema as never,
    mutations: MUTATIONS as never,
    policy: policy as never,
    publishing,
    seatMarks: () => "m",
    snapshot: { nodes: [{ id: "note:one", kind: "note", label: "One" }, { id: "note:gone", kind: "note", label: "Gone" }], edges: [] } as never,
  });
  store.apply({ name: PUBLISH, args: {} }, { author: editor });
  store.apply({ name: "rename-note", args: { id: "note:one", label: "One draft" } }, { author: editor });
  store.apply({ name: "add-note", args: { id: "note:two", label: "Two draft" } }, { author: editor });
  store.apply({ name: "remove-note", args: { id: "note:gone" } }, { author: editor });
  return store;
}

/** What an answer says, or what refused it. */
const said = (run: () => unknown): string => {
  try {
    // Not when it was made, nor the batch it was made under: those differ from one call to the next.
    return `answered ${JSON.stringify(run() ?? null, (key, value) => (/^(createdAt|updatedAt|at)$/.test(key) && typeof value === "string" ? "-" : typeof value === "string" ? value.replace(/^batch:[0-9a-f-]+/, "batch:-") : value))}`;
  } catch (error) {
    return `refused ${(error as Error).message}`;
  }
};
const renameOf = (id: string) => ({ name: "rename-note", args: { id, label: "Mine" } });
const unpublished = /draft/;

const label = (store: Store<AnySchema>, id: string) => (store.graph.getNode(id) as { readonly label?: string } | undefined)?.label;
const other: Principal = { kind: "human", id: "ike", name: "Ike", roles: ["reader"] };

describe.each(Object.entries(POLICIES))("security and reliability fixes 0.4.18, policy %s", (_, policy) => {
  it("previews as the view does", () => {
    for (const id of ["note:one", "note:two", "note:gone", "note:zed"]) {
      const store = drafted(policy);
      const direct = said(() => store.preview(renameOf(id), undefined, { author: reader }));
      const viewed = said(() => store.seenBy(reader).preview(renameOf(id), undefined, { author: reader }));
      expect(direct, id).toBe(viewed);
      expect(direct, id).not.toMatch(unpublished);
    }
  });

  it("previews one record as another", () => {
    const store = drafted(policy);
    const answer = (id: string) => said(() => store.preview(renameOf(id), undefined, { author: reader })).replaceAll(id, "X");
    expect(answer("note:two")).toBe(answer("note:zed"));
    const batch = (id: string) => said(() => store.previewAll([renameOf(id)], { author: reader })).replaceAll(id, "X");
    expect(batch("note:two")).toBe(batch("note:zed"));
    const copied = (from: string) => said(() => store.preview({ name: "copy-label", args: { id: "note:one", from } }, undefined, { author: reader })).replaceAll(from, "X");
    expect(copied("note:two")).toBe(copied("note:zed"));
    expect(copied("note:two")).not.toMatch(unpublished);
  });

  it("applies as the view does", () => {
    for (const id of ["note:one", "note:two", "note:gone", "note:zed"]) {
      const direct = said(() => drafted(policy).apply(renameOf(id), { author: reader }));
      const viewed = (() => {
        const store = drafted(policy);
        return said(() => store.seenBy(reader).apply(renameOf(id), { author: reader }));
      })();
      expect(direct, id).toBe(viewed);
      const all = said(() => drafted(policy).applyAll([renameOf(id)], { author: reader }));
      expect(all, id).not.toMatch(unpublished);
      const removal = said(() => drafted(policy).apply({ name: "remove-note", args: { id } }, { author: reader }));
      expect(removal, id).not.toMatch(unpublished);
    }
    const gone = said(() => drafted(policy).apply({ name: "remove-note", args: { id: "note:gone" } }, { author: reader }));
    expect(gone).not.toMatch(/not there|no such|removed/i);
  });

  it("asks of a call as the view does", () => {
    const store = drafted(policy);
    const view = store.seenBy(reader);
    for (const id of ["note:one", "note:two", "note:gone", "note:zed"]) {
      expect(store.wouldChange(renameOf(id) as never, reader), id).toBe(view.wouldChange(renameOf(id) as never, reader));
      expect(store.wouldDo([renameOf(id)] as never, reader), id).toEqual(view.wouldDo([renameOf(id)] as never, reader));
      expect(String(store.missingFor(renameOf(id) as never, reader)?.message), id).toBe(String(view.missingFor(renameOf(id) as never, reader)?.message));
    }
    expect(store.wouldChange({ name: "rename-note", args: { id: "note:one", label: "One" } } as never, reader)).toBe(false);
  });

  it("lands what an editor and a reader do", () => {
    const store = drafted(policy);
    expect(said(() => store.apply({ name: "rename-note", args: { id: "note:two", label: "Two again" } }, { author: editor }))).toMatch(/^answered/);
    const made = said(() => store.apply({ name: "add-note", args: { id: "note:mine.m", label: "Mine" } }, { author: reader }));
    expect(made).toMatch(/^answered/);
    expect(made).not.toMatch(unpublished);
    expect(store.graph.getNode("note:mine.m")).toMatchObject({ label: "Mine" });
    expect(store.graph.getNode("note:two")).toMatchObject({ label: "Two again" });
    expect(store.graph.getNode("note:one")).toMatchObject({ label: "One draft" });
    expect(said(() => store.apply({ name: "copy-label", args: { id: "note:one", from: "note:one" } }, { author: reader }))).not.toMatch(unpublished);
    expect(said(() => store.apply({ name: "rename-note", args: { id: "note:one", label: "Mine too" } }, { author: reader }))).toMatch(/^answered (?!.*draft)/);
    expect(store.graph.getNode("note:one")).toMatchObject({ label: "Mine too" });
  });

  it("names a record as the view does", () => {
    const store = drafted(policy);
    const view = store.seenBy(reader);
    for (const given of ["Two draft", "One draft", "One", "Gone"]) {
      expect(said(() => store.resolveRef({ name: "id", kinds: ["note"] } as never, given, reader)), given).toBe(said(() => view.resolveRef({ name: "id", kinds: ["note"] } as never, given, reader)));
      expect(said(() => store.resolveRef({ name: "id", kinds: ["note"] } as never, given, reader)).replaceAll(given, ""), given).not.toMatch(unpublished);
    }
    for (const id of ["note:one", "note:two", "note:gone", "note:zed"]) {
      expect(store.sees(reader, id), id).toBe(view.sees(reader, id));
      expect(said(() => store.permits(renameOf(id) as never, reader)), id).toBe(said(() => view.permits(renameOf(id) as never, reader)));
    }
  });

  it("answers another seat asked while one lands as that seat's view does", () => {
    const store = drafted(policy);
    const heard: string[] = [];
    store.subscribe((() => heard.push(said(() => store.preview(renameOf("note:two"), undefined, { author: other })))) as never);
    store.apply({ name: "add-note", args: { id: "note:mine.m", label: "Mine" } }, { author: reader });
    expect(heard.length).toBeGreaterThan(0);
    for (const one of heard) expect(one).toBe(said(() => store.seenBy(other).preview(renameOf("note:two"), undefined, { author: other })));
  });

  it("answers a seat asked again while its own change lands, on the store and on another", () => {
    const x = drafted(policy);
    const y = drafted(policy);
    const heard: string[] = [];
    let once = false;
    x.subscribe((() => {
      if (once) return;
      once = true;
      heard.push(said(() => x.apply(renameOf("note:two"), { author: reader })));
      heard.push(said(() => y.apply(renameOf("note:two"), { author: reader })));
      heard.push(said(() => y.preview(renameOf("note:two"), undefined, { author: reader })));
      heard.push(String(y.sees(reader, "note:two")));
    }) as never);
    x.apply({ name: "add-note", args: { id: "note:mine.m", label: "Mine" } }, { author: reader });
    expect(heard).toHaveLength(4);
    expect(heard.slice(0, 3).every((one) => one.startsWith("refused"))).toBe(true);
    expect(heard[3]).toBe("false");
    expect(label(x, "note:two")).toBe("Two draft");
    expect(label(y, "note:two")).toBe("Two draft");
    // And from the host's cap, asked of what the head would keep.
    const z = drafted(policy);
    const capped: string[] = [];
    z.apply({ name: "add-note", args: { id: "note:mine.m", label: "Mine" } }, { author: reader, admit: () => void capped.push(said(() => z.preview(renameOf("note:two"), undefined, { author: reader })), String(z.sees(reader, "note:two"))) } as never);
    expect(capped[0]).toMatch(/^refused/);
    expect(capped[1]).toBe("false");
  });

  it("answers a store's own reader as its view does, with no seat named", () => {
    const store = drafted(policy, reader);
    for (const id of ["note:one", "note:two", "note:zed"]) {
      expect(said(() => store.preview(renameOf(id))), id).toBe(said(() => drafted(policy).seenBy(reader).preview(renameOf(id), undefined, { author: reader })));
      expect(store.wouldChange(renameOf(id) as never), id).toBe(drafted(policy).seenBy(reader).wouldChange(renameOf(id) as never, reader));
    }
    expect(said(() => store.apply(renameOf("note:two")))).toMatch(/^refused/);
    expect(label(store, "note:two")).toBe("Two draft");
  });

  it("answers a store opened with no seat as its host", () => {
    const store = drafted(policy);
    expect(said(() => store.preview({ name: "rename-note", args: { id: "note:one", label: "Mine" } }))).toMatch(/One draft/);
    expect(store.wouldChange({ name: "rename-note", args: { id: "note:one", label: "One draft" } } as never)).toBe(false);
  });

  it("takes back and makes again a reader's own change made since", () => {
    const store = drafted(policy);
    const made = store.apply({ name: "add-note", args: { id: "note:mine.m", label: "Mine" } }, { author: reader });
    const renamed = store.apply({ name: "rename-note", args: { id: "note:one", label: "Mine" } }, { author: reader });
    expect(store.mayUndo(renamed.batch, reader)).toEqual({ ok: true });
    expect(store.seenBy(reader).mayUndo(renamed.batch, reader)).toEqual({ ok: true });
    const undone = store.undo(renamed.batch, { author: reader });
    expect(label(store, "note:one")).toBe("One draft");
    expect(JSON.stringify(undone)).not.toMatch(unpublished);
    const again = store.redo(undone.batch, { author: reader });
    expect(label(store, "note:one")).toBe("Mine");
    expect(JSON.stringify(again)).not.toMatch(unpublished);
    expect(store.seenBy(reader).undo(made.batch, { author: reader }).ops.length).toBeGreaterThan(0);
    expect(store.graph.getNode("note:mine.m")).toBeUndefined();
    // Another's change only the head holds is no change at all.
    const editors = store.log.all().find((op) => op.author?.id === "pat" && op.mutation?.name === "add-note")!.batch;
    const none = said(() => store.undo("batch:nobody", { author: reader })).replaceAll("batch:nobody", "X");
    expect(said(() => store.undo(editors, { author: reader })).replaceAll(editors, "X")).toBe(none);
    expect(JSON.stringify(store.mayUndo(editors, reader)).replaceAll(editors, "X")).toBe(JSON.stringify(store.mayUndo("batch:nobody", reader)).replaceAll("batch:nobody", "X"));
  });

  it("takes back its own count over another's, and says nothing of either's value at the head", () => {
    const store = drafted(policy);
    store.append([{ primitives: [{ op: "patch-node", id: "note:one", before: {}, after: { count: 41 } }], author: editor, intent: "Count" }] as never);
    const made = store.apply({ name: "count-note", args: { id: "note:one" } }, { author: reader });
    expect(store.graph.getNode("note:one")).toMatchObject({ count: 42 });
    const undone = store.undo(made.batch, { author: reader });
    expect(store.graph.getNode("note:one")).toMatchObject({ count: 41 });
    const again = store.redo(undone.batch, { author: reader });
    expect(store.graph.getNode("note:one")).toMatchObject({ count: 42 });
    for (const done of [made, undone, again]) expect(JSON.stringify(done)).not.toMatch(/"count":4[12]\b|draft/);
    expect(again.ops.map((op) => [op.intent, op.mutation])).toEqual(again.ops.map(() => ["Redo a change", null]));
  });

  it("lands what two readers count, as the head counts it, and tells each what was published", () => {
    const store = drafted(policy);
    const first = store.apply({ name: "count-note", args: { id: "note:one" } }, { author: reader });
    const second = store.apply({ name: "count-note", args: { id: "note:one" } }, { author: other });
    expect(store.graph.getNode("note:one")).toMatchObject({ count: 2, label: "One draft" });
    for (const done of [first, second]) {
      expect(JSON.stringify(done)).not.toMatch(unpublished);
      expect(done.ops.flatMap((op) => op.primitives).map((one) => (one as { readonly after?: unknown }).after)).toEqual([{ count: 1 }]);
    }
  });

  it("says who the seat is and what it may run as its view does", () => {
    const store = drafted(policy);
    store.append([{ primitives: [{ op: "add-node", node: { id: "note:rae", kind: "note", label: "Rae draft", $seat: "rae" } }], author: editor, intent: "Bind" }] as never);
    expect(store.personOf(reader)).toBe(store.seenBy(reader).personOf(reader));
    for (const record of ["note:one", "note:two", "note:zed"]) {
      const ask = { act: "rename-note", record, args: { label: "One draft" } };
      expect(JSON.stringify(mayRun(store, reader, ask as never)), record).toBe(JSON.stringify(mayRun(store.seenBy(reader), reader, ask as never)));
    }
    expect(mayRun(store, reader, { act: "rename-note", record: "note:two", args: { label: "x" } } as never).answer).toBe(mayRun(store, reader, { act: "rename-note", record: "note:zed", args: { label: "x" } } as never).answer);
  });
});

describe("security and reliability fixes 0.4.18, a form", () => {
  it("lands two visitors' answers, and tells neither anything not published", () => {
    const store = drafted(POLICIES.one);
    const app = { schema, mutations: MUTATIONS, policy: POLICIES.one, publishing, forms: { count: { act: "count-note", role: "visitor" } } } as unknown as GraviewApp<AnySchema>;
    const answers = ["form:a", "form:b"].map((id) => runVisitorForm({ app, store, form: "count", values: { id: "note:one" }, id }));
    for (const answer of answers) {
      expect(answer.ok).toBe(true);
      expect(JSON.stringify(answer)).not.toMatch(unpublished);
    }
    expect(store.graph.getNode("note:one")).toMatchObject({ count: 2 });
    const unseen = ["note:two", "note:zed"].map((id) => JSON.stringify(runVisitorForm({ app, store, form: "count", values: { id }, id: "form:c" })).replaceAll(id, "X"));
    expect(unseen[0]).toBe(unseen[1]);
  });
});
