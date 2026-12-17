import { describe, expect, it } from "vitest";
import { checkApp, compileDocument, instantiateTemplate, templateFindings } from "../../src/check.js";
import { appFrom, serializeCompiled } from "../../src/compiled.js";
import { compileDocumentWithoutCheck, editDocument, readDocument } from "../../src/document/index.js";
import { compiledAsItsHostsOwn, declarationHash, systemDeclaration, type HostManifest } from "../../src/host.js";

/*
 * NO DECLARATION A HOST DID NOT MARK AS ITS OWN CAN KEEP A KIND IN THE HOST
 * (Graview HQ feature:f-host-backed-kinds). One declaration that says `host`
 * is handed to every door a declaration comes in by — the compiles, the
 * reader, the checker, an edit, a template, a copy of a compiled app — with
 * no mark and with every value that only looks like one, and each refuses it
 * in the same words. With its host's own mark it compiles, and the app it
 * makes is the only one a host may be handed.
 */

const manifest: HostManifest = { collections: { apps: { fields: { name: { type: "string" } as never, changed: "datetime" }, acts: ["app.leave"] } } };
const manifestFixed: HostManifest = { collections: { apps: { fields: { name: "string", changed: "datetime" }, acts: ["app.leave"] } } };

const yours = {
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  kinds: {
    app: { host: "apps", fields: { name: { type: "string", required: true }, changed: { type: "datetime" } } },
    pin: { fields: { order: { type: "number" } }, edges: { app: { to: ["app"], cardinality: "one" } } },
  },
  acts: {
    "add-pin": { creates: "pin" },
    "leave-app": { on: "app", host: "app.leave", by: ["person"], title: "Leave" },
  },
} as const;

const refusedAsUnmarked = (findings: readonly { code: string; severity: string }[]) => findings.some((f) => f.code === "host-kind-not-system" && f.severity === "error");

describe("a declaration that keeps a kind in the host", () => {
  const system = systemDeclaration({ manifest: manifestFixed, hashes: [declarationHash(yours)], app: "app_yours" });

  it("is refused by every door that is not handed its host's mark", () => {
    const compiled = compileDocument(yours);
    expect(compiled.ok).toBe(false);
    expect(refusedAsUnmarked(compiled.findings)).toBe(true);

    const unchecked = compileDocumentWithoutCheck(yours);
    expect(unchecked.ok).toBe(false);
    expect(refusedAsUnmarked(unchecked.findings)).toBe(true);

    // Read and refused, the reader hands back no document for anything to go on with.
    const read = readDocument(yours);
    expect(read.document).toBeUndefined();
    expect(refusedAsUnmarked(read.findings)).toBe(true);

    // As text too.
    expect(refusedAsUnmarked(compileDocument(JSON.stringify(yours)).findings)).toBe(true);
  });

  it("is refused with every value that only looks like the mark", () => {
    const forged = [
      JSON.parse(JSON.stringify({ system })).system,
      { ...system },
      Object.assign(Object.create(Object.getPrototypeOf(system)), system),
      new Proxy(system, {}),
      structuredClone(system),
    ];
    for (const one of forged) {
      expect(compileDocument(yours, { system: one, app: "app_yours" }).ok).toBe(false);
      expect(refusedAsUnmarked(compileDocument(yours, { system: one, app: "app_yours" }).findings)).toBe(true);
      expect(refusedAsUnmarked(compileDocumentWithoutCheck(yours, { system: one, app: "app_yours" }).findings)).toBe(true);
    }
    // Options read from a request: whatever it says, it is data.
    const fromARequest = JSON.parse(JSON.stringify({ system: { manifest: manifestFixed, hashes: [declarationHash(yours)] } }));
    expect(refusedAsUnmarked(compileDocument(yours, fromARequest).findings)).toBe(true);
  });

  it("compiles with its host's mark, and makes the one app a host may be handed", () => {
    const compiled = compileDocument(yours, { system, app: "app_yours" });
    expect(compiled.ok, JSON.stringify(compiled.findings)).toBe(true);
    if (!compiled.ok) return;
    expect(compiledAsItsHostsOwn(compiled.app)).toBe(true);
    expect(checkApp(compiled.app).findings.filter((f) => f.code === "host-kind-not-system")).toEqual([]);
    const unchecked = compileDocumentWithoutCheck(yours, { system, app: "app_yours" });
    expect(unchecked.ok && compiledAsItsHostsOwn(unchecked.app)).toBe(true);

    // The same app built again from its compiled data — as a page builds it — is not one: the mark does not travel.
    const rebuilt = appFrom(JSON.parse(JSON.stringify(serializeCompiled(compiled))));
    expect(rebuilt.ok).toBe(true);
    if (!rebuilt.ok) return;
    expect(compiledAsItsHostsOwn(rebuilt.app)).toBe(false);
    expect(checkApp(rebuilt.app).findings.some((f) => f.code === "host-kind-not-system")).toBe(true);
    // Nor is a copy of it.
    expect(compiledAsItsHostsOwn({ ...compiled.app })).toBe(false);
  });

  it("is refused through an edit: the edited declaration is no longer the one its host marked", () => {
    const edited = editDocument(yours as never, [{ op: "add-field", kind: "pin", field: "note", type: "string" }]);
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(refusedAsUnmarked(compileDocument(edited.document).findings)).toBe(true);
    const marked = compileDocument(edited.document, { system, app: "app_yours" });
    expect(marked.ok).toBe(false);
    expect(marked.findings.map((f) => f.code)).toContain("system-declaration-changed");
  });

  it("is refused as a template, with or without its host's mark", () => {
    const template = { format: "graview-template", formatVersion: 1, id: "yours", version: 1, title: "Yours", pitch: "Everything of yours.", useCases: [], questions: [], setup: [], readme: "Yours.", screenshots: [], author: { workspace: "someone", name: "Someone" }, remixedFrom: null, license: "MIT", document: yours };
    const plain = instantiateTemplate(template);
    expect(plain.ok).toBe(false);
    expect(refusedAsUnmarked(plain.ok ? [] : plain.findings)).toBe(true);
    const marked = instantiateTemplate(template, {}, { system, app: "app_yours" });
    expect(marked.ok).toBe(false);
    expect(refusedAsUnmarked(marked.ok ? [] : marked.findings)).toBe(true);
    expect(refusedAsUnmarked(templateFindings(template))).toBe(true);
  });

  it("is refused written in code: a kind or an act that says host on an app no mark compiled", () => {
    const compiled = compileDocument(yours, { system, app: "app_yours" });
    if (!compiled.ok) throw new Error("compiles with its mark");
    const inCode = { ...compiled.app };
    const said = checkApp(inCode as never).findings.filter((f) => f.code === "host-kind-not-system").map((f) => f.where);
    expect(said).toEqual(['defineNode("app").host', 'defineMutation("leave-app").host']);
  });

  it("holds a manifest that says no type for a field to no promise at all", () => {
    expect(() => systemDeclaration({ manifest, hashes: [declarationHash(yours)], app: "app_yours" })).toThrow(/type/);
    expect(() => systemDeclaration({ manifest: manifestFixed, hashes: [], app: "app_yours" })).toThrow(/hashes/);
    expect(() => systemDeclaration({ manifest: manifestFixed, hashes: ["not a hash"], app: "app_yours" })).toThrow(/hashes/);
  });
});
