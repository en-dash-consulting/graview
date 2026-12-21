import { describe, expect, it } from "vitest";
import { checkApp, compileDocument } from "../../src/check.js";
import { toDocument } from "../../src/document/to-document.js";
import { Store, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";

/**
 * Graview HQ feature:f-site-starter-and-site-mode. A site's words — its
 * headline, its about, its contact line — are records its design draws and
 * nobody makes from a form. A kind marked `content` has its derived edit
 * granted to the roles it names: no act of its own, and no warning that
 * nothing can change its fields.
 */
const site = (content?: unknown) => ({
  format: "graview-document",
  formatVersion: 2,
  name: "Harbor Homes",
  kinds: {
    copy: {
      noun: "block of copy",
      plural: "copy",
      label: "{name}",
      description: "A block of the site's words.",
      fields: { name: { type: "string", required: true }, heading: { type: "string" }, body: { type: "text" } },
      ...(content === undefined ? {} : { content }),
    },
    listing: {
      noun: "listing",
      label: "{name}",
      description: "A home for sale.",
      fields: { name: { type: "string", required: true }, price: { type: "number" } },
    },
  },
  acts: { "add-listing": { title: "Add a listing", description: "Put a home on the site.", creates: "listing" } },
  roles: ["owner", "visitor"],
  policy: { grants: [{ roles: ["owner"], mutations: ["add-listing"] }] },
});

function compiled(document: unknown): GraviewApp<AnySchema> {
  const made = compileDocument(document);
  if (!made.ok) throw new Error(made.findings.map((finding) => `${finding.path}: ${finding.message}`).join("\n"));
  return made.app;
}

const owner: Principal = { kind: "human", id: "owner", roles: ["owner"] };
const visitor: Principal = { kind: "visitor", id: "visitor", roles: ["visitor"] };

describe("a content kind", () => {
  it("without the mark, every field of its copy is a warning that nothing can change it", () => {
    const codes = checkApp(compiled(site())).findings.filter((finding) => finding.severity === "warning").map((finding) => finding.code);
    expect(codes.filter((code) => code === "field-without-writer")).toHaveLength(3);
  });

  it("marked content for a role, gets its edit with no warning from graview check", () => {
    const app = compiled(site({ editableBy: "owner" }));
    const warnings = checkApp(app).findings.filter((finding) => finding.severity !== "note");
    expect(warnings).toEqual([]);
  });

  it("lets the role it names change the copy, and nobody else", () => {
    const app = compiled(site({ editableBy: ["owner"] }));
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}) });
    store.graph.load({ nodes: [{ id: "hero", kind: "copy", name: "Hero", heading: "Homes by the harbor" }], edges: [] });
    expect(store.permits({ name: "edit-copy", args: { id: "hero", heading: "Homes on the water" } }, owner).ok).toBe(true);
    expect(store.permits({ name: "edit-copy", args: { id: "hero", heading: "Mine now" } }, visitor).ok).toBe(false);
    store.apply({ name: "edit-copy", args: { id: "hero", heading: "Homes on the water" } }, { author: owner });
    expect(store.graph.getNode("hero")?.["heading"]).toBe("Homes on the water");
  });

  it("is written back as the mark, never as the grant it folds in", () => {
    const { document } = toDocument(compiled(site({ editableBy: "owner" })));
    expect(document.kinds["copy"]?.content).toEqual({ editableBy: "owner" });
    expect(JSON.stringify(document.policy)).not.toContain("edit-copy");
  });

  it("naming a role the policy names nowhere, is said by graview check", () => {
    const codes = checkApp(compiled(site({ editableBy: "realtor" }))).findings.map((finding) => finding.code);
    expect(codes).toContain("content-role-unknown");
  });
});
