import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkApp, compileDocument } from "../../src/check.js";
import { editDocument, type GraviewDocument } from "../../src/document/index.js";
import { DocumentSpec } from "../../src/document/schema.js";

/**
 * A DOCUMENT'S SIGHT FOLLOWS WHAT A RECORD HOLDS (Graview HQ
 * feature:f-sight-follows-record-state). The runtime sight already reads a
 * record's field (`where`, `unless`), the record it names (`follows`) and
 * the seat it names (`mine`); a document says them too, an edit adds them
 * and says them in words, and `graview check` and the edit refuse one
 * that names what the kinds it shows do not have, with the edit that fixes it.
 */
const form = JSON.parse(readFileSync(new URL("../document/fixtures/exit-interview.gdd.json", import.meta.url), "utf8")) as GraviewDocument;

/** The form without its sights for editors: what an edit adds them to. */
const unsighted = { ...form, policy: { ...form.policy!, sees: form.policy!.sees!.slice(0, 2) } } as GraviewDocument;

/** What `graview check` says of a document: an error stops the compile, a warning rides along. */
const checked = (document: unknown) => {
  const compiled = compileDocument(document as GraviewDocument);
  return compiled.ok ? checkApp(compiled.app).findings : compiled.findings;
};
const withSight = (sight: object) => ({ ...unsighted, policy: { ...unsighted.policy!, sees: [...unsighted.policy!.sees!, sight] } });
const refused = (sight: object) => {
  const edited = editDocument(unsighted, [{ op: "add-sight", ...sight }]);
  return edited.ok ? [] : edited.findings;
};

describe("a document's sight that follows what a record holds", () => {
  it("is said by a document, and compiled into the policy the store judges by", () => {
    expect(DocumentSpec.safeParse(form).success).toBe(true);
    const compiled = compileDocument(form);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;
    expect(compiled.app.policy?.sees).toContainEqual(expect.objectContaining({ kinds: ["interview"], where: { field: "submitted", is: [true] }, owner: "bound" }));
    expect(compiled.app.policy?.sees).toContainEqual(expect.objectContaining({ kinds: ["answer"], follows: "forInterview" }));
    expect(checked(form).filter((finding) => finding.severity === "error")).toEqual([]);
  });

  it("is added by an edit and said in words", () => {
    const edited = editDocument(unsighted, [
      { op: "add-sight", roles: ["owner", "editor"], kinds: ["interview"], where: { field: "submitted", is: [true] }, owner: "bound" },
      { op: "add-sight", roles: ["owner", "editor"], kinds: ["answer"], follows: "forInterview", owner: "bound" },
      { op: "add-sight", roles: ["leaver"], kinds: ["interview"], unless: { field: "title", is: ["Draft"] }, mine: "leaver" },
    ]);
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    const said = edited.said.join(" ");
    expect(said).toContain("An owner or an editor sees interviews, only those whose submitted is true, the app's owner held to it too.");
    expect(said).toContain("An owner or an editor sees answers, only while they see the interview \"forInterview\" names, the app's owner held to it too.");
    expect(said).toContain("A leaver sees interviews, not those whose title is \"Draft\", only those whose \"leaver\" is their own person.");
    expect(edited.document.policy?.sees?.at(-1)).toEqual({ roles: ["leaver"], kinds: ["interview"], unless: { field: "title", is: ["Draft"] }, mine: "leaver" });
    // And taken away by what it says.
    const taken = editDocument(edited.document, [{ op: "remove-sight", roles: ["owner", "editor"], kinds: ["interview"], where: { field: "submitted", is: [true] }, owner: "bound" }]);
    expect(taken.ok && taken.document.policy?.sees?.some((sight) => sight.where !== undefined)).toBe(false);
  });

  it("keeps to a field or a relation it reads when it is renamed, and refuses its removal until the sight changes", () => {
    const renamed = editDocument(form, [
      { op: "rename-relation", kind: "answer", relation: "forInterview", to: "ofInterview" },
      { op: "rename-field", kind: "interview", field: "submitted", to: "sent" },
    ]);
    expect(renamed.ok).toBe(true);
    if (renamed.ok) {
      expect(renamed.document.policy?.sees).toContainEqual(expect.objectContaining({ kinds: ["answer"], follows: "ofInterview" }));
      expect(renamed.document.policy?.sees).toContainEqual(expect.objectContaining({ kinds: ["interview"], where: { field: "sent", is: [true] } }));
      expect(compileDocument(renamed.document).ok).toBe(true);
    }
    for (const edit of [{ op: "remove-relation", kind: "answer", relation: "forInterview" }, { op: "remove-field", kind: "interview", field: "submitted" }]) {
      const removed = editDocument(form, [edit]);
      expect(removed.ok, edit.op).toBe(false);
      if (!removed.ok) expect(removed.findings[0]?.fix).toBe("change the policy's sight first");
    }
  });

  it("refuses a where or an unless on a field the kinds it shows lack, or a value the field never holds", () => {
    for (const findings of [checked(withSight({ roles: ["editor"], kinds: ["interview"], where: { field: "submited", is: [true] } })), refused({ roles: ["editor"], kinds: ["interview"], where: { field: "submited", is: [true] } })]) {
      expect(findings).toContainEqual(expect.objectContaining({ code: "sight-field", message: expect.stringContaining('"submited" is not a field of interviews'), fix: expect.stringContaining('{"op": "add-field", "kind": "interview", "field": "submited", "type": "boolean"}') }));
    }
    // A sight over two kinds asks it of each: answers have no "submitted", so `unless` would keep none back.
    expect(refused({ roles: ["editor"], kinds: ["interview", "answer"], unless: { field: "submitted", is: [false] } })).toContainEqual(expect.objectContaining({ code: "sight-field", message: expect.stringContaining("it keeps no answer back") }));
    expect(refused({ roles: ["editor"], kinds: ["interview"], where: { field: "submitted", is: ["true"] } })).toContainEqual(
      expect.objectContaining({ code: "sight-field", message: expect.stringContaining('never holds "true"'), fix: expect.stringContaining('{"where": {"field": "submitted", "is": [true]}}') }),
    );
  });

  it("refuses a follows that is no relation of the kinds it shows to a kind of this app", () => {
    for (const findings of [checked(withSight({ roles: ["editor"], kinds: ["answer"], follows: "interview" })), refused({ roles: ["editor"], kinds: ["answer"], follows: "interview" })]) {
      expect(findings).toContainEqual(expect.objectContaining({ code: "sight-follows-no-relation", message: expect.stringContaining('answers have no relation "interview"'), fix: expect.stringContaining("forInterview") }));
    }
    // Interviews do not have it, so the sight would follow nothing for them.
    expect(refused({ roles: ["editor"], kinds: ["answer", "interview"], follows: "forInterview" }).map((finding) => finding.code)).toEqual(["sight-follows-no-relation"]);
  });

  it("refuses a mine that is no relation to the people", () => {
    for (const findings of [checked(withSight({ roles: ["leaver"], kinds: ["answer"], mine: "forInterview" })), refused({ roles: ["leaver"], kinds: ["answer"], mine: "forInterview" })]) {
      expect(findings).toContainEqual(
        expect.objectContaining({ code: "sight-mine-misses-people", message: expect.stringContaining('"forInterview" never names a person'), fix: expect.stringContaining('{"op": "add-relation", "kind": "answer", "relation": "<a new name>", "to": "person", "cardinality": "one"}') }),
      );
    }
    expect(refused({ roles: ["leaver"], kinds: ["interview"], mine: "leaver" })).toEqual([]);
  });
});
