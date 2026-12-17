import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { compileDocumentWithoutCheck } from "../../src/document/index.js";
import { compiledAsItsHostsOwn, declarationHash, systemDeclaration, type HostManifest } from "../../src/host.js";

/*
 * A HOST'S MARK COVERS ONE APP (Graview HQ feature:f-host-backed-kinds). The
 * mark names the exact declarations it covers by hash, and the app it was
 * made for by its id: the same text compiled for any other app — a copy, a
 * remix, another account's row — is refused, so a mark made for one app
 * cannot be replayed to hand a host's records to another.
 */

const manifest: HostManifest = { collections: { apps: { fields: { name: "string" }, acts: ["app.leave"] } } };
const yours = {
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  kinds: { app: { host: "apps", fields: { name: { type: "string", required: true } } } },
  acts: { "leave-app": { on: "app", host: "app.leave" } },
};
const system = systemDeclaration({ manifest, hashes: [declarationHash(yours)], app: "app_ada" });

describe("a host's mark", () => {
  it("compiles the declaration it covers for the app it was made for, and that app alone is handed a host", () => {
    const compiled = compileDocument(yours, { system, app: "app_ada" });
    expect(compiled.ok).toBe(true);
    if (compiled.ok) expect(compiledAsItsHostsOwn(compiled.app)).toBe(true);
  });

  it("is refused for another app, by either compile, though the text is the one it covers", () => {
    for (const compile of [compileDocument, compileDocumentWithoutCheck]) {
      for (const app of ["app_bo", "", undefined]) {
        const refused = compile(yours, { system, ...(app === undefined ? {} : { app }) });
        expect(refused.ok).toBe(false);
        expect(refused.findings.map((f) => f.code)).toEqual(["system-declaration-for-another-app"]);
      }
    }
  });

  it("is made for one app, named", () => {
    expect(() => systemDeclaration({ manifest, hashes: [declarationHash(yours)] } as never)).toThrow(/app/);
    expect(() => systemDeclaration({ manifest, hashes: [declarationHash(yours)], app: "" })).toThrow(/app/);
    expect(system.app).toBe("app_ada");
    expect(Object.isFrozen(system)).toBe(true);
  });
});
