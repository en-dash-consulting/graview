import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyPatch, diffDocuments, editDocument, readDocument } from "../../src/document/index.js";
import { compileDocument } from "../../src/check.js";
import type { GraviewDocument } from "../../src/document/schema.js";

/*
 * A VISITORS' FORM HAS EDITS OF ITS OWN (Graview HQ
 * feature:f-visitor-form-has-its-own-edit): `set-form` adds or replaces one
 * by its name and `remove-form` takes it away, each saying what it did; and
 * the preview of a change says the same sentence of a form however the
 * change was made, a JSON patch on `forms` included.
 */

const rsvp = readDocument(JSON.parse(readFileSync(new URL("./fixtures/rsvp.gdd.json", import.meta.url), "utf8"))).document!;
const without = (() => {
  const doc = structuredClone(rsvp) as GraviewDocument & { forms?: unknown };
  delete doc.forms;
  return doc as GraviewDocument;
})();
const FORM = { act: "add-guest", title: "RSVP", fields: ["name", "email", "coming", "note"], say: "Thank you." };
const said = (outcome: ReturnType<typeof editDocument>) => {
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.findings));
  return outcome;
};

describe("set-form and remove-form", () => {
  it("adds a form, says so, and the app it leaves compiles", () => {
    const out = said(editDocument(without, [{ op: "set-form", name: "rsvp", form: FORM }]));
    expect(out.said).toEqual(["A new form for visitors, “RSVP”: whoever has its link may answer it, and each answer runs “Answer the invitation”."]);
    expect(out.document.forms?.["rsvp"]).toEqual(FORM);
    expect(compileDocument(out.document).ok).toBe(true);
  });

  it("replaces a form whole, and says what changed", () => {
    const out = said(editDocument(rsvp, [{ op: "set-form", name: "rsvp", form: { ...FORM, fields: ["name", "coming"] } }]));
    expect(out.said).toEqual(["The form for visitors “RSVP” asks for other fields now."]);
    expect(out.document.forms?.["rsvp"]?.fields).toEqual(["name", "coming"]);
  });

  it("removes a form, and its link takes no answers", () => {
    const out = said(editDocument(rsvp, [{ op: "remove-form", name: "rsvp" }]));
    expect(out.said).toEqual(["The form for visitors “RSVP” is removed: its link no longer takes answers."]);
    expect(out.document.forms).toBeUndefined();
  });

  it("refuses a form of the wrong shape at its path, and one there is none of", () => {
    const shaped = editDocument(without, [{ op: "set-form", name: "rsvp", form: { title: "RSVP" } }]);
    expect(shaped.ok).toBe(false);
    if (!shaped.ok) expect(shaped.findings[0]!.path).toBe("edits.0.form.act");
    const gone = editDocument(rsvp, [{ op: "remove-form", name: "join" }]);
    expect(gone.ok).toBe(false);
    if (!gone.ok) expect(gone.findings[0]!.message).toContain('the forms are "rsvp"');
  });
});

describe("the preview says a form however it was changed", () => {
  it("says the sentence the edit says, of the edit and of a JSON patch alike", () => {
    for (const [edit, patch] of [
      [{ op: "set-form", name: "rsvp", form: FORM }, [{ op: "add", path: "/forms", value: { rsvp: FORM } }]],
    ] as const) {
      const edited = said(editDocument(without, [edit]));
      const patched = applyPatch(without, patch as never) as GraviewDocument;
      expect(diffDocuments(without, edited.document).sentences).toEqual(edited.said);
      expect(diffDocuments(without, patched).sentences).toEqual(edited.said);
    }
    const changed = said(editDocument(rsvp, [{ op: "set-form", name: "rsvp", form: { ...rsvp.forms!["rsvp"]!, act: "add-table" } }]));
    expect(diffDocuments(rsvp, changed.document).sentences).toEqual(changed.said);
    expect(changed.said).toEqual(["The form for visitors “RSVP” now runs “Add a table”, where it ran “Answer the invitation”."]);
    const removed = applyPatch(rsvp, [{ op: "remove", path: "/forms/rsvp" }]) as GraviewDocument;
    expect(diffDocuments(rsvp, removed).sentences).toEqual(said(editDocument(rsvp, [{ op: "remove-form", name: "rsvp" }])).said);
  });
});

describe("a grant or a sight to everybody written as a list", () => {
  it("reads roles: [\"*\"] as \"*\", the everybody the checker says", () => {
    const listed = structuredClone(rsvp) as unknown as { policy: { grants: { roles: unknown }[]; sees: { roles: unknown }[] } };
    listed.policy.grants.push({ roles: ["*"], mutations: ["add-guest"] } as never);
    listed.policy.sees.push({ roles: ["*"], kinds: ["table"] } as never);
    const read = readDocument(listed);
    expect(read.findings.filter((finding) => finding.severity === "error")).toEqual([]);
    expect(read.document!.policy!.grants.at(-1)!.roles).toBe("*");
    expect(read.document!.policy!.sees!.at(-1)!.roles).toBe("*");
    expect(compileDocument(listed as never).ok).toBe(true);
  });
});
