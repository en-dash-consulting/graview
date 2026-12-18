import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { compileForAChange } from "../../src/composer.js";
import { compileDocumentWithoutCheck, readDocument, type GraviewDocument } from "../../src/document/index.js";
import { BINDING_ACTS } from "../../src/binding-served.js";

/**
 * A PAGE COMPILES WHAT IT DRAWS, AND THE CHECKER JUDGES THE REST (Graview
 * HQ feature:f-hosted-page-leaves-the-checker-out). A hosted page compiles
 * a document its host judged when it kept it: what tells the author what
 * to fix — a sight, a grant or a membership that names what the app lacks,
 * a label or a glance naming no field, a rule naming nothing — is the
 * checked compile's (`compileDocument`) and the composer's, so a page
 * carries none of it. What the app it builds relies on, and what guards it,
 * still refuses the page's compile: a kind kept in the host without its
 * host's mark, an act under a name the framework keeps, a grant of the
 * binding act, and a sight the store would read as showing more than it
 * says (a `follows` naming no relation to a kind of this app, an `unless`
 * naming no field or a value its field never holds).
 */
const form = JSON.parse(readFileSync(new URL("fixtures/exit-interview.gdd.json", import.meta.url), "utf8")) as GraviewDocument;
const codes = (compiled: { readonly findings: readonly { readonly code: string }[] }) => compiled.findings.map((one) => one.code);

const withSight = (sight: object): GraviewDocument => ({ ...form, policy: { ...form.policy!, sees: [...form.policy!.sees!, sight as never] } });
const withGrant = (grant: object): GraviewDocument => ({ ...form, policy: { ...form.policy!, grants: [...form.policy!.grants, grant as never] } });

/** Each a fault only the author is told of: the app a page builds is the same with or without it, and fails closed where it reads it. */
const authorsFaults: readonly [string, GraviewDocument][] = [
  ["sight-field", withSight({ roles: ["leaver"], kinds: ["interview"], where: { field: "submited", is: [true] } })],
  // Counts the record it follows only where a sight the policy lacks shows it: none does, so it shows nothing.
  ["sight-seen-by-unknown", withSight({ roles: ["leaver"], kinds: ["answer"], follows: { relation: "forInterview", seenBy: ["nobody"] } })],
  ["sight-kind", withSight({ roles: ["leaver"], kinds: ["intervew"] })],
  ["sight-role", withSight({ roles: ["levaer"], kinds: ["interview"] })],
  ["grant-role", withGrant({ roles: ["levaer"], mutations: "*" })],
  ["grant-act", withGrant({ roles: ["leaver"], mutations: ["no-such-act"] })],
];

describe("a document compiled on a page", () => {
  it.each(authorsFaults)("compiles past %s, which the checked compile and the composer refuse", (code, document) => {
    expect(compileDocumentWithoutCheck(document).ok).toBe(true);
    expect(codes(compileDocumentWithoutCheck(document))).not.toContain(code);
    const checked = compileDocument(document);
    expect(checked.ok).toBe(false);
    expect(codes(checked)).toContain(code);
    const composed = compileForAChange(document);
    expect(composed.ok).toBe(false);
    expect(codes(composed)).toContain(code);
    // And reading a document judges it whole, as it did.
    expect(codes(readDocument(document))).toContain(code);
  });

  it("is refused for what the app it builds relies on and what guards it: a kind kept in the host unmarked, an act under the framework's name, a grant of the binding act", () => {
    const binding = [...BINDING_ACTS][0]!;
    const hostKept = { ...form, kinds: { ...form.kinds, app: { host: "apps", fields: { name: { type: "string" } } } } };
    expect(codes(compileDocumentWithoutCheck(hostKept))).toContain("host-kind-not-system");
    const named = { ...form, acts: { ...form.acts, [binding]: { title: "Move", on: "interview", effects: [{ set: { title: "x" } }] } } };
    expect(codes(compileDocumentWithoutCheck(named))).toContain("binding-act-taken");
    expect(codes(compileDocumentWithoutCheck(withGrant({ roles: ["leaver"], mutations: [binding] })))).toContain("grant-gives-binding");
    for (const refused of [hostKept, named, withGrant({ roles: ["leaver"], mutations: [binding] })]) expect(compileDocumentWithoutCheck(refused).ok).toBe(false);
  });

  it("is refused for a sight that would show more than it says, which the store reads as written: follows naming no relation to a kind of this app, unless naming no field or a value it never holds", () => {
    for (const [code, document] of [
      ["sight-follows-no-relation", withSight({ roles: ["leaver"], kinds: ["answer"], follows: "forInterviw" })],
      ["sight-field", withSight({ roles: ["leaver"], kinds: ["interview"], unless: { field: "submited", is: [true] } })],
      // A field is no relation: a record whose field is empty names nothing, and would be shown whatever it follows.
      ["sight-follows-no-relation", withSight({ roles: ["leaver"], kinds: ["answer"], follows: "text" })],
      // A value its field never holds keeps nothing back.
      ["sight-field", withSight({ roles: ["leaver"], kinds: ["interview"], unless: { field: "submitted", is: ["yes"] } })],
      ["sight-field", withSight({ roles: ["leaver"], kinds: ["interview"], unless: [{ field: "title", is: ["x"] }, { field: "finishd", before: "now" }] })],
    ] as const) {
      const page = compileDocumentWithoutCheck(document);
      expect(page.ok).toBe(false);
      expect(codes(page)).toContain(code);
      // The checked compile says it once, in its own words.
      const checked = compileDocument(document);
      expect(checked.ok).toBe(false);
      expect(checked.findings.filter((one) => one.code === code && one.path.startsWith("policy.sees.4"))).toHaveLength(1);
    }
  });

  it("is refused for a sentence it cannot parse, as the checked compile refuses it", () => {
    const unparsed = { ...form, rules: { broken: { over: "interview", require: "title ==" } } } as GraviewDocument;
    expect(compileDocumentWithoutCheck(unparsed).ok).toBe(false);
    expect(compileDocument(unparsed).ok).toBe(false);
  });

  it("builds the same app the checked compile builds for a document with no fault", () => {
    const page = compileDocumentWithoutCheck(form);
    const checked = compileDocument(form);
    expect(page.ok && checked.ok).toBe(true);
    if (!page.ok || !checked.ok) return;
    expect(page.app.policy).toEqual(checked.app.policy);
    expect((page.app.mutations ?? []).map((one) => one.name)).toEqual((checked.app.mutations ?? []).map((one) => one.name));
    expect(page.findings).toEqual(checked.findings.filter((one) => page.findings.some((mine) => mine.code === one.code && mine.path === one.path)));
  });
});
