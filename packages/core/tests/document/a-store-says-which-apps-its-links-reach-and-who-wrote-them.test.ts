import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { linkedKeyOf, Store, type AnySchema, type GraviewApp } from "../../src/index.js";
import { linkedAppsOf, linkWriterOf, watchLinkedApps, type LinkedApp } from "../../src/linked.js";

/*
 * A STORE SAYS WHICH APPS ITS LINKS REACH, AND WHO WROTE THEM (Graview HQ
 * feature:f-universe-host-per-writer-links). A relation to any record in
 * any app (`@*`) names its far apps only in its values, so a host's index
 * of who links whom is built from what the store reports: each far app its
 * values link, the kinds there, and who wrote the links — kept as values
 * change, so the host never scans values itself. A link's writer is whose
 * words the value is, as the store judges a seat's own words, and it is
 * kept across a compaction.
 */
const shelf = {
  format: "graview-document",
  formatVersion: 1,
  name: "Shelf",
  kinds: {
    shelf: { fields: { name: { type: "string", required: true } }, edges: { bookmarks: { to: ["@*"], cardinality: "many" }, home: { to: ["@nick/house/house"], cardinality: "one" } }, label: "{name}" },
  },
  acts: { "add-shelf": { title: "Add a shelf", creates: "shelf" } },
};

function compiled(doc: unknown): GraviewApp<AnySchema> {
  const result = compileDocument(doc, { today: () => "2026-12-16" });
  if (!result.ok) throw new Error(JSON.stringify(result.findings.filter((f) => f.severity === "error")));
  return result.app;
}

const ELM = { address: "@nick/house", kind: "house", id: "h1" };
const NICK = { address: "@nick/org", kind: "person", id: "p1" };
const bea = { author: { kind: "human" as const, id: "user:bea" } };
const sam = { author: { kind: "human" as const, id: "user:sam" } };

function shelfStore(): Store<AnySchema> {
  const app = compiled(shelf);
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [] });
  store.apply({ name: "add-shelf", args: { id: "shelf:s1", name: "Reading" } }, bea);
  store.apply({ name: "add-shelf", args: { id: "shelf:s2", name: "Watching" } }, bea);
  return store;
}

describe("a store says which apps its links reach and who wrote them", () => {
  it("names each far app a value links, @* values included, with its kinds and each link's writer", () => {
    const store = shelfStore();
    expect(linkedAppsOf(store)).toEqual([]);
    store.apply({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks: [linkedKeyOf(ELM), linkedKeyOf(NICK)] } }, bea);
    store.apply({ name: "edit-shelf", args: { id: "shelf:s2", home: "house:h2" } }, sam);
    expect(linkedAppsOf(store)).toEqual([
      { address: "@nick/house", kinds: ["house"], writers: ["user:bea", "user:sam"] },
      { address: "@nick/org", kinds: ["person"], writers: ["user:bea"] },
    ]);
    expect(linkWriterOf(store, "shelf:s1", "bookmarks")).toBe("user:bea");
    expect(linkWriterOf(store, "shelf:s2", "home")).toBe("user:sam");
  });

  it("names the writer of the link, not the record's maker, and a link seeded with no change names nobody", () => {
    const store = shelfStore();
    store.apply({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks: [linkedKeyOf(ELM)] } }, sam);
    expect(linkWriterOf(store, "shelf:s1", "bookmarks")).toBe("user:sam");
    const app = compiled(shelf);
    const seeded = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: { nodes: [{ id: "shelf:s1", kind: "shelf", name: "Reading", bookmarks: [linkedKeyOf(ELM)] }], edges: [] } as never });
    expect(linkedAppsOf(seeded)).toEqual([{ address: "@nick/house", kinds: ["house"], writers: [] }]);
  });

  it("keeps each link its own writer's when another seat adds, removes or reorders the relation's other links", () => {
    const store = shelfStore();
    store.apply({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks: [linkedKeyOf(ELM)] } }, bea);
    store.apply({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks: [linkedKeyOf(NICK), linkedKeyOf(ELM)] } }, sam);
    expect(linkWriterOf(store, "shelf:s1", "bookmarks", linkedKeyOf(ELM))).toBe("user:bea");
    expect(linkWriterOf(store, "shelf:s1", "bookmarks", linkedKeyOf(NICK))).toBe("user:sam");
    store.apply({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks: [linkedKeyOf(ELM)] } }, sam);
    expect(linkWriterOf(store, "shelf:s1", "bookmarks", linkedKeyOf(ELM))).toBe("user:bea");
    expect(linkedAppsOf(store)).toEqual([{ address: "@nick/house", kinds: ["house"], writers: ["user:bea"] }]);
    // Taken out and put back: the seat that put it back wrote it.
    store.apply({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks: [] } }, sam);
    store.apply({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks: [linkedKeyOf(ELM)] } }, sam);
    expect(linkWriterOf(store, "shelf:s1", "bookmarks", linkedKeyOf(ELM))).toBe("user:sam");
  });

  it("is told again as the links change, and not when nothing it reports did", () => {
    const store = shelfStore();
    const told: (readonly LinkedApp[])[] = [];
    const stop = watchLinkedApps(store, (apps) => told.push(apps));
    expect(told).toEqual([[]]);
    store.apply({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks: [linkedKeyOf(ELM)] } }, bea);
    store.apply({ name: "edit-shelf", args: { id: "shelf:s1", name: "Still reading" } }, bea);
    store.apply({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks: [linkedKeyOf(NICK)] } }, bea);
    expect(told.map((apps) => apps.map((app) => app.address))).toEqual([[], ["@nick/house"], ["@nick/org"]]);
    stop();
    store.apply({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks: [] } }, bea);
    expect(told).toHaveLength(3);
  });

  it("keeps each link its own writer's across a compaction", () => {
    const store = shelfStore();
    store.apply({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks: [linkedKeyOf(ELM)] } }, bea);
    store.apply({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks: [linkedKeyOf(ELM), linkedKeyOf(NICK)] } }, sam);
    store.apply({ name: "edit-shelf", args: { id: "shelf:s2", name: "Later" } }, bea);
    store.compact(store.checkpoint({ seq: store.log.length - 1 })!);
    const reopened = new Store<AnySchema>({ schema: store.schema, mutations: compiled(shelf).mutations ?? [], snapshot: store.graph.snapshot() as never, log: store.log.all(), epochs: store.log.epochs(), horizon: store.log.horizon } as never);
    expect(linkWriterOf(reopened, "shelf:s1", "bookmarks", linkedKeyOf(ELM))).toBe("user:bea");
    expect(linkWriterOf(reopened, "shelf:s1", "bookmarks", linkedKeyOf(NICK))).toBe("user:sam");
    // A later change after the horizon keeps Bea's link hers.
    reopened.apply({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks: [linkedKeyOf(NICK), linkedKeyOf(ELM)] } }, sam);
    expect(linkWriterOf(reopened, "shelf:s1", "bookmarks", linkedKeyOf(ELM))).toBe("user:bea");
  });

  it("keeps who wrote a link across a compaction", () => {
    const store = shelfStore();
    store.apply({ name: "edit-shelf", args: { id: "shelf:s1", bookmarks: [linkedKeyOf(ELM)] } }, sam);
    store.apply({ name: "edit-shelf", args: { id: "shelf:s2", name: "Later" } }, bea);
    store.compact(store.checkpoint({ seq: store.log.length - 1 })!);
    expect(store.log.horizon).toBeGreaterThan(0);
    const reopened = new Store<AnySchema>({ schema: store.schema, mutations: compiled(shelf).mutations ?? [], snapshot: store.graph.snapshot() as never, log: store.log.all(), epochs: store.log.epochs(), horizon: store.log.horizon } as never);
    expect(linkWriterOf(reopened, "shelf:s1", "bookmarks")).toBe("user:sam");
    expect(linkWriterOf(reopened, "shelf:s1", "bookmarks", linkedKeyOf(ELM))).toBe("user:sam");
  });
});
