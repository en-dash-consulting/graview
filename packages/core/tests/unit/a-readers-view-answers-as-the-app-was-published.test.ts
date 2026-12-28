import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import "../../src/publishing.js";
import { bindSchema, createSchema, defineNode, nodeRef, PUBLISH, Store, z, type AnySchema, type Principal, type Publishing } from "../../src/index.js";

/*
 * A READER'S VIEW ANSWERS AS THE APP WAS PUBLISHED (Roadmap
 * f-publishing-lifecycle). Every read the view offers — its graph, a
 * record by id, the store a call is judged on, a name, whether it sees a
 * record, whose person, what is typed together or held back — answers
 * over the app as it stood at the last publish, as its graph does.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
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
const editor: Principal = { kind: "human", id: "pat", name: "Pat", roles: ["editor"] };
const reader: Principal = { kind: "human", id: "rae", name: "Rae", roles: ["reader"] };
const publishing: Publishing = { mode: "on-publish", working: ["editor"], publishers: ["editor"] };
const policy = { grants: [{ roles: ["editor"], mutations: "*" as const }], sees: [{ roles: "*" as const, kinds: ["note"] }] };

/** One note published as "One"; after the publish, "One" renamed and "Two" added, neither published. */
function drafted() {
  const store = new Store<AnySchema>({ schema: schema as never, mutations: [add, rename] as never, policy, publishing, snapshot: { nodes: [{ id: "note:one", kind: "note", label: "One" }], edges: [] } as never });
  store.apply({ name: PUBLISH, args: {} }, { author: editor });
  const draft = () => {
    store.apply({ name: "rename-note", args: { id: "note:one", label: "One again" } }, { author: editor });
    store.apply({ name: "add-note", args: { id: "note:two", label: "Two" } }, { author: editor });
  };
  return { store, draft };
}

/** A note by its id, as `readNode` reads it. */
const read = (view: Store<AnySchema>, id: string) => view.readNode(id) as { readonly label?: string } | undefined;
/** The argument a name is read for. */
const NOTE = { name: "id", kinds: ["note"] } as never;

describe("a reader's view answers as the app was published", () => {
  it("reads a record by its id as it was published", () => {
    const { store, draft } = drafted();
    draft();
    const view = store.seenBy(reader);
    expect(read(view, "note:two")).toBeUndefined();
    expect(read(view, "note:one")?.label).toBe("One");
    expect(read(view.seenBy(reader), "note:two")).toBeUndefined();
    // The editor reads the head.
    expect(read(store.seenBy(editor), "note:two")?.label).toBe("Two");
  });

  it("hands on the store a call is judged on as it was published", () => {
    const { store, draft } = drafted();
    draft();
    const view = store.seenBy(reader);
    for (const judged of [view.judgedAs(reader), view.judgedAs(undefined as never), view.seenBy(reader).judgedAs(reader)]) {
      expect(judged.graph.has("note:two")).toBe(false);
      expect((judged.graph.getNode("note:one") as { label?: string } | undefined)?.label).toBe("One");
      expect(read(judged, "note:two")).toBeUndefined();
    }
  });

  it("finds a record by the name it was published with, and none by a name it has only since", () => {
    const { store, draft } = drafted();
    draft();
    const view = store.seenBy(reader);
    const ask = (given: string) => view.resolveRef(NOTE, given, reader);
    expect(ask("One")).toMatchObject({ ok: true, id: "note:one", label: "One" });
    expect(ask("note:one")).toMatchObject({ ok: true, id: "note:one", label: "One" });
    expect(ask("Two").ok).toBe(false);
    expect(ask("note:two").ok).toBe(false);
    expect(ask("One again").ok).toBe(false);
    expect(JSON.stringify(ask("T"))).not.toContain("note:two");
    expect(JSON.stringify(ask("O"))).not.toContain("again");
  });

  it("sees only a record it was published", () => {
    const { store, draft } = drafted();
    draft();
    const view = store.seenBy(reader);
    expect(view.sees(reader, "note:one")).toBe(true);
    expect(view.sees(reader, "note:two")).toBe(false);
    expect(store.seenBy(editor).sees(editor, "note:two")).toBe(true);
  });

  it("names another seat's person only where that record was published", () => {
    const { store, draft } = drafted();
    draft();
    const own = store as unknown as Record<string, unknown>;
    own["personOf"] = (seat: Principal) => (seat.id === editor.id ? "note:two" : "note:one");
    const view = store.seenBy(reader);
    expect(view.personOf(editor)).toBeUndefined();
    expect(view.personOf({ kind: "human", id: "sam", roles: [] })).toBe("note:one");
  });

  it("says what is typed together or held back only of a record it was published", () => {
    const { store, draft } = drafted();
    draft();
    // The store says every record is held back and typed together, so what the view says is its own judgment.
    const own = store as unknown as Record<string, unknown>;
    own["isDeferred"] = () => true;
    own["deferredFieldsOf"] = () => ["label"];
    own["deferredIds"] = () => ["note:one", "note:two"];
    own["collaborative"] = () => true;
    const view = store.seenBy(reader);
    expect(view.isDeferred("note:one", "label")).toBe(true);
    expect(view.isDeferred("note:two", "label")).toBe(false);
    expect(view.deferredFieldsOf("note:two")).toEqual([]);
    expect(view.deferredIds()).toEqual(["note:one"]);
    expect(view.collaborative("note:one", "label")).toBe(true);
    expect(view.collaborative("note:two", "label")).toBe(false);
  });

  it("answers every read alike before the drafts and after them", () => {
    const { store, draft } = drafted();
    const view = store.seenBy(reader);
    const reads = () => ({
      nodes: view.graph.allNodes(),
      snapshot: view.snapshot(),
      log: view.log.all().length,
      batches: view.batches().length,
      findings: view.findings(),
      violations: view.violations(),
      servedSeq: view.servedSeq,
      one: read(view, "note:one"),
      judged: view.judgedAs(reader).graph.allNodes(),
      named: view.resolveRef(NOTE, "O", reader),
      sees: [view.sees(reader, "note:one"), view.sees(reader, "note:two")],
      deferred: view.deferredIds(),
      permitted: view.permittedMutations(reader),
    });
    const before = JSON.stringify(reads());
    draft();
    expect(JSON.stringify(reads())).toBe(before);
    store.apply({ name: PUBLISH, args: {} }, { author: editor });
    expect(read(view, "note:two")?.label).toBe("Two");
    expect(view.sees(reader, "note:two")).toBe(true);
    expect(view.resolveRef(NOTE, "One again", reader)).toMatchObject({ ok: true, id: "note:one" });
  });
});
