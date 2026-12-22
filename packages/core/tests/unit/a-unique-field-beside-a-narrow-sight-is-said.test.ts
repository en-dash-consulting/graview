import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineApp } from "../../src/app.js";
import { checkApp } from "../../src/cli/check.js";
import { compileDocument } from "../../src/check.js";
import { editDocument, readDocument, toDocument } from "../../src/document/index.js";
import { planMigration } from "../../src/document/migrate.js";
import { defineNode } from "../../src/schema/define-node.js";
import { createSchema } from "../../src/schema/schema.js";
import { uniqueFieldsOf } from "../../src/unique.js";

/*
 * A FIELD HELD UNIQUE ACROSS THE APP, WRITTEN BY A SEAT THAT SEES ONLY PART
 * OF IT (`unique-beside-a-narrow-sight`): a refusal tells the writer the
 * value is taken, so the checker says which roles may write it while
 * seeing only some records or not the field, and the author chooses
 * `within: "sight"`, `within: "app"`, or who may write it.
 */

type Sees = readonly Record<string, unknown>[];

function suppliers(options: { readonly unique?: unknown; readonly sees?: Sees; readonly grants?: readonly Record<string, unknown>[] } = {}) {
  return {
    format: "graview-document",
    formatVersion: 2,
    name: "Suppliers",
    kinds: {
      supplier: {
        noun: "supplier",
        plural: "suppliers",
        label: "{name}",
        fields: {
          name: { type: "string", required: true },
          code: { type: "string", ...(options.unique === false ? {} : { unique: options.unique ?? true }) },
          region: { type: "enum", options: ["north", "south"], default: "north", required: true },
        },
      },
    },
    acts: { "add-supplier": { title: "Add a supplier", creates: "supplier" } },
    roles: ["admin", "member", "maker", "reader"],
    policy: {
      grants: options.grants ?? [{ roles: ["admin", "member", "maker"], mutations: "*" }],
      ...(options.sees ? { sees: options.sees } : {}),
    },
  };
}

const NARROW: Sees = [
  { roles: ["admin"], kinds: ["supplier"] },
  { roles: ["member"], kinds: ["supplier"], where: { field: "region", is: ["north"] } },
  { roles: ["maker"], kinds: ["supplier"], own: true },
  { roles: ["reader"], kinds: ["supplier"], own: true },
];

/** The `unique-beside-a-narrow-sight` findings a document's app is given. */
function said(document: object) {
  const compiled = compileDocument(document);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return checkApp(compiled.app).findings.filter((one) => one.code === "unique-beside-a-narrow-sight");
}

describe("a unique field beside a narrow sight is said", () => {
  it("names each role that may write it while seeing only some records, as a warning", () => {
    const found = said(suppliers({ sees: NARROW }));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ severity: "warning", where: 'defineNode("supplier").unique.code' });
    expect(found[0]!.message).toContain('"maker", "member"');
    expect(found[0]!.message).not.toMatch(/"admin"|"reader"/);
    expect(found[0]!.message).toContain("A refusal tells whoever wrote a value that it is taken; say where it is held.");
    expect(found[0]!.fix).toContain('{ code: { within: "sight" } }');
    expect(found[0]!.fix).toContain('{ code: { within: "app" } }');
  });

  it("is not said where the field says within sight or within the app", () => {
    expect(said(suppliers({ sees: NARROW, unique: { within: "sight" } }))).toEqual([]);
    expect(said(suppliers({ sees: NARROW, unique: { within: "app" } }))).toEqual([]);
  });

  it("is not said where every role that may write it sees every record", () => {
    expect(said(suppliers({ sees: NARROW, grants: [{ roles: ["admin"], mutations: "*" }] }))).toEqual([]);
    expect(said(suppliers())).toEqual([]);
  });

  it("is said of a seat with no role that a grant to everyone lets make the kind", () => {
    const found = said(suppliers({ sees: [{ roles: ["admin"], kinds: ["supplier"] }], grants: [{ roles: "*", mutations: ["add-supplier"] }] }));
    expect(found).toHaveLength(1);
    expect(found[0]!.message).toContain("a seat with no role");
  });

  it("is said of a role that may only set the field, and not of one that may only set it aside", () => {
    const only = (mutations: readonly string[]) => said(suppliers({ sees: NARROW, grants: [{ roles: ["admin"], mutations: "*" }, { roles: ["member"], mutations }] }));
    expect(only(["edit-supplier"]).map((one) => one.message)).toEqual([expect.stringContaining('and "member" may write it')]);
    expect(only(["archive-supplier"])).toEqual([]);
  });

  it("is said of a role that sees every record but not the field", () => {
    const found = said(suppliers({ sees: [{ roles: ["admin"], kinds: ["supplier"] }, { roles: ["member"], kinds: ["supplier"], hide: ["code"] }], grants: [{ roles: ["admin", "member"], mutations: "*" }] }));
    expect(found.map((one) => one.message)).toEqual([expect.stringContaining('and "member" may write it')]);
  });

  it("keeps as written in the choices it offers", () => {
    const found = said(suppliers({ sees: NARROW, unique: { asWritten: true } }));
    expect(found[0]!.fix).toContain('{ code: { asWritten: true, within: "sight" } }');
  });

  it("a TypeScript kind says within alike, and the checker refuses a within it cannot read", () => {
    const vendor = defineNode("vendor", {
      fields: z.object({ name: z.string(), code: z.string().optional(), sku: z.string().optional() }),
      unique: { name: { within: "sight" }, code: { asWritten: true, within: "app" }, sku: { within: "elsewhere" } } as never,
    });
    expect(uniqueFieldsOf(vendor as never)).toEqual([
      { field: "code", asWritten: true, within: "app" },
      { field: "name", asWritten: false, within: "sight" },
    ]);
    const codes = checkApp(defineApp({ name: "Vendors", schema: createSchema([vendor] as const) }))
      .findings.filter((one) => one.code.startsWith("unique-"))
      .map((one) => [one.code, one.where]);
    expect(codes).toEqual([["unique-shape", 'defineNode("vendor").unique.sku']]);
  });

  it("a document's within is read, edited and written back", () => {
    const document = readDocument(suppliers({ sees: NARROW })).document!;
    const outcome = editDocument(document, [{ op: "set-unique", kind: "supplier", field: "code", unique: { asWritten: true, within: "sight" } }]);
    if (!outcome.ok) throw new Error(JSON.stringify(outcome.findings));
    expect(outcome.document.kinds["supplier"]!.fields["code"]!.unique).toEqual({ asWritten: true, within: "sight" });
    expect(outcome.said.join(" ")).toContain("another supplier its writer sees");
    const compiled = compileDocument(outcome.document);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    expect((compiled.app.schema.tryDefinition("supplier") as { unique?: unknown }).unique).toEqual({ code: { asWritten: true, within: "sight" } });
    expect(toDocument(compiled.app).document!.kinds["supplier"]!.fields["code"]!.unique).toEqual({ asWritten: true, within: "sight" });
    const across = editDocument(outcome.document, [{ op: "set-unique", kind: "supplier", field: "code", unique: { within: "app" } }]);
    if (!across.ok) throw new Error(JSON.stringify(across.findings));
    expect(across.document.kinds["supplier"]!.fields["code"]!.unique).toEqual({ within: "app" });
    expect(readDocument({ ...suppliers(), kinds: { supplier: { ...suppliers().kinds.supplier, fields: { ...suppliers().kinds.supplier.fields, code: { type: "string", unique: { within: "everywhere" } } } } } }).document).toBeUndefined();
  });

  it("a field held within sight shares values with no finding, and one then held across the app says them", () => {
    const within = readDocument(suppliers({ unique: { within: "sight" } })).document!;
    const across = readDocument(suppliers({ unique: { within: "app" } })).document!;
    const graph = {
      nodes: [
        { id: "a", kind: "supplier", name: "A", code: "X-1", region: "north" },
        { id: "b", kind: "supplier", name: "B", code: "x-1", region: "south" },
      ],
      edges: [],
    };
    expect(planMigration(readDocument(suppliers({ unique: false })).document!, within, graph).shared).toEqual([]);
    expect(planMigration(within, across, graph).shared).toEqual([{ kind: "supplier", field: "code", asWritten: false, ids: ["a", "b"] }]);
    expect(planMigration(across, across, graph).shared).toEqual([]);
  });
});
