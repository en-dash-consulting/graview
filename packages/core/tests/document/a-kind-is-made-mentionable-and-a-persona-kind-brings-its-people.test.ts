import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { diffDocuments, editDocument, readDocument } from "../../src/document/index.js";
import { compileDocument } from "../../src/check.js";
import { documentMentionFindings } from "../../src/rooms/mention-findings.js";

/*
 * PERSONAS WITH LESS SETUP (Graview HQ
 * feature:f-personas-mentionable-edit-and-people-kind): `set-mentionable`
 * switches "@" on or off for a kind that already exists, and
 * `add-persona-kind` declares an agent's persona kind as personaKind()
 * does — making a kind of the people its owner is where the app has none,
 * so an app with no people gets personas in one change.
 */

const vendors = readDocument(JSON.parse(readFileSync(new URL("./fixtures/vendors.gdd.json", import.meta.url), "utf8"))).document!;
const ok = (outcome: ReturnType<typeof editDocument>) => {
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.findings));
  return outcome;
};

describe("set-mentionable", () => {
  it("switches @ on for a kind with a name, and off again, each said as the preview says it", () => {
    const on = ok(editDocument(vendors, [{ op: "set-mentionable", kind: "vendor", mentionable: true }]));
    expect(on.document.kinds["vendor"]!.mentionable).toBe(true);
    expect(on.said).toEqual(["Vendors may be named in chat with “@”, beside the people."]);
    expect(diffDocuments(vendors, on.document).sentences).toEqual(on.said);
    const off = ok(editDocument(on.document, [{ op: "set-mentionable", kind: "vendor", mentionable: false }]));
    expect(off.document.kinds["vendor"]!.mentionable).toBeUndefined();
    expect(off.said).toEqual(["Vendors may no longer be named in chat with “@”."]);
    expect(diffDocuments(on.document, off.document).sentences).toEqual(off.said);
    expect(ok(editDocument(vendors, [{ op: "set-mentionable", kind: "vendor", mentionable: false }])).said).toEqual(["Vendors were not named in chat with “@”."]);
  });

  it("refuses @ for a kind whose records have no name of their own, and says the label to give it", () => {
    const nameless = ok(editDocument(vendors, [{ op: "add-kind", kind: "receipt", fields: { amount: { type: "number" } } }])).document;
    const out = editDocument(nameless, [{ op: "set-mentionable", kind: "receipt", mentionable: true }]);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.findings.map((finding) => [finding.code, finding.path])).toEqual([["mention-kind-unlabeled", "edits.0.mentionable"]]);
    expect(ok(editDocument(nameless, [{ op: "set-label", kind: "receipt", label: "{amount}" }, { op: "set-mentionable", kind: "receipt", mentionable: true }])).document.kinds["receipt"]!.mentionable).toBe(true);
  });
});

describe("add-persona-kind", () => {
  it("in an app with no people, makes the people with the persona kind, in one change that compiles", () => {
    const out = ok(editDocument(vendors, [{ op: "add-persona-kind" }]));
    const kinds = out.document.kinds;
    expect(kinds["person"]).toMatchObject({ people: true, label: "{name}" });
    expect(kinds["persona"]).toMatchObject({ persona: true, label: "{name}", plural: "Personas", edges: { owner: { to: ["person"], cardinality: "one" } } });
    expect(Object.keys(kinds["persona"]!.fields)).toEqual(["name", "rules", "heldBy", "heldByName", "heldFor", "heldUntil"]);
    expect(documentMentionFindings(out.document)).toEqual([]);
    expect(compileDocument(out.document).ok).toBe(true);
    expect(out.said).toContain("People are now the people who sign in: a person whose id is someone's is that person.");
    expect(out.said.at(-1)).toBe("Personas may be named in chat with “@”, and an agent acts as one for a person who owns it.");
  });

  it("keeps a persona offered to @: set-mentionable false on one is refused", () => {
    const personas = ok(editDocument(vendors, [{ op: "add-persona-kind" }])).document;
    expect(editDocument(personas, [{ op: "set-mentionable", kind: "persona", mentionable: false }]).ok).toBe(false);
  });

  it("owns a persona by the people an app already has, under the name asked for", () => {
    const peopled = ok(editDocument(vendors, [{ op: "add-kind", kind: "member", fields: { name: { type: "string", required: true } } }, { op: "set-people", kind: "member", people: true }])).document;
    const out = ok(editDocument(peopled, [{ op: "add-persona-kind", kind: "agent", plural: "Agents" }]));
    expect(out.document.kinds["agent"]!.edges!["owner"]!.to).toEqual(["member"]);
    expect(Object.keys(out.document.kinds).filter((kind) => out.document.kinds[kind]!.people)).toEqual(["member"]);
    expect(compileDocument(out.document).ok).toBe(true);
  });

  it("refuses a persona owned by a kind that is not the people, and a kind already there", () => {
    expect(editDocument(vendors, [{ op: "add-persona-kind", people: "category" }]).ok).toBe(false);
    const peopled = ok(editDocument(vendors, [{ op: "set-people", kind: "category", people: true }])).document;
    const other = editDocument(peopled, [{ op: "add-persona-kind", people: "vendor" }]);
    expect(other.ok ? [] : other.findings.map((finding) => finding.code)).toEqual(["people-ambiguous"]);
    expect(editDocument(vendors, [{ op: "add-persona-kind", kind: "vendor" }]).ok).toBe(false);
  });
});
