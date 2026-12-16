import { describe, expect, it } from "vitest";
import { compileDocument, describeApp } from "../../src/check.js";
import { DocumentSpec, toDocument, type GraviewDocument } from "../../src/document/index.js";
import { blockContextFor, compileBlocks, resolveBlocks } from "../../src/blocks.js";
import { readableFields } from "../../src/words.js";
import {
  ANY_APP,
  createSchema,
  defineNode,
  linkedKeyOf,
  linkedRecordField,
  linkedRefsOf,
  linkedRelationOf,
  linkedValueIn,
  parseLinkedKey,
  refusalOf,
  Store,
  z,
  type AnySchema,
  type GraviewApp,
  type LinkedRecord,
  type LinkedViewer,
} from "../../src/index.js";
import { linkedRecordsOver, recordLinkedChange } from "../../src/linked.js";
import { mutationToolSchema } from "../../src/json-schema.js";
import { shapesOfSchema } from "../../src/document/rules.js";

/**
 * A FIELD CAN REFERENCE ANY RECORD IN ANY APP (Graview HQ
 * feature:f-any-record-reference, FR-246).
 *
 *   "bookmarks": { "to": ["@*"], "cardinality": "many" }
 *
 * A relation whose one target is `@*` keeps each record named whole — the
 * app's address, the kind and the id, `@nick/house/house:h1` — so one value
 * may be a house and the next a person in another app. Two apps (House and
 * Org) and a third that bookmarks records of both, over an in-memory host
 * that answers as the viewer.
 */
const house = (): GraviewDocument =>
  ({
    format: "graview-document",
    formatVersion: 1,
    name: "House",
    roles: ["owner"],
    policy: { grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: ["owner"], kinds: ["house"] }] },
    kinds: { house: { fields: { street: { type: "string", required: true } }, label: "{street}" } },
  }) as unknown as GraviewDocument;

const org = (): GraviewDocument =>
  ({
    format: "graview-document",
    formatVersion: 1,
    name: "Org",
    roles: ["admin", "manager"],
    policy: {
      grants: [{ roles: ["admin"], mutations: "*" }],
      sees: [
        { roles: ["admin"], kinds: ["person", "system"] },
        { roles: ["manager"], kinds: ["person"] },
      ],
    },
    kinds: {
      person: { fields: { name: { type: "string", required: true } }, label: "{name}" },
      system: { fields: { name: { type: "string", required: true } }, label: "{name}" },
    },
  }) as unknown as GraviewDocument;

const shelf = (edge: Record<string, unknown> = { to: ["@*"], cardinality: "many" }): GraviewDocument =>
  ({
    format: "graview-document",
    formatVersion: 1,
    name: "Shelf",
    kinds: { shelf: { fields: { name: { type: "string", required: true } }, edges: { bookmarks: edge }, label: "{name}" } },
    acts: { "add-shelf": { title: "Add a shelf", creates: "shelf" } },
  }) as unknown as GraviewDocument;

function compiled(doc: unknown): GraviewApp<AnySchema> {
  const result = compileDocument(doc, { today: () => "2026-12-15" });
  if (!result.ok) throw new Error(`the document compiles: ${JSON.stringify(result.findings.filter((f) => f.severity === "error"))}`);
  return result.app as GraviewApp<AnySchema>;
}

const errors = (doc: unknown) => compileDocument(doc, { today: () => "2026-12-15" }).findings.filter((f) => f.severity === "error");

const ADMIN: LinkedViewer = { kind: "human", id: "u:nick", roles: ["admin", "owner"] };
const MANAGER: LinkedViewer = { kind: "human", id: "u:ana", roles: ["manager"] };

const ELM = { address: "@nick/house", kind: "house", id: "h1" };
const NICK = { address: "@nick/org", kind: "person", id: "p1" };
const PAYROLL = { address: "@nick/org", kind: "system", id: "x1" };

function threeApps() {
  const storeOf = (app: GraviewApp<AnySchema>, nodes: readonly Record<string, unknown>[]) =>
    new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}), snapshot: { nodes, edges: [] } as never });
  const houseStore = storeOf(compiled(house()), [{ id: "h1", kind: "house", street: "12 Elm Street" }]);
  const orgStore = storeOf(compiled(org()), [
    { id: "p1", kind: "person", name: "Nick Daniel" },
    { id: "x1", kind: "system", name: "Payroll" },
  ]);
  const shelfApp = compiled(shelf());
  const shelfStore = storeOf(shelfApp, [{ id: "s1", kind: "shelf", name: "Reading" }]);
  const host = linkedRecordsOver({
    "@nick/house": { store: houseStore, name: "House", opens: (viewer) => (viewer.roles ?? []).includes("owner") },
    "@nick/org": { store: orgStore, name: "Org" },
  });
  return { houseStore, orgStore, shelfApp, shelfStore, host };
}

const refused = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return refusalOf(error);
  }
  return undefined;
};

describe("a relation may go to any record in any app", () => {
  it("is declared in a document as @* and compiles to a field whose value names each record whole", () => {
    expect(DocumentSpec.safeParse(shelf()).success).toBe(true);
    expect(errors(shelf())).toEqual([]);
    const { shelfApp } = threeApps();
    const definition = shelfApp.schema.tryDefinition("shelf")!;
    expect(Object.keys(definition.edges ?? {})).not.toContain("bookmarks");
    expect(linkedRelationOf((definition.fields.shape as Record<string, unknown>)["bookmarks"])).toEqual({ address: ANY_APP, kinds: [], cardinality: "many" });
  });

  it("reads a value as the app's address, the kind and the id, and a well-formed address only", () => {
    expect(parseLinkedKey("@nick/house/house:h1")).toEqual(ELM);
    expect(parseLinkedKey("@app_kf5eydr9z58jzf/house:h1")).toEqual({ address: "app_kf5eydr9z58jzf", kind: "house", id: "h1" });
    expect(parseLinkedKey("@https://x.dev:8443/a/house:h:1")).toEqual({ address: "https://x.dev:8443/a", kind: "house", id: "h:1" });
    expect(linkedKeyOf(ELM)).toBe("@nick/house/house:h1");
    for (const value of ["house:h1", "@nick/house/house", "@nick/house/house:", "@/house:h1", "@javascript:alert(1)/x:y", "@nick/house/House:h1", 42]) expect(parseLinkedKey(value), String(value)).toBeUndefined();
  });

  it("is written by the record's own edit, refused where a value names no record of an app, and undone like any field", () => {
    const { shelfStore, houseStore } = threeApps();
    const houseLog = houseStore.log.length;
    const value = [linkedKeyOf(ELM), linkedKeyOf(NICK)];
    const done = shelfStore.apply({ name: "edit-shelf", args: { id: "s1", bookmarks: value } });
    expect(shelfStore.graph.getNode("s1")).toMatchObject({ bookmarks: value });
    for (const bookmarks of [["house:h1"], ["h1"], ["@nick/house/house"], ["@javascript:alert(1)/x:y"]]) {
      expect(refused(() => shelfStore.apply({ name: "edit-shelf", args: { id: "s1", bookmarks } })), bookmarks[0]).toMatchObject({ reason: "invalid" });
    }
    shelfStore.undo(done.batch!);
    expect(shelfStore.graph.getNode("s1")?.["bookmarks"]).toBeUndefined();
    expect(houseStore.log.length).toBe(houseLog);
  });

  it("is declared in TypeScript as linkedRecordField(\"@*\"), and written back as the document's relation", () => {
    const shelfKind = defineNode("shelf", { fields: z.object({ name: z.string(), pinned: linkedRecordField("@*").optional() }) });
    const schema = createSchema([shelfKind]);
    expect(shapesOfSchema(schema).get("shelf")?.linked?.get("pinned")).toMatchObject({ address: ANY_APP, kinds: [], cardinality: "one" });
    expect(linkedRecordField("@*").safeParse("@nick/house/house:h1").success).toBe(true);
    expect(linkedRecordField("@*").safeParse("house:h1").success).toBe(false);
    expect(() => linkedRecordField(["@*", "@nick/house/house"])).toThrow(/stands alone/);
    const written = toDocument({ name: "Shelf", schema } as never);
    expect(written.document?.kinds["shelf"]?.edges?.["pinned"]).toEqual({ to: ["@*"], cardinality: "one" });
    expect(errors(written.document)).toEqual([]);
  });

  it("is judged by the checker: @* stands alone", () => {
    const said = errors(shelf({ to: ["@*", "@nick/house/house"] })).map((f) => `${f.code}: ${f.message}`);
    expect(said).toEqual([expect.stringMatching(/^linked-any-alone: shelf's bookmarks goes to any record in any app \("@\*"\) and to more beside it/)]);
  });
});

describe("a record referenced in any app is read as the viewer", () => {
  it("resolves each value in its own app; a record the viewer may not see reads as no record, an app they may not open as denied", async () => {
    const { shelfApp, host } = threeApps();
    const relation = linkedRelationOf((shelfApp.schema.tryDefinition("shelf")!.fields.shape as Record<string, unknown>)["bookmarks"])!;
    const refs = linkedRefsOf([linkedKeyOf(ELM), linkedKeyOf(NICK), linkedKeyOf(PAYROLL)], relation);
    expect(refs).toEqual([ELM, NICK, PAYROLL]);
    const asAdmin = await Promise.all(refs.map((ref) => host.resolve(ref, ADMIN)));
    expect(asAdmin.map((one) => (one as LinkedRecord).label)).toEqual(["12 Elm Street", "Nick Daniel", "Payroll"]);
    const asManager = await Promise.all(refs.map((ref) => host.resolve(ref, MANAGER)));
    expect(asManager[0]).toEqual({ denied: true });
    expect((asManager[1] as LinkedRecord).label).toBe("Nick Daniel");
    // A system the manager may not see answers as a record that is not there: nothing says whether it exists.
    expect(asManager[2]).toBeNull();
    expect(await host.resolve({ ...PAYROLL, id: "x-none" }, MANAGER)).toBeNull();
  });

  it("keeps a far change in the history of the record that references it, and not of one that references the same id in another app", () => {
    const { shelfStore } = threeApps();
    shelfStore.apply({ name: "edit-shelf", args: { id: "s1", bookmarks: [linkedKeyOf(ELM)] } }, { author: { kind: "human", id: "user:nick" } });
    expect(recordLinkedChange(shelfStore, { ref: ELM, fields: ["street"], writer: "user:nick", app: "House" })).toHaveLength(1);
    expect(recordLinkedChange(shelfStore, { ref: { ...ELM, address: "@nick/org" }, fields: ["street"], writer: "user:nick" })).toEqual([]);
  });

  it("is drawn on a record's card like a linked record, the value never shown", () => {
    const { shelfApp } = threeApps();
    const definition = shelfApp.schema.tryDefinition("shelf");
    const node = { id: "s1", kind: "shelf", name: "Reading", bookmarks: [linkedKeyOf(ELM), linkedKeyOf(NICK)] };
    expect(readableFields(node, definition).find((f) => f.key === "bookmarks")).toMatchObject({ linked: { relation: { address: ANY_APP }, refs: [ELM, NICK] } });
    const store = new Store<AnySchema>({ schema: shelfApp.schema, snapshot: { nodes: [node], edges: [] } as never });
    const [, field] = resolveBlocks(compileBlocks([{ title: "{name}" }, { field: "bookmarks" }]), blockContextFor(store, null, node));
    expect(field).toMatchObject({ t: "field", field: "bookmarks", linked: { refs: [ELM, NICK] } });
    expect(JSON.stringify(field)).not.toContain("@nick/house/house:h1");
  });

  it("is written as the whole record by a picker or a tool, and as kind:id by a relation to one app", () => {
    expect(linkedValueIn({ address: ANY_APP }, ELM)).toBe("@nick/house/house:h1");
    expect(linkedValueIn({ address: "@nick/house" }, ELM)).toBe("house:h1");
  });
});

describe("the agent's surface says how to reference any record", () => {
  it("in describe_app's words and the derived edit's tool schema: the record named whole, with a pattern", () => {
    const { shelfApp, shelfStore } = threeApps();
    expect(describeApp(shelfApp)).toContain('bookmarks → records in any app (each read as the viewer; link them by setting bookmarks to a list of "@<app address>/<kind>:<id>" with edit-shelf');
    const schema = mutationToolSchema(shelfStore.mutation("edit-shelf")).inputSchema as { properties: Record<string, Record<string, unknown>> };
    const bookmarks = schema.properties["bookmarks"]!;
    expect(bookmarks).toMatchObject({ type: "array", "x-graview-linked": { address: ANY_APP, kinds: [], cardinality: "many" } });
    const pattern = new RegExp(String((bookmarks["items"] as Record<string, unknown>)["pattern"]));
    expect(pattern.test("@nick/house/house:h1")).toBe(true);
    expect(pattern.test("house:h1")).toBe(false);
    expect(String(bookmarks["description"])).toMatch(/each named whole as "@<app address>\/<kind>:<id>"/);
  });
});
