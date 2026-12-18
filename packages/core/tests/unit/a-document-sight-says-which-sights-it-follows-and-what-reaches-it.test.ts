import { describe, expect, it } from "vitest";
import { checkApp, compileDocument } from "../../src/check.js";
import { editDocument, type GraviewDocument } from "../../src/document/index.js";
import { DocumentSpec } from "../../src/document/schema.js";

/**
 * A DOCUMENT'S SIGHT SAYS WHICH SIGHTS IT FOLLOWS, AND WHAT REACHES IT
 * (Graview HQ feature:f-sights-say-a-control-plane). `follows` may name the
 * sights the record it follows must be seen by, and `reachedFrom` shows a
 * record while some record of another kind that names it is seen. A
 * document says both, an edit adds them and says them in words, and
 * `graview check` and the edit refuse what names no sight, a sight of
 * another kind, a relation that is not there or a kind reached from itself
 * — each with the edit that fixes it — and note a bare `follows` that
 * inherits every way its record is seen.
 */
const base: GraviewDocument = {
  format: "graview-document",
  formatVersion: 2,
  name: "Support desk",
  kinds: {
    workspace: { noun: "workspace", plural: "workspaces", label: "{title}", fields: { title: { type: "string", required: true }, open: { type: "boolean" }, public: { type: "boolean" } } },
    app: { noun: "app", plural: "apps", label: "{title}", fields: { title: { type: "string", required: true }, status: { type: "enum", options: ["live", "deleted"] } }, edges: { inWorkspace: { to: ["workspace"], cardinality: "one" } } },
    "support-grant": {
      noun: "support grant",
      plural: "support grants",
      label: "{title}",
      fields: { title: { type: "string", required: true }, expiresAt: { type: "datetime" }, revokedAt: { type: "datetime" } },
      edges: { supportFor: { to: ["app"], cardinality: "one" } },
    },
  },
  roles: ["person", "support"],
  policy: {
    grants: [{ roles: "*", mutations: "*" }],
    sees: [
      { name: "workspace-members", roles: ["person"], kinds: ["workspace"], where: { field: "open", is: [true] } },
      { name: "public-page", roles: "*", kinds: ["workspace"], where: { field: "public", is: [true] } },
      { name: "live-support", roles: ["support"], kinds: ["support-grant"], where: [{ field: "revokedAt", empty: true }, { field: "expiresAt", after: "now" }] },
    ],
  },
} as unknown as GraviewDocument;

const FOLLOWS_BY = { roles: ["person"], kinds: ["app"], follows: { relation: "inWorkspace", seenBy: ["workspace-members"] } };
const REACHED = { roles: ["support"], kinds: ["app"], reachedFrom: { kind: "support-grant", relation: "supportFor", seenBy: ["live-support"] }, unless: { field: "status", is: ["deleted"] } };

const withSights = (...sights: object[]) => ({ ...base, policy: { ...base.policy!, sees: [...base.policy!.sees!, ...sights] } }) as unknown as GraviewDocument;
const checked = (document: GraviewDocument) => {
  const compiled = compileDocument(document);
  return compiled.ok ? [...compiled.findings, ...checkApp(compiled.app).findings] : compiled.findings;
};
const refused = (sight: object) => {
  const edited = editDocument(base, [{ op: "add-sight", ...sight }]);
  return edited.ok ? [] : edited.findings;
};
const codes = (findings: readonly { readonly code: string }[]) => findings.map((finding) => finding.code.replace(/^check:/, ""));

describe("a document's sight says which sights it follows, and what reaches it", () => {
  it("is said by a document, and compiled into the policy the store judges by", () => {
    const document = withSights(FOLLOWS_BY, REACHED);
    expect(DocumentSpec.safeParse(document).success).toBe(true);
    const compiled = compileDocument(document);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;
    expect(compiled.app.policy?.sees).toContainEqual(expect.objectContaining({ kinds: ["app"], follows: { relation: "inWorkspace", seenBy: ["workspace-members"] } }));
    expect(compiled.app.policy?.sees).toContainEqual(expect.objectContaining({ kinds: ["app"], reachedFrom: { kind: "support-grant", relation: "supportFor", seenBy: ["live-support"] } }));
    expect(checked(document).filter((finding) => finding.severity === "error")).toEqual([]);
  });

  it("is refused by the document's shape when it says neither a relation nor a sight's name", () => {
    expect(DocumentSpec.safeParse(withSights({ ...FOLLOWS_BY, follows: { relation: "inWorkspace", seenBy: [] } })).success).toBe(false);
    expect(DocumentSpec.safeParse(withSights({ ...FOLLOWS_BY, follows: { relation: "inWorkspace" } })).success).toBe(false);
    expect(DocumentSpec.safeParse(withSights({ ...REACHED, reachedFrom: { kind: "support-grant" } })).success).toBe(false);
    expect(DocumentSpec.safeParse(withSights({ ...REACHED, reachedFrom: { kind: "support-grant", relation: "supportFor", seenBy: ["Live Support"] } })).success).toBe(false);
  });

  it("is added by an edit and said in words", () => {
    const edited = editDocument(base, [
      { op: "add-sight", ...FOLLOWS_BY },
      { op: "add-sight", ...REACHED },
    ]);
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    const said = edited.said.join(" ");
    expect(said).toContain('A person sees apps, only while they see the workspace "inWorkspace" names, as "workspace-members" shows it.');
    expect(said).toContain('A support sees apps, not those whose status is "deleted", only those a support grant names by "supportFor" while they see it, as "live-support" shows it.');
    // And taken away by what it says.
    const taken = editDocument(edited.document, [{ op: "remove-sight", ...REACHED }]);
    expect(taken.ok && taken.document.policy?.sees?.some((sight) => sight.reachedFrom !== undefined)).toBe(false);
    const untaken = editDocument(edited.document, [{ op: "remove-sight", ...FOLLOWS_BY, follows: { relation: "inWorkspace", seenBy: ["public-page"] } }]);
    expect(untaken.ok).toBe(false);
  });

  it("keeps to a relation or a kind it reads when it is renamed, and refuses its removal until the sight changes", () => {
    const document = withSights(FOLLOWS_BY, REACHED);
    const renamed = editDocument(document, [
      { op: "rename-relation", kind: "app", relation: "inWorkspace", to: "workspaceOf" },
      { op: "rename-relation", kind: "support-grant", relation: "supportFor", to: "grantFor" },
      { op: "rename-kind", kind: "support-grant", to: "grant" },
    ]);
    expect(renamed.ok).toBe(true);
    if (renamed.ok) {
      expect(renamed.document.policy?.sees).toContainEqual(expect.objectContaining({ follows: { relation: "workspaceOf", seenBy: ["workspace-members"] } }));
      expect(renamed.document.policy?.sees).toContainEqual(expect.objectContaining({ reachedFrom: { kind: "grant", relation: "grantFor", seenBy: ["live-support"] } }));
      expect(compileDocument(renamed.document).ok).toBe(true);
    }
    for (const edit of [
      { op: "remove-relation", kind: "app", relation: "inWorkspace" },
      { op: "remove-relation", kind: "support-grant", relation: "supportFor" },
    ]) {
      const removed = editDocument(document, [edit]);
      expect(removed.ok, edit.relation).toBe(false);
      if (!removed.ok) expect(removed.findings[0]?.fix).toBe("change the policy's sight first");
    }
  });

  it("goes with the kind it is reached from, and never leaves the policy showing everything", () => {
    const removed = editDocument(withSights(REACHED), [{ op: "remove-kind", kind: "support-grant" }]);
    expect(removed.ok).toBe(true);
    if (removed.ok) expect(removed.document.policy?.sees?.some((sight) => sight.reachedFrom !== undefined)).toBe(false);
    const only = { ...base, policy: { grants: base.policy!.grants, sees: [REACHED] } } as unknown as GraviewDocument;
    const refusedToEmpty = editDocument(only, [{ op: "remove-kind", kind: "support-grant" }]);
    expect(refusedToEmpty.ok).toBe(false);
  });

  it("refuses a seenBy that names no sight, or a sight that shows another kind, and its fix clears it", () => {
    for (const findings of [
      checked(withSights({ ...FOLLOWS_BY, follows: { relation: "inWorkspace", seenBy: ["members"] } })),
      refused({ ...FOLLOWS_BY, follows: { relation: "inWorkspace", seenBy: ["members"] } }),
    ])
      expect(findings).toContainEqual(expect.objectContaining({ code: "sight-seen-by-unknown", message: expect.stringContaining('no sight is called "members"'), fix: expect.stringContaining('"workspace-members"') }));
    for (const findings of [checked(withSights({ ...REACHED, reachedFrom: { ...REACHED.reachedFrom, seenBy: ["workspace-members"] } })), refused({ ...REACHED, reachedFrom: { ...REACHED.reachedFrom, seenBy: ["workspace-members"] } })])
      expect(findings).toContainEqual(expect.objectContaining({ code: "sight-seen-by-wrong-kind", message: expect.stringContaining('"workspace-members" shows workspaces'), fix: expect.stringContaining('"live-support"') }));
    expect(codes(checked(withSights(FOLLOWS_BY, REACHED)))).not.toContain("sight-seen-by-unknown");
    expect(codes(checked(withSights(FOLLOWS_BY, REACHED)))).not.toContain("sight-seen-by-wrong-kind");
  });

  it("refuses a reachedFrom over a relation that is not there or does not name what it shows, or from its own kind", () => {
    const missing = { ...REACHED, reachedFrom: { kind: "support-grant", relation: "forApp" } };
    for (const findings of [checked(withSights(missing)), refused(missing)])
      expect(findings).toContainEqual(expect.objectContaining({ code: "sight-reached-from-no-relation", message: expect.stringContaining('support grants have no relation "forApp"'), fix: expect.stringContaining('"supportFor"') }));
    const elsewhere = { roles: ["support"], kinds: ["workspace"], reachedFrom: { kind: "support-grant", relation: "supportFor" } };
    expect(checked(withSights(elsewhere))).toContainEqual(expect.objectContaining({ code: "sight-reached-from-no-relation", message: expect.stringContaining('"supportFor" never names a workspace') }));
    const unknown = { ...REACHED, reachedFrom: { kind: "ticket", relation: "supportFor" } };
    expect(codes(checked(withSights(unknown)))).toContain("sight-reached-from-no-relation");
    const self = { roles: ["support"], kinds: ["support-grant"], reachedFrom: { kind: "support-grant", relation: "supportFor" } };
    for (const findings of [checked(withSights(self)), refused(self)]) expect(codes(findings)).toContain("sight-reached-from-self");
    expect(codes(checked(withSights(REACHED)))).not.toContain("sight-reached-from-no-relation");
  });

  it("notes a bare follows whose record the same roles see by sights that ask different things, and says which to name", () => {
    const bare = { roles: ["person"], kinds: ["app"], follows: "inWorkspace" };
    const noted = checked(withSights(bare)).find((finding) => finding.code.endsWith("follows-inherits-every-sight"));
    expect(noted).toMatchObject({ severity: "note", path: "policy.sees.3.follows" });
    expect(noted?.fix).toContain('{"follows": {"relation": "inWorkspace", "seenBy": ["workspace-members", "public-page"]}}');
    // A note rides along with the change, never refuses it.
    expect(editDocument(base, [{ op: "add-sight", ...bare }]).ok).toBe(true);
    expect(codes(checked(withSights(FOLLOWS_BY)))).not.toContain("follows-inherits-every-sight");
    // One way to see a workspace is nothing to inherit.
    const one = { ...base, policy: { ...base.policy!, sees: [base.policy!.sees![0]!, bare] } } as unknown as GraviewDocument;
    expect(codes(checked(one))).not.toContain("follows-inherits-every-sight");
  });

  it("warns where a role it shows could make the record that reaches it", () => {
    const findings = checked(withSights(REACHED));
    expect(findings).toContainEqual(expect.objectContaining({ code: "check:reached-from-self-granted" }));
    const locked = { ...withSights(REACHED), policy: { ...withSights(REACHED).policy!, grants: [{ roles: ["person"], mutations: "*" }] } } as unknown as GraviewDocument;
    expect(codes(checked(locked))).not.toContain("reached-from-self-granted");
  });

  it("refuses, in a policy declared in code, two sights of one name and a seenBy that names no sight", () => {
    const compiled = compileDocument(withSights(REACHED));
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;
    const sees = compiled.app.policy!.sees!;
    const twice = { ...compiled.app, policy: { ...compiled.app.policy!, sees: [...sees, { name: "live-support", roles: ["support"], kinds: ["support-grant"] }] } };
    expect(codes(checkApp(twice as never).findings)).toContain("sight-name-taken");
    const unknown = { ...compiled.app, policy: { ...compiled.app.policy!, sees: sees.map((one) => (one.reachedFrom ? { ...one, reachedFrom: { ...one.reachedFrom, seenBy: ["nobody"] } } : one)) } };
    expect(codes(checkApp(unknown as never).findings)).toContain("sight-seen-by-unknown");
    expect(codes(checkApp(compiled.app).findings)).not.toContain("sight-name-taken");
  });
});
