import { readFileSync } from "node:fs";
import { compileDocument } from "@graview/core/check";
import { editDocument, readDocument, type GraviewDocument } from "@graview/core/document";
import { describe, expect, it } from "vitest";
import { createStudio } from "../../src/index.js";

/**
 * A GRANT TO VISITORS COMES BACK FROM THE STUDIO AS NO ROLE (Graview HQ
 * feature:f-visitor-grant-is-not-a-role). The studio draws a role for each
 * one a grant or a sight names, "visitor" among them, and wrote every one
 * back as a declared role: a visitor is whoever never joined, so the
 * declaration it writes keeps the grant and declares no "visitor".
 */
const santa = readDocument(JSON.parse(readFileSync(new URL("../../../core/tests/document/fixtures/secret-santa.gdd.json", import.meta.url), "utf8"))).document!;

describe("a grant to visitors, through the studio", () => {
  it("comes back as the grant, and no declared role", () => {
    const outcome = editDocument(santa, [{ op: "add-grant", roles: ["visitor"], mutations: ["draw"] }]);
    if (!outcome.ok) throw new Error(JSON.stringify(outcome.findings));
    const document = outcome.document as GraviewDocument;
    const compiled = compileDocument(document);
    if (!compiled.ok) throw new Error("the document must compile");
    const back = createStudio(compiled.app as never, { document }).declaration().policy!;
    expect(back.roles).not.toContain("visitor");
    expect(back.grants.map((grant) => grant.roles)).toContainEqual(["visitor"]);
  });
});
