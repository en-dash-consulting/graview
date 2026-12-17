import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { compileDocumentWithoutCheck, toDocument } from "../../src/document/index.js";
import { declarationHash, systemDeclaration, type HostManifest } from "../../src/host.js";

/*
 * A DECLARATION ITS HOST MARKED IS THAT EXACT DECLARATION (Graview HQ
 * feature:f-host-backed-kinds). The mark names declarations by the hash of
 * their canonical text, so one character changed — by an edit, a proposed
 * change, a write-back — is another declaration, refused even on the right
 * app; the same text with its keys in another order is the same one. A copy
 * of the app (a remix) is compiled without the mark, so it is refused as
 * unmarked though its text is unchanged.
 */

const manifest: HostManifest = { collections: { apps: { fields: { name: "string" }, acts: ["app.leave"] } } };
const yours = {
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  kinds: { app: { host: "apps", fields: { name: { type: "string", required: true } } }, pin: { fields: { order: { type: "number" } }, edges: { app: { to: ["app"] } } } },
  acts: { "add-pin": { creates: "pin" }, "leave-app": { on: "app", host: "app.leave" } },
};
const system = systemDeclaration({ manifest, hashes: [declarationHash(yours)], app: "app_yours" });

describe("a declaration its host marked", () => {
  it("compiles as given, and as the same text with its keys in another order", () => {
    expect(compileDocument(yours, { system, app: "app_yours" }).ok).toBe(true);
    const reordered = { acts: yours.acts, kinds: yours.kinds, name: yours.name, formatVersion: 2, format: "graview-document" };
    expect(compileDocument(JSON.stringify(reordered), { system, app: "app_yours" }).ok).toBe(true);
  });

  it("is refused changed by one character, by either compile", () => {
    const changed = JSON.parse(JSON.stringify(yours).replace('"Yours"', '"Your"'));
    for (const compile of [compileDocument, compileDocumentWithoutCheck]) {
      const refused = compile(changed, { system, app: "app_yours" });
      expect(refused.ok).toBe(false);
      expect(refused.findings.map((f) => f.code)).toEqual(["system-declaration-changed"]);
    }
    // Nor does a mark for other declarations cover it.
    const other = systemDeclaration({ manifest, hashes: [declarationHash(changed).replace(/^./, (c) => (c === "0" ? "1" : "0"))], app: "app_yours" });
    expect(compileDocument(yours, { system: other, app: "app_yours" }).findings.map((f) => f.code)).toEqual(["system-declaration-changed"]);
  });

  it("is refused copied as another app, its text unchanged: the copy is never marked", () => {
    const remix = JSON.parse(JSON.stringify(yours));
    const refused = compileDocument(remix);
    expect(refused.ok).toBe(false);
    expect(new Set(refused.findings.map((f) => f.code))).toEqual(new Set(["host-kind-not-system"]));
  });

  it("is said back by toDocument with its host and its host's acts as declared", () => {
    const compiled = compileDocument(yours, { system, app: "app_yours" });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const said = toDocument(compiled.app).document;
    expect(said.kinds["app"]?.host).toBe("apps");
    expect(said.acts?.["leave-app"]).toEqual({ on: "app", host: "app.leave" });
  });
});
