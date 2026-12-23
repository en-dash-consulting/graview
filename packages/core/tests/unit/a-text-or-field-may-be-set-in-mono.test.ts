import { describe, expect, it } from "vitest";
import { blockContextFor, compileBlocks, resolveBlocks } from "../../src/blocks.js";
import { compileDocument } from "../../src/check.js";
import { createSchema, defineNode, Store, z, type AnySchema } from "../../src/index.js";

/**
 * A TEXT OR A FIELD MAY BE SET IN MONO (feature:f-designed-apps-next-pass).
 * A document names a mono face (`brand.typography.mono`), and only a code
 * field reached it: a version, a path or a command in a row fell back to the
 * body face. `"mono": true` on a text or a field block says it; `graview
 * check` takes true or false and nothing else. A field block also says
 * whether it wrote its own label (`labeled`), which a row says and a field's
 * own name it leaves to its column.
 */
const pkg = defineNode("pkg", { fields: z.object({ name: z.string(), pinned: z.string(), released: z.string().optional() }), plural: "Packages" });
const schema = createSchema([pkg]) as unknown as AnySchema;
const node = { id: "pkg:zod", kind: "pkg", name: "zod", pinned: "3.22.4", released: "2025-03-03" };
const store = new Store<AnySchema>({ schema, snapshot: { nodes: [node], edges: [] } as never });
const resolved = (blocks: readonly unknown[]) => resolveBlocks(compileBlocks(blocks as never), blockContextFor(store, null, node, { slot: "row" }));

const documentWith = (row: readonly unknown[]) => ({
  format: "graview-document",
  formatVersion: 1,
  name: "Deps",
  kinds: { pkg: { noun: "package", plural: "packages", fields: { name: { type: "string", required: true }, pinned: { type: "string" } } } },
  views: { pkg: { row: row } },
});
const codes = (row: readonly unknown[]) => compileDocument(documentWith(row)).findings.filter((finding) => finding.severity === "error").map((finding) => finding.code);

describe("a block set in mono", () => {
  it("is said so once worked out, for a text and a field", () => {
    const [text, field, plain] = resolved([{ text: "{pinned}", mono: true }, { field: "pinned", mono: true }, { text: "{name}" }]);
    expect(text).toMatchObject({ t: "text", text: "3.22.4", mono: true });
    expect(field).toMatchObject({ t: "field", text: "3.22.4", mono: true });
    expect((plain as { mono?: true }).mono).toBeUndefined();
  });

  it("is checked: true or false, on a text or a field, and nothing else", () => {
    expect(codes([{ title: "{name}" }, { text: "{pinned}", mono: true }, { field: "pinned", mono: false }])).toEqual([]);
    expect(codes([{ title: "{name}" }, { text: "{pinned}", mono: "yes" }])).toContain("view-mono");
    expect(codes([{ title: "{name}" }, { badge: "{pinned}", mono: true }])).toContain("unknown-key");
  });
});

describe("a field block's label", () => {
  it("is said to be its own where the block wrote it, and the field's name otherwise", () => {
    const [own, named] = resolved([{ field: "pinned", label: "Pinned" }, { field: "pinned" }]);
    expect(own).toMatchObject({ label: "Pinned", labeled: true });
    expect((named as { labeled?: true }).labeled).toBeUndefined();
    expect((named as { label: string }).label).toMatch(/pinned/i);
  });
});
