import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { editDocument } from "../../src/document/index.js";

/*
 * A KIND ADDED WITH NO NAME FIELD IS TOLD SO (Graview HQ
 * feature:f-add-kind-asks-for-a-name-field). A kind with no `name` or
 * `title`, no required text and no label shows each of its records by its
 * id, and add-kind took one without a word. The edit's answer says so, with
 * the edit that fixes it, and graview check says the same; a kind labeled
 * another way is told nothing. A notice, never a refusal.
 */

const doc = {
  format: "graview-document",
  formatVersion: 2,
  name: "Readings",
  kinds: { meter: { fields: { name: { type: "string", required: true } } } },
  acts: { "add-meter": { title: "Add a meter", creates: "meter" } },
};
const unnamed = { op: "add-kind", kind: "reading", fields: { amount: { type: "number", required: true }, on: { type: "date" } } };

describe("a kind added with no name field", () => {
  it("is told on the edit's answer, with the edit that names it", () => {
    const edited = editDocument(doc as never, [unnamed] as never);
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    const notice = (edited.notices ?? []).find((one) => one.code === "kind-unnamed");
    expect(notice?.severity).toBe("warning");
    expect(notice?.names).toEqual(["reading"]);
    expect(notice?.message).toMatch(/no name field/);
    expect(notice?.edits).toEqual([{ op: "add-field", kind: "reading", field: "name", type: "string" }]);
    expect(edited.said.join(" ")).toMatch(/Reading has no name field and no label, so each reading is shown by its id and nobody can name one\. Give it a "name" field, or a label made from what it has, like "\{amount\}"\./);
    // The edit it names applies, and answers it.
    const fixed = editDocument(edited.document, notice!.edits as never);
    expect(fixed.ok).toBe(true);
    expect(fixed.ok ? (fixed.notices ?? []).map((one) => one.code) : []).not.toContain("kind-unnamed");
  });

  it("is told to label itself by a name field a record is not called by, with an edit that applies", () => {
    const edited = editDocument(doc as never, [{ op: "add-kind", kind: "reading", fields: { name: { type: "text" }, amount: { type: "number" } } }] as never);
    const notice = edited.ok ? (edited.notices ?? []).find((one) => one.code === "kind-unnamed") : undefined;
    expect(notice?.message).toMatch(/"name" is not a field a record is called by/);
    expect(notice?.edits).toEqual([{ op: "set-label", kind: "reading", label: "{name}" }]);
    const fixed = editDocument(edited.ok ? edited.document : (doc as never), notice!.edits as never);
    expect(fixed.ok ? (fixed.notices ?? []).map((one) => one.code) : ["refused"]).not.toContain("kind-unnamed");
  });

  it("is said the same by graview check", () => {
    const edited = editDocument(doc as never, [unnamed] as never);
    const made = compileDocument(edited.ok ? edited.document : doc);
    expect(made.ok).toBe(true);
    const said = made.findings.filter((one) => one.code === "kind-unnamed");
    expect(said.map((one) => [one.path, one.severity])).toEqual([["kinds.reading", "warning"]]);
  });

  it("is not told where the kind is labeled another way, or named in the same change", () => {
    for (const edits of [
      [{ ...unnamed, label: "{amount} on {on}" }],
      [unnamed, { op: "set-label", kind: "reading", label: "{amount}" }],
      [unnamed, { op: "add-field", kind: "reading", field: "title", type: "string", required: true }],
      [{ op: "add-kind", kind: "note", fields: { body: { type: "text", required: true } } }],
    ]) {
      const edited = editDocument(doc as never, edits as never);
      expect(edited.ok, JSON.stringify(edits)).toBe(true);
      expect(edited.ok ? (edited.notices ?? []).map((one) => one.code) : [], JSON.stringify(edits)).not.toContain("kind-unnamed");
      const made = compileDocument(edited.ok ? edited.document : doc);
      expect(made.findings.map((one) => one.code), JSON.stringify(edits)).not.toContain("kind-unnamed");
    }
  });
});
