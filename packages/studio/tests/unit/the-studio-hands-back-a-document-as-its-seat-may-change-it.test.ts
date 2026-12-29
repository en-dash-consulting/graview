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
  acts: { finish: { title: "Finish", on: "task", sets: { notes: "done" } } },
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
