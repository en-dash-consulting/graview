import { describe, expect, it } from "vitest";
import { checkApp, compileDocument } from "../../src/check.js";
import type { GraviewDocument } from "../../src/document/index.js";

/**
 * A SIGHT MAY KEEP A REQUIRED FIELD THAT NO ACT OF ITS ROLE NEEDS (Graview
 * HQ feature:f-sights-say-a-control-plane). A public directory shows
 * visitors a workspace's name and slug, and never its billing contact,
 * which every workspace needs. `graview check` refused that sight
 * (`sight-hides-a-required-field`): such a record was not served at all.
 * Now it is served without the field, and the check names instead an act
 * the role may run that must set the field — it makes a workspace, or it
 * cannot run without a billing contact — since that act is refused every
 * time the role runs it (`sight-hides-a-required-field-an-act-needs`).
 */
const directory = (grants: readonly object[], sights: readonly object[] = []): GraviewDocument =>
  ({
    format: "graview-document",
    formatVersion: 2,
    name: "Directory",
    kinds: {
      workspace: {
        noun: "workspace",
        plural: "workspaces",
        label: "{name}",
        fields: { name: { type: "string", required: true }, slug: { type: "string", required: true }, billing: { type: "string", required: true }, note: { type: "string" } },
      },
    },
    acts: {
      "add-workspace": { title: "Add a workspace", creates: "workspace" },
      "set-billing": { title: "Set the billing contact", on: "workspace", writes: ["billing"] },
      "write-note": { title: "Write a note", on: "workspace", writes: ["note"] },
    },
    roles: ["member", "visitor"],
    policy: {
      grants: [{ roles: ["member"], mutations: "*" }, ...grants],
      sees: [{ roles: ["member"], kinds: ["workspace"] }, { roles: ["visitor"], kinds: ["workspace"], fields: ["name", "slug", "note"] }, ...sights],
    },
  }) as unknown as GraviewDocument;

/** What the check says of a sight, with the compile's own findings. */
function findings(document: GraviewDocument) {
  const compiled = compileDocument(document);
  const all = compiled.ok ? checkApp(compiled.app).findings : compiled.findings;
  return all.map((finding) => ({ ...finding, code: finding.code.replace(/^check:/, "") })).filter((finding) => finding.code.startsWith("sight-"));
}

describe("a sight that keeps a required field", () => {
  it("is no error by itself: a visitor who runs nothing is served the workspace without it", () => {
    expect(findings(directory([]))).toEqual([]);
    expect(findings(directory([{ roles: ["visitor"], mutations: ["write-note"] }]))).toEqual([]);
  });

  it("names an act the role may run that makes a record needing the field: an error, with the fix", () => {
    const said = findings(directory([{ roles: ["visitor"], mutations: ["add-workspace"] }]));
    expect(said).toEqual([
      expect.objectContaining({
        code: "sight-hides-a-required-field-an-act-needs",
        severity: "error",
        message: expect.stringMatching(/"visitor" may run "add-workspace", which must set workspace's "billing"/),
        fix: expect.stringContaining('Show "billing" to "visitor", take "add-workspace" from "visitor", or make "billing" optional on workspace'),
      }),
    ]);
  });

  it("names an act the role may run that cannot run without writing the field", () => {
    expect(findings(directory([{ roles: ["visitor"], mutations: ["set-billing"] }]))).toEqual([expect.objectContaining({ code: "sight-hides-a-required-field-an-act-needs", message: expect.stringContaining("\"set-billing\"") })]);
  });

  it("is cleared by each fix it suggests", () => {
    const grant = [{ roles: ["visitor"], mutations: ["add-workspace"] }];
    // Show the field to the role.
    expect(findings(directory(grant, [{ roles: ["visitor"], kinds: ["workspace"], fields: ["billing"] }]))).toEqual([]);
    // Take the act from the role.
    expect(findings(directory([]))).toEqual([]);
    // Make the field optional.
    const optional = directory(grant);
    (optional.kinds["workspace"]!.fields as Record<string, { required?: boolean }>)["billing"]!.required = false;
    expect(findings(optional)).toEqual([]);
  });

  it("is not raised where a sight of the role shows the field on some record: the role's own may be written", () => {
    expect(findings(directory([{ roles: ["visitor"], mutations: ["add-workspace"] }], [{ roles: ["visitor"], kinds: ["workspace"], own: true }]))).toEqual([]);
  });
});
