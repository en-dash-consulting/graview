import { describe, expect, it } from "vitest";
import { Store, type AnySchema } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { declarationHash, systemDeclaration } from "@graview/core/host";
import { editableFields } from "../../src/edit.js";

/*
 * A HOST-BACKED FIELD IS NEVER OFFERED TO TYPE INTO (Graview HQ
 * feature:f-host-backed-kinds). Its record is the host's, changed only by
 * the host's own acts, so no field of it is editable in place: it is derived
 * no edit, and the host's act that takes an argument named like a field
 * says it writes nothing here. A kind kept here still is.
 */

const yours = {
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  kinds: {
    app: { host: "apps", fields: { name: { type: "string", required: true } } },
    pin: { fields: { order: { type: "number" } } },
  },
  acts: { "add-pin": { creates: "pin" }, "rename-app": { on: "app", host: "app.rename", args: { name: { type: "string", required: true } } } },
};

describe("a record the host keeps", () => {
  it("offers no field to type into, where a record kept here does", () => {
    const system = systemDeclaration({ manifest: { collections: { apps: { fields: { name: "string" }, acts: ["app.rename"] } } }, hashes: [declarationHash(yours)], app: "app_yours" });
    const compiled = compileDocument(yours, { system, app: "app_yours" });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const store = new Store<AnySchema>({ schema: compiled.app.schema, mutations: (compiled.app.mutations ?? []) as never, snapshot: { nodes: [{ id: "app:a", kind: "app", name: "A" }, { id: "pin:a", kind: "pin", order: 1 }], edges: [] } as never });
    expect(editableFields(store, "app:a")).toEqual([]);
    expect(editableFields(store, "pin:a").map((field) => field.field)).toContain("order");
  });
});
