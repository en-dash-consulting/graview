import { bindSchema, citedFieldsOf, createSchema, defineApp, defineNode, markCites, type AnySchema, type GraviewApp } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { documentHash, editDocument, toDocument, type GraviewDocument } from "@graview/core/document";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStudio, declarationFiles, declarationToGraph, graphToDeclaration, migrationBetween, sourceChanges } from "../../src/index.js";

/*
 * A FIELD NO TWO RECORDS SHARE, AND ONE THAT SAYS WHAT CITES IT, IN THE
 * STUDIO. A kind's `unique` (compared as a name, or `{ asWritten: true }`)
 * and a field's `cites` are read into the studio's graph, written back the
 * same — as a declaration, as TypeScript and as a document — and changed by
 * acts of their own (`set-unique`, `set-cites`), which say the document's
 * own edits. Before this, a declaration opened in the studio and applied
 * came back without either.
 */
const supplier = defineNode("supplier", {
  fields: z.object({ label: z.string(), code: z.string(), sku: z.string().optional(), population: markCites(z.number().optional(), "source"), source: z.string().optional(), tags: z.array(z.string()).optional() }),
  unique: { code: true, sku: { asWritten: true } },
  label: (node) => node.label,
});
const schema = createSchema([supplier]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add-supplier", {
  title: "Add a supplier",
  creates: ["supplier"],
  input: z.object({ label: z.string(), code: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "supplier"), kind: "supplier", label: args.label, code: args.code });
  },
});
const suppliers = defineApp({ name: "suppliers", schema, mutations: [add], version: 1 });

const document: GraviewDocument = {
  format: "graview-document",
  formatVersion: 2,
  name: "Suppliers",
  kinds: {
    supplier: {
      fields: {
        title: { type: "string", required: true },
        code: { type: "string", required: true, unique: true },
        sku: { type: "string", unique: { asWritten: true } },
        population: { type: "number", cites: "source" },
        source: { type: "string" },
        note: { type: "string" },
        tags: { type: "list" },
      },
    },
  },
  acts: { "add-supplier": { title: "Add a supplier", creates: "supplier" } },
} as GraviewDocument;

const uniqueOf = (app: GraviewApp<AnySchema>, kind: string) => (app.schema.tryDefinition(kind) as { unique?: unknown } | undefined)?.unique;

/** A node of a studio's graph, as it holds it now. */
const seedOf = (studio: ReturnType<typeof createStudio>, id: string) => studio.store.graph.getNode(id) as Record<string, unknown> | undefined;

function compiled() {
  const out = compileDocument(document);
  if (!out.ok) throw new Error(JSON.stringify(out.findings));
  return out.app as GraviewApp<AnySchema>;
}

describe("a unique field and a cited one, in the studio", () => {
  it("are read from a TypeScript declaration and written back the same: the declaration, its source and no migration", () => {
    const seed = declarationToGraph(suppliers);
    const field = (id: string) => seed.nodes.find((node) => node.id === id) as Record<string, unknown>;
    expect(field("field:supplier.code")).toMatchObject({ unique: true });
    expect(field("field:supplier.code")).not.toHaveProperty("asWritten");
    expect(field("field:supplier.sku")).toMatchObject({ unique: true, asWritten: true });
    expect(field("field:supplier.label")).not.toHaveProperty("unique");
    expect(field("field:supplier.population")).toMatchObject({ cites: "source" });

    const back = graphToDeclaration(seed, { base: suppliers, name: suppliers.name }) as GraviewApp<AnySchema>;
    expect(uniqueOf(back, "supplier")).toEqual({ code: true, sku: { asWritten: true } });
    expect(citedFieldsOf(back.schema, "supplier")).toEqual({ population: "source" });
    expect(migrationBetween(suppliers, back)).toBeNull();
    expect(sourceChanges(seed, seed, suppliers).changes).toEqual([]);

    const source = declarationFiles(seed, { base: suppliers }).map((file) => file.contents).join("\n");
    expect(source).toContain("unique: { code: true, sku: { asWritten: true } },");
    expect(source).toContain('population: markCites(z.number().optional(), "source"),');
    expect(source).toMatch(/^import \{ [^}]*markCites, [^}]*\} from "@graview\/core";/m);
  });

  it("is made unique, as written, or shared again by set-unique, which refuses a field that holds no one value", () => {
    const studio = createStudio(suppliers);
    studio.store.apply({ name: "set-unique", args: { id: "field:supplier.label", unique: true, asWritten: true } } as never);
    studio.store.apply({ name: "set-unique", args: { id: "field:supplier.code", unique: false } } as never);
    expect(() => studio.store.apply({ name: "set-unique", args: { id: "field:supplier.tags", unique: true } } as never)).toThrow(/only a field that holds one text, number or date can be unique/);
    expect(uniqueOf(studio.declaration(), "supplier")).toEqual({ label: { asWritten: true }, sku: { asWritten: true } });
    const schemaTs = studio.files({ schemaVar: "schema" }).map((file) => file.contents).join("\n");
    expect(schemaTs).toContain("unique: { label: { asWritten: true }, sku: { asWritten: true } },");
    // Said to a checkout as the kind's own setting, whole.
    expect(studio.sourceChanges().changes).toContainEqual({ what: "set-kind-property", kind: "supplier", property: "unique", text: "{ label: { asWritten: true }, sku: { asWritten: true } }" });
  });

  it("carries where a field is held unique, within the writer's sight or across the app, through the graph, TypeScript and a document", () => {
    const held = defineNode("supplier", {
      fields: z.object({ label: z.string(), code: z.string(), sku: z.string().optional() }),
      unique: { code: { within: "sight" }, sku: { asWritten: true, within: "app" } },
      label: (node) => node.label,
    });
    const app = defineApp({ name: "suppliers", schema: createSchema([held]), version: 1 });
    const seed = declarationToGraph(app);
    expect(seed.nodes.find((node) => node.id === "field:supplier.code")).toMatchObject({ unique: true, uniqueWithin: "sight" });
    const back = graphToDeclaration(seed, { base: app, name: app.name }) as GraviewApp<AnySchema>;
    expect(uniqueOf(back, "supplier")).toEqual({ code: { within: "sight" }, sku: { asWritten: true, within: "app" } });
    expect(migrationBetween(app, back)).toBeNull();
    expect(declarationFiles(seed, { base: app }).map((file) => file.contents).join("\n")).toContain('unique: { code: { within: "sight" }, sku: { asWritten: true, within: "app" } },');

    const studio = createStudio(app);
    studio.store.apply({ name: "set-unique", args: { id: "field:supplier.label", unique: true, within: "sight" } } as never);
    studio.store.apply({ name: "set-unique", args: { id: "field:supplier.code", unique: true } } as never);
    expect(uniqueOf(studio.declaration(), "supplier")).toEqual({ code: true, label: { within: "sight" }, sku: { asWritten: true, within: "app" } });
    studio.store.apply({ name: "retype-field", args: { id: "field:supplier.label", type: "list" } } as never);
    expect(seedOf(studio, "field:supplier.label")).not.toHaveProperty("uniqueWithin");

    const opened = createStudio(compiled());
    opened.store.apply({ name: "set-unique", args: { id: "field:supplier.title", unique: true, asWritten: true, within: "sight" } } as never);
    expect(opened.edits()).toEqual([{ op: "set-unique", kind: "supplier", field: "title", unique: { asWritten: true, within: "sight" } }]);
  });

  it("lets a field go of `unique` when it is retyped to hold no one value", () => {
    const studio = createStudio(suppliers);
    studio.store.apply({ name: "retype-field", args: { id: "field:supplier.code", type: "list" } } as never);
    expect(uniqueOf(studio.declaration(), "supplier")).toEqual({ sku: { asWritten: true } });
  });

  it("opened on a document, hands it back unchanged, and says set-unique and set-cites as editDocument's own edits", async () => {
    const app = compiled();
    const untouched = createStudio(app);
    expect(untouched.edits()).toEqual([]);
    const same = untouched.document();
    if (!same?.ok) throw new Error(JSON.stringify(same));
    expect(await documentHash(same.document)).toBe(await documentHash(document));
    expect(toDocument(untouched.declaration() as never).document.kinds["supplier"]!.fields).toMatchObject({ code: { unique: true }, sku: { unique: { asWritten: true } }, population: { cites: "source" } });

    const studio = createStudio(app);
    studio.store.apply({ name: "set-unique", args: { id: "field:supplier.title", unique: true } } as never);
    studio.store.apply({ name: "set-unique", args: { id: "field:supplier.sku", unique: false } } as never);
    studio.store.apply({ name: "set-cites", args: { id: "field:supplier.note", cites: "source" } } as never);
    studio.store.apply({ name: "set-cites", args: { id: "field:supplier.population" } } as never);
    expect(() => studio.store.apply({ name: "set-cites", args: { id: "field:supplier.note", cites: "note" } } as never)).toThrow(/cannot cite itself/);
    expect(() => studio.store.apply({ name: "set-cites", args: { id: "field:supplier.note", cites: "nowhere" } } as never)).toThrow(/no field or relation "nowhere"/);
    const edits = [
      { op: "set-unique", kind: "supplier", field: "sku", unique: null },
      { op: "set-unique", kind: "supplier", field: "title", unique: true },
      { op: "set-cites", kind: "supplier", field: "note", cites: "source" },
      { op: "set-cites", kind: "supplier", field: "population", cites: null },
    ];
    expect([...studio.edits()].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))).toEqual([...edits].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))));
    const outcome = studio.document();
    if (!outcome?.ok) throw new Error(JSON.stringify(outcome));
    const direct = editDocument(document, edits as never);
    if (!direct.ok) throw new Error(JSON.stringify(direct.findings));
    expect(await documentHash(outcome.document)).toBe(await documentHash(direct.document));
    const fields = outcome.document.kinds["supplier"]!.fields;
    expect(fields["title"]).toMatchObject({ unique: true });
    expect(fields["sku"]).not.toHaveProperty("unique");
    expect(fields["note"]).toMatchObject({ cites: "source" });
    expect(fields["population"]).not.toHaveProperty("cites");
  });

  it("a field retyped away from one value in a document is let go of `unique` before the retype", () => {
    const studio = createStudio(compiled());
    studio.store.apply({ name: "retype-field", args: { id: "field:supplier.code", type: "list" } } as never);
    expect(studio.edits()).toEqual([
      { op: "set-unique", kind: "supplier", field: "code", unique: null },
      { op: "retype-field", kind: "supplier", field: "code", type: "list" },
    ]);
    const outcome = studio.document();
    if (!outcome?.ok) throw new Error(JSON.stringify(outcome));
    expect(outcome.document.kinds["supplier"]!.fields["code"]).not.toHaveProperty("unique");
  });

  it("a cited-by field renamed or taken out takes its citation with it", () => {
    const renamed = createStudio(suppliers);
    renamed.store.apply({ name: "rename-field", args: { id: "field:supplier.source", to: "origin" } } as never);
    expect(citedFieldsOf(renamed.declaration().schema, "supplier")).toEqual({ population: "origin" });
    const removed = createStudio(suppliers);
    removed.store.apply({ name: "remove-field", args: { id: "field:supplier.source" } } as never);
    expect(citedFieldsOf(removed.declaration().schema, "supplier")).toEqual({});
  });

  it("in a document, a citation that follows the field it names is the rename's or the removal's, never a set-cites of its own", async () => {
    const renamed = createStudio(compiled());
    renamed.store.apply({ name: "rename-field", args: { id: "field:supplier.source", to: "origin" } } as never);
    expect(renamed.edits().filter((edit) => edit.op === "set-cites")).toEqual([]);
    const outcome = renamed.document();
    if (!outcome?.ok) throw new Error(JSON.stringify(outcome));
    expect(outcome.document.kinds["supplier"]!.fields["population"]).toMatchObject({ cites: "origin" });
    const removed = createStudio(compiled());
    removed.store.apply({ name: "remove-field", args: { id: "field:supplier.source" } } as never);
    expect(removed.edits().filter((edit) => edit.op === "set-cites")).toEqual([]);
    const gone = removed.document();
    if (!gone?.ok) throw new Error(JSON.stringify(gone));
    expect(gone.document.kinds["supplier"]!.fields["population"]).not.toHaveProperty("cites");
  });

  it("carries a field held within a relation through the graph, TypeScript and a document, and refuses to remove the relation first", () => {
    const team = defineNode("team", { fields: z.object({ label: z.string() }), label: (node) => node.label });
    const ticket = defineNode("ticket", {
      fields: z.object({ label: z.string(), key: z.string() }),
      edges: { team: { to: ["team"] } },
      unique: { key: { within: "team" } },
      label: (node) => node.label,
    });
    const app = defineApp({ name: "tickets", schema: createSchema([team, ticket]), version: 1 });
    const seed = declarationToGraph(app);
    expect(seed.nodes.find((node) => node.id === "field:ticket.key")).toMatchObject({ unique: true, uniqueWithin: "team" });
    const back = graphToDeclaration(seed, { base: app, name: app.name }) as GraviewApp<AnySchema>;
    expect(uniqueOf(back, "ticket")).toEqual({ key: { within: "team" } });
    expect(migrationBetween(app, back)).toBeNull();
    expect(declarationFiles(seed, { base: app }).map((file) => file.contents).join("\n")).toContain('unique: { key: { within: "team" } },');

    const studio = createStudio(app);
    studio.store.apply({ name: "set-unique", args: { id: "field:ticket.label", unique: true, within: "team" } } as never);
    expect(uniqueOf(studio.declaration(), "ticket")).toEqual({ key: { within: "team" }, label: { within: "team" } });
    expect(() => studio.store.apply({ name: "remove-edge", args: { id: "edge:ticket.team" } } as never)).toThrow(/held unique within team/);
  });
});
