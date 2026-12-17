import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkApp, compileDocument } from "../../src/check.js";
import { editDocument, type GraviewDocument } from "../../src/document/index.js";
import { DocumentSpec } from "../../src/document/schema.js";

/**
 * A DOCUMENT'S SIGHT NAMES ITS TIME AND SAYS WHAT IT IS FOR (Graview HQ
 * feature:f-sights-say-a-control-plane). A document's sight takes a list of
 * tests, `empty`, and `after`/`before` a time the sight clock reads ("now",
 * "now+2h", "today-7d"); a name of its own and a description. `graview
 * check` and the edit refuse a time test on a field that holds no time, an
 * offset a sight cannot read and a name two sights share, and warn of
 * `empty` on a field a record cannot be without; a note says a sight reads
 * the clock, and what a host owes it.
 */
const form = JSON.parse(readFileSync(new URL("../document/fixtures/exit-interview.gdd.json", import.meta.url), "utf8")) as GraviewDocument;
const timed = {
  ...form,
  kinds: { ...form.kinds, interview: { ...form.kinds.interview!, fields: { ...form.kinds.interview!.fields, closesAt: { type: "datetime" }, dueOn: { type: "date" } } } },
  policy: { ...form.policy!, sees: form.policy!.sees!.slice(0, 2) },
} as GraviewDocument;

const checked = (document: unknown) => {
  const compiled = compileDocument(document as GraviewDocument);
  return compiled.ok ? [...compiled.findings, ...checkApp(compiled.app).findings] : compiled.findings;
};
const withSight = (...sights: object[]) => ({ ...timed, policy: { ...timed.policy!, sees: [...timed.policy!.sees!, ...sights] } });
const codes = (document: unknown, severity?: string) => checked(document).filter((finding) => severity === undefined || finding.severity === severity).map((finding) => finding.code);
const refused = (sight: object) => {
  const edited = editDocument(timed, [{ op: "add-sight", ...sight }]);
  return edited.ok ? [] : edited.findings.map((finding) => finding.code);
};

describe("a document's sight of time", () => {
  const open = { name: "open-interviews", description: "Editors see an interview until it closes.", roles: ["editor"], kinds: ["interview"], where: [{ field: "submitted", is: [true] }, { field: "closesAt", after: "now", ifEmpty: true }] };

  it("is said by a document with a name, a description and a list of tests, and compiled as said", () => {
    expect(DocumentSpec.safeParse(withSight(open)).success).toBe(true);
    const compiled = compileDocument(withSight(open) as GraviewDocument);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;
    expect(compiled.app.policy?.sees).toContainEqual(expect.objectContaining({ name: "open-interviews", where: open.where }));
    expect(codes(withSight(open), "error")).toEqual([]);
  });

  it("is noted as reading the clock, with what a host owes it", () => {
    const note = checked(withSight(open)).find((finding) => finding.code === "sights-read-the-clock");
    expect(note?.severity).toBe("note");
    expect((note as { where?: string } | undefined)?.where).toBe("open-interviews");
    expect(note?.fix).toMatch(/tickSight/);
    expect(codes(timed)).not.toContain("sights-read-the-clock");
  });

  it("refuses a time test of a field that holds no time", () => {
    const wrong = { roles: ["editor"], kinds: ["interview"], where: { field: "title", after: "now" } };
    expect(codes(withSight(wrong), "error")).toContain("sight-time-on-a-non-time-field");
    expect(refused(wrong)).toContain("sight-time-on-a-non-time-field");
    // A date has no instant to set beside "now", only a day beside "today".
    expect(refused({ roles: ["editor"], kinds: ["interview"], where: { field: "dueOn", after: "now" } })).toContain("sight-time-on-a-non-time-field");
    expect(refused({ roles: ["editor"], kinds: ["interview"], where: { field: "dueOn", before: "today+7d" } })).toEqual([]);
    expect(refused({ roles: ["editor"], kinds: ["interview"], where: { field: "closesAt", before: "today" } })).toEqual([]);
  });

  it("refuses an offset a sight cannot read", () => {
    for (const offset of ["tomorrow", "now+2w", "today+2h", "now+"]) {
      const sight = { roles: ["editor"], kinds: ["interview"], where: { field: "closesAt", after: offset } };
      expect(DocumentSpec.safeParse(withSight(sight)).success, offset).toBe(false);
    }
    const said = { roles: ["editor"], kinds: ["interview"], where: { field: "closesAt", after: "today+2h" } };
    expect(codes(withSight(said), "error").length).toBeGreaterThan(0);
  });

  it("refuses, in a policy declared in code, an offset or a test no sight can read", () => {
    const compiled = compileDocument(timed);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const inCode = (sight: object) => checkApp({ ...compiled.app, policy: { ...compiled.app.policy!, sees: [...compiled.app.policy!.sees!, { roles: ["editor"], kinds: ["interview"], ...sight }] } } as never).findings.filter((finding) => finding.severity === "error").map((finding) => finding.code);
    expect(inCode({ where: { field: "closesAt", after: "tomorrow" } })).toContain("sight-time-bad-offset");
    expect(inCode({ unless: [{ field: "closesAt", before: "today+2h" }] })).toContain("sight-time-bad-offset");
    expect(inCode({ where: { field: "closesAt" } })).toContain("sight-test-unreadable");
    expect(inCode({ where: [] })).toContain("sight-test-unreadable");
    expect(inCode({ where: { field: "closesAt", after: "now-30d" } })).toEqual([]);
  });

  it("refuses a field it does not have, in a list as alone", () => {
    expect(refused({ roles: ["editor"], kinds: ["interview"], where: [{ field: "submitted", is: [true] }, { field: "closedAt", after: "now" }] })).toContain("sight-field");
    expect(refused({ roles: ["editor"], kinds: ["interview"], unless: { field: "revoked", empty: false } })).toContain("sight-field");
  });

  it("warns of empty on a field a record cannot be without, and lets it be", () => {
    const never = { roles: ["editor"], kinds: ["interview"], where: { field: "title", empty: true } };
    const found = checked(withSight(never)).find((finding) => finding.code === "sight-empty-on-a-required-field");
    expect(found?.severity).toBe("warning");
    expect(refused(never)).toEqual([]);
  });

  it("refuses a name two sights share, and removes a sight by its name", () => {
    expect(DocumentSpec.safeParse(withSight(open, { ...open, roles: ["owner"] })).success).toBe(false);
    const twice = editDocument(withSight(open) as GraviewDocument, [{ op: "add-sight", ...open, roles: ["owner"] }]);
    expect(twice.ok).toBe(false);
    const gone = editDocument(withSight(open) as GraviewDocument, [{ op: "remove-sight", name: "open-interviews" }]);
    expect(gone.ok).toBe(true);
    if (gone.ok) expect(gone.document.policy?.sees?.some((sight) => sight.name === "open-interviews")).toBe(false);
    expect(editDocument(withSight(open) as GraviewDocument, [{ op: "remove-sight", name: "nobody" }]).ok).toBe(false);
  });

  it("says itself in words, its description beside it", () => {
    const edited = editDocument(timed, [{ op: "add-sight", ...open }]);
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    const said = edited.said.join(" ");
    expect(said).toContain("Editors see an interview until it closes.");
    expect(said).toMatch(/closes at|closesAt|"closesAt"/i);
    expect(said).toMatch(/from now|after now|later than now/i);
  });
});
