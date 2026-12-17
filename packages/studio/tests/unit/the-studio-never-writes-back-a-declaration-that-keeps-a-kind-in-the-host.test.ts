import { compileDocument } from "@graview/core/check";
import { declarationHash, systemDeclaration } from "@graview/core/host";
import { describe, expect, it } from "vitest";
import { createStudio } from "../../src/index.js";

/*
 * THE STUDIO NEVER WRITES BACK A DECLARATION THAT KEEPS A KIND IN THE HOST
 * (Graview HQ feature:f-host-backed-kinds). Its host marked that exact
 * declaration as its own; the studio judges what a change makes by
 * compiling it as any change is compiled — without the host's mark — so the
 * app opened unchanged is refused there, and no change to it can be kept.
 */

const yours = {
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  kinds: {
    app: { host: "apps", label: "{name}", fields: { name: { type: "string", required: true } } },
    pin: { fields: { order: { type: "number" } }, edges: { app: { to: ["app"], cardinality: "one" } } },
  },
  acts: { "add-pin": { creates: "pin" }, "leave-app": { on: "app", host: "app.leave" } },
};

describe("the studio opened on a declaration its host marked", () => {
  it("refuses it as unmarked, so nothing it changes is written back", () => {
    const system = systemDeclaration({ manifest: { collections: { apps: { fields: { name: "string" }, acts: ["app.leave"] } } }, hashes: [declarationHash(yours)], app: "app_yours" });
    const compiled = compileDocument(yours, { system, app: "app_yours" });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const studio = createStudio(compiled.app, { document: compiled.document });
    const check = studio.check();
    expect(check.ok).toBe(false);
    expect(check.findings.some((f) => f.code === "host-kind-not-system")).toBe(true);
  });
});
