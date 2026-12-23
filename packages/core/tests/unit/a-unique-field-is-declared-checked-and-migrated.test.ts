import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineApp } from "../../src/app.js";
import { checkApp } from "../../src/cli/check.js";
import { compileDocument } from "../../src/check.js";
import { editDocument, readDocument, toDocument } from "../../src/document/index.js";
import { planMigration } from "../../src/document/migrate.js";
import { defineNode } from "../../src/schema/define-node.js";
import { createSchema } from "../../src/schema/schema.js";

/*
 * `unique` AS A DECLARATION SAYS IT (docs/larger-apps.md, D10, D11, P2.4,
 * P2.5): on a kind in TypeScript and on a field in a document, read back
 * the same either way; the checker refuses one it cannot hold; an edit
 * turns it on and off; and a change that makes a field unique over records
 * that already share a value says so, near duplicates included.
 */

const vendors = {
  format: "graview-document",
  formatVersion: 2,
  name: "Vendors",
  kinds: {
    vendor: {
      label: "{name}",
      fields: { name: { type: "string", required: true }, code: { type: "string" }, tags: { type: "list", of: "string" } },
    },
  },
} as const;

const document = () => readDocument(structuredClone(vendors)).document!;

/** The document an edit leaves, or a failed test saying why there is none. */
function edited(...args: Parameters<typeof editDocument>) {
  const outcome = editDocument(...args);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.findings));
  return outcome.document;
}

describe("a unique field is declared, checked and migrated", () => {
  it("a document's field says unique, and a TypeScript kind reads it back", () => {
    const changed = edited(document(), [
      { op: "set-unique", kind: "vendor", field: "name", unique: true },
      { op: "set-unique", kind: "vendor", field: "code", unique: { asWritten: true } },
    ]);
    const compiled = compileDocument(changed);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const definition = compiled.app.schema.tryDefinition("vendor") as { unique?: unknown };
    expect(definition.unique).toEqual({ name: true, code: { asWritten: true } });
    const back = toDocument(compiled.app).document!;
    expect(back.kinds["vendor"]!.fields["name"]!.unique).toBe(true);
    expect(back.kinds["vendor"]!.fields["code"]!.unique).toEqual({ asWritten: true });
    const off = edited(changed, [{ op: "set-unique", kind: "vendor", field: "code", unique: null }]);
    expect(off.kinds["vendor"]!.fields["code"]!.unique).toBeUndefined();
  });

  it("only a field of one text, number or date may be unique", () => {
    const refused = editDocument(document(), [{ op: "set-unique", kind: "vendor", field: "tags", unique: true }]);
    expect(refused.ok).toBe(false);
    expect(readDocument({ ...structuredClone(vendors), kinds: { vendor: { ...vendors.kinds.vendor, fields: { ...vendors.kinds.vendor.fields, tags: { type: "list", of: "string", unique: true } } } } }).document).toBeUndefined();
  });

  it("the checker refuses a unique it cannot hold, in a TypeScript declaration", () => {
    const vendor = defineNode("vendor", {
      fields: z.object({ name: z.string(), tags: z.array(z.string()).optional() }),
      unique: { name: true, tags: true, nowhere: { asWritten: true } } as never,
    });
    const codes = checkApp(defineApp({ name: "Vendors", schema: createSchema([vendor] as const) }))
      .findings.filter((one) => one.code.startsWith("unique-"))
      .map((one) => [one.code, one.where]);
    expect(codes.sort()).toEqual([
      ["unique-not-one-value", 'defineNode("vendor").unique.tags'],
      ["unique-unknown-field", 'defineNode("vendor").unique.nowhere'],
    ]);
  });

  it("a change that makes a field unique says which records already share it, near duplicates included, and keeps them", () => {
    const before = document();
    const after = edited(before, [{ op: "set-unique", kind: "vendor", field: "name", unique: true }]);
    const graph = {
      nodes: [
        { id: "a", kind: "vendor", name: "Acme" },
        { id: "b", kind: "vendor", name: "acme " },
        { id: "c", kind: "vendor", name: "Unit A-1" },
        { id: "d", kind: "vendor", name: "Unit A-01" },
        { id: "e", kind: "vendor", name: "ACME", $archived: true },
      ],
      edges: [],
    };
    const plan = planMigration(before, after, graph);
    expect(plan.shared).toEqual([{ kind: "vendor", field: "name", asWritten: false, ids: ["a", "b"] }]);
    expect(plan.primitives).toEqual([]);
    expect(plan.words.join(" ")).toContain("2 vendor records share their name with another");
    // Already unique as before: nothing new to say.
    expect(planMigration(after, after, graph).shared).toEqual([]);
  });

  it("a retype of a field already unique says the groups it makes, and not those that stood before", () => {
    const before = edited(document(), [{ op: "set-unique", kind: "vendor", field: "code", unique: true }]);
    const after = structuredClone(before);
    (after.kinds.vendor!.fields as Record<string, unknown>)["code"] = { type: "number", unique: true };
    const graph = {
      nodes: [
        { id: "a", kind: "vendor", name: "A", code: "5" },
        { id: "b", kind: "vendor", name: "B", code: "5.0" },
        { id: "c", kind: "vendor", name: "C", code: "7" },
        { id: "d", kind: "vendor", name: "D", code: "7" },
        { id: "e", kind: "vendor", name: "E", code: "9" },
      ],
      edges: [],
    };
    const plan = planMigration(before, after, graph);
    // "5" and "5.0" come to one number; the two "7"s shared it already, a finding before the change.
    expect(plan.shared).toEqual([{ kind: "vendor", field: "code", asWritten: false, ids: ["a", "b"] }]);
    expect(plan.words.join(" ")).toContain("2 vendor records would come to share their code with another (1 value), as the change converts or brings them together: they are kept, and the code is still unique");
  });

  it("records brought back into a unique field's kind say the groups they make", () => {
    const before = edited(document(), [{ op: "set-unique", kind: "vendor", field: "name", unique: true }]);
    const after = edited(before, [{ op: "set-archives", kind: "vendor", archives: false }]);
    const graph = {
      nodes: [
        { id: "a", kind: "vendor", name: "Acme" },
        { id: "b", kind: "vendor", name: "ACME", $archived: true },
        { id: "c", kind: "vendor", name: "Bloom" },
      ],
      edges: [],
    };
    const plan = planMigration(before, after, graph);
    expect(plan.counts.broughtBack).toBe(1);
    expect(plan.shared).toEqual([{ kind: "vendor", field: "name", asWritten: false, ids: ["a", "b"] }]);
  });
});
