import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { linkedKeyOf, refusalOf, Store, type AnySchema, type GraviewApp, type LinkWrite } from "../../src/index.js";
import { applyChecked, askLinks } from "../../src/linked.js";

/*
 * A HOST'S LINK CHECK IS AWAITED, AND HANDED THE WRITER (Graview HQ
 * feature:f-universe-host-per-writer-links). `refusesLinkTo` is asked of
 * each record of another app a change writes into a relation, handed the
 * seat writing it, the record and the relation, and may answer later — a
 * host reading its database or the writer's sight in the far app.
 * `applyChecked` awaits every answer before the change applies; `apply`,
 * which cannot wait, refuses a link whose answer is not in; a preview lets
 * it through for the apply to judge.
 */
const shelf = {
  format: "graview-document",
  formatVersion: 1,
  name: "Shelf",
  kinds: { shelf: { fields: { name: { type: "string", required: true } }, edges: { bookmarks: { to: ["@*"], cardinality: "many" } }, label: "{name}" } },
  acts: { "add-shelf": { title: "Add a shelf", creates: "shelf" } },
};

function compiled(doc: unknown): GraviewApp<AnySchema> {
  const result = compileDocument(doc, { today: () => "2026-12-16" });
  if (!result.ok) throw new Error(JSON.stringify(result.findings.filter((f) => f.severity === "error")));
  return result.app;
}

const ELM = { address: "@nick/house", kind: "house", id: "h1" };
const VAULT = { address: "@nick/vault", kind: "secret", id: "v1" };
const bea = { kind: "human" as const, id: "user:bea" };

/** A store whose host answers later: Bea may link House, nobody may link the vault. */
function shelfStore() {
  const app = compiled(shelf);
  const asked: LinkWrite[] = [];
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    refusesLinkTo: async (link) => {
      asked.push(link);
      await new Promise((settle) => setTimeout(settle, 1));
      return link.ref.address === "@nick/vault" ? "Bea may not open the vault" : undefined;
    },
  });
  store.apply({ name: "add-shelf", args: { id: "shelf:s1", name: "Reading" } }, { author: bea });
  return { store, asked };
}

const edit = (bookmarks: readonly unknown[]) => ({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks } });
const caught = (work: () => unknown) => {
  try {
    work();
  } catch (error) {
    return error;
  }
  return undefined;
};

describe("a host's link check", () => {
  it("is handed the writing seat, the record and the relation, and awaited before the change applies", async () => {
    const { store, asked } = shelfStore();
    await applyChecked(store, [edit([linkedKeyOf(ELM)])], { author: bea });
    expect(store.graph.getNode("shelf:s1")).toMatchObject({ bookmarks: [linkedKeyOf(ELM)] });
    expect(asked).toEqual([{ ref: ELM, writer: expect.objectContaining({ id: "user:bea" }), by: "user:bea", record: { kind: "shelf", id: "shelf:s1" }, relation: "bookmarks" }]);
  });

  it("refuses the change in the host's words where it refused a link, and keeps nothing of it", async () => {
    const { store } = shelfStore();
    const seq = store.log.length;
    const error = await applyChecked(store, [edit([linkedKeyOf(ELM), linkedKeyOf(VAULT)])], { author: bea }).then(() => undefined, (e: unknown) => e);
    expect(refusalOf(error)).toMatchObject({ reason: "forbidden" });
    expect(String((error as Error).message)).toContain("Bea may not open the vault");
    expect(store.log.length).toBe(seq);
  });

  it("refuses a link through apply, which cannot wait for the answer, and lets a preview through", () => {
    const { store } = shelfStore();
    expect(String((caught(() => store.apply(edit([linkedKeyOf(ELM)]), { author: bea })) as Error).message)).toContain("not checked before the change");
    expect(store.previewAll([edit([linkedKeyOf(ELM)])], { author: bea }).ops).toHaveLength(1);
  });

  it("is asked once per link, its answers handed to applyAll by a host that keeps its own order of changes", async () => {
    const { store, asked } = shelfStore();
    const links = await askLinks(store, [edit([linkedKeyOf(ELM), linkedKeyOf(ELM)])], { author: bea });
    expect(asked).toHaveLength(1);
    expect(store.log.length).toBe(1);
    store.applyAll([edit([linkedKeyOf(ELM)])], { author: bea, links });
    expect(store.graph.getNode("shelf:s1")).toMatchObject({ bookmarks: [linkedKeyOf(ELM)] });
    // Answers for one seat are not another's.
    expect(String((caught(() => store.applyAll([edit([linkedKeyOf(ELM), linkedKeyOf(ELM)])], { author: { kind: "human", id: "user:sam" }, links })) as Error).message)).toContain("not checked before the change");
  });

  it("answers at once where it can: a host whose check is synchronous applies through apply as before", () => {
    const app = compiled(shelf);
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], refusesLinkTo: ({ ref, writer }) => (ref.address === "@nick/vault" && writer.id === "user:bea" ? "not hers" : undefined) });
    store.apply({ name: "add-shelf", args: { id: "shelf:s1", name: "Reading" } }, { author: bea });
    store.apply(edit([linkedKeyOf(ELM)]), { author: bea });
    expect(String((caught(() => store.apply(edit([linkedKeyOf(VAULT)]), { author: bea })) as Error).message)).toContain("not hers");
  });
});
