import { compileDocument } from "@graview/core/check";
import type { GraviewDocument } from "@graview/core/document";
import { describe, expect, it } from "vitest";
import { createStudio, documentAfter } from "../../src/index.js";

/**
 * THE STUDIO HANDS BACK A DOCUMENT AS ITS SEAT MAY CHANGE IT: opened for a
 * member (`by`), the document its changes make is held to what that seat
 * may change, as an edit by a seat is (`EditOptions.by`).
 */
const doc = {
  format: "graview-document",
  formatVersion: 2,
  name: "Desk",
  kinds: { task: { label: "{title}", fields: { title: { type: "string", required: true }, notes: { type: "text" } } } },
  acts: { finish: { title: "Finish", on: "task", sets: { notes: "done" } }, purge: { title: "Purge", on: "task", removes: true } },
  roles: ["owner", "editor"],
  policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: ["finish"] }], sees: [{ roles: ["owner", "editor"], kinds: ["task"] }] },
} as unknown as GraviewDocument;

const OWNER = { kind: "human" as const, id: "u:owner", roles: ["owner"] };
const EDITOR = { kind: "human" as const, id: "u:editor", roles: ["editor"] };

function studio(by?: typeof OWNER) {
  const compiled = compileDocument(doc);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return createStudio(compiled.app, { document: doc, ...(by ? { by } : {}) });
}

describe("the studio's document, for a seat", () => {
  it("is refused where the seat may not make the change, and taken from the owner", () => {
    for (const [by, ok] of [[EDITOR, false], [OWNER, true], [undefined, true]] as const) {
      const s = studio(by);
      s.store.apply({ name: "retype-field", args: { id: "field:task.notes", type: "string" } });
      expect(s.document()?.ok, String(by?.id)).toBe(ok);
      expect(s.apply().ok, String(by?.id)).toBe(ok);
      expect(s.check().errors === 0, String(by?.id)).toBe(ok);
    }
  });

  it("is held alike where a host applies the studio's edits itself", () => {
    const made = { edits: [{ op: "remove-field" as const, kind: "task", field: "notes" }], unsaid: [] };
    expect(documentAfter(doc, made as never, { by: EDITOR }).ok).toBe(false);
    expect(documentAfter(doc, made as never, { by: OWNER }).ok).toBe(true);
  });
});

describe("the studio's whole change, for a seat", () => {
  it("is refused with what it cannot say, and on an app declared in code", () => {
    const s = studio(EDITOR);
    s.store.apply({ name: "grant", args: { role: "role:editor", act: "act:purge" } });
    s.store.apply({ name: "add-role", args: { label: "helper" } });
    expect(s.check().errors).toBeGreaterThan(0);
    expect(s.apply().ok).toBe(false);
    const compiled = compileDocument(doc);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const coded = createStudio({ ...compiled.app }, { by: EDITOR });
    coded.store.apply({ name: "add-role", args: { label: "helper" } });
    expect(coded.apply().ok).toBe(false);
    const owned = createStudio({ ...compiled.app }, { by: OWNER });
    owned.store.apply({ name: "add-role", args: { label: "helper" } });
    expect(owned.apply().ok).toBe(true);
  });
});

describe("the studio's change, for a member of an app every member may change", () => {
  it("is the document's or none, never the studio's own reading", () => {
    const { policy: _policy, roles: _roles, ...open } = doc as unknown as Record<string, unknown>;
    const compiled = compileDocument(open);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const member = { kind: "human" as const, id: "u:m", roles: ["member"] };
    const s = createStudio(compiled.app, { document: open as unknown as GraviewDocument, by: member });
    s.store.apply({ name: "add-role", args: { label: "member" } });
    s.store.apply({ name: "grant", args: { role: "role:member", act: "act:finish" } });
    s.store.apply({ name: "add-sight", args: { kind: "declared:task", role: "role:member" } });
    expect(s.check().errors).toBeGreaterThan(0);
    expect(s.apply().ok).toBe(false);
  });
});
