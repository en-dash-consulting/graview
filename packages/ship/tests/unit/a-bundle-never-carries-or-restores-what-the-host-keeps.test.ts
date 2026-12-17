import { describe, expect, it } from "vitest";
import { Store, type AnySchema, type GraviewApp } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { declarationHash, systemDeclaration } from "@graview/core/host";
import { assertBundle, exportBundle } from "../../src/export.js";

/*
 * A BUNDLE NEVER CARRIES OR RESTORES WHAT THE HOST KEEPS (Graview HQ
 * feature:f-host-backed-kinds). An app whose host keeps some of its kinds
 * holds none of their records, so its export says which kinds it leaves
 * out; and a bundle that holds a record of one — in its snapshot, its
 * checkpoint or its log — is refused before anything is restored.
 */

const yours = {
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  kinds: {
    app: { host: "apps", fields: { name: { type: "string", required: true } } },
    pin: { fields: { order: { type: "number" } }, edges: { app: { to: ["app"], cardinality: "one" } } },
  },
  acts: { "add-pin": { creates: "pin" }, "leave-app": { on: "app", host: "app.leave" } },
};

function opened() {
  const system = systemDeclaration({ manifest: { collections: { apps: { fields: { name: "string" }, acts: ["app.leave"] } } }, hashes: [declarationHash(yours)], app: "app_yours" });
  const compiled = compileDocument(yours, { system, app: "app_yours" });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const app = compiled.app as GraviewApp<AnySchema>;
  const store = new Store<AnySchema>({ schema: app.schema, mutations: (app.mutations ?? []) as never, snapshot: { nodes: [], edges: [] } as never });
  return { app, store };
}

describe("a bundle of an app whose host keeps a kind", () => {
  it("says which kinds it leaves out, and restores into the same app", () => {
    const { app, store } = opened();
    store.apply({ name: "add-pin", args: { order: 1 } });
    const bundle = exportBundle(app, store);
    expect(bundle.hostKinds).toEqual(["app"]);
    expect(bundle.snapshot.nodes.map((node) => node.kind)).toEqual(["pin"]);
    expect(() => assertBundle(app, bundle)).not.toThrow();
  });

  it("is refused when it holds a record of a kind the host keeps, wherever it holds one", () => {
    const { app, store } = opened();
    const bundle = exportBundle(app, store);
    const record = { id: "app:a", kind: "app", name: "A" };
    expect(() => assertBundle(app, { ...bundle, snapshot: { ...bundle.snapshot, nodes: [record] } })).toThrow(/app records, which Yours's host keeps/);
    expect(() => assertBundle(app, { ...bundle, log: [{ seq: 0, primitives: [{ op: "add-node", node: record }] } as never] })).toThrow(/host keeps/);
  });
});
