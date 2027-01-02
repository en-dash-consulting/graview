import { describe, expect, it } from "vitest";
import { Store, type AnySchema, type GraviewApp } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { assertBundle, exportBundle } from "../../src/export.js";

/*
 * A BUNDLE LEAVES TO THE STORE WHAT ITS CHECKPOINT HOLDS: whether a
 * checkpoint holds every record kept as Busy (`Epoch.keptBusyWhole`) is
 * said only by the store that made it. An export never writes it, and a
 * bundle whose checkpoint says it is refused before anything is restored.
 */

const notes = {
  format: "graview-document",
  formatVersion: 2,
  name: "Notes",
  kinds: { note: { fields: { title: { type: "string", required: true } } } },
  acts: { "add-note": { creates: "note" } },
};

function compacted() {
  const compiled = compileDocument(notes);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const app = compiled.app as GraviewApp<AnySchema>;
  const store = new Store<AnySchema>({ schema: app.schema, mutations: (app.mutations ?? []) as never, snapshot: { nodes: [], edges: [] } as never });
  for (const title of ["One", "Two", "Three"]) store.apply({ name: "add-note", args: { title } });
  const checkpoint = store.checkpoint({ seq: store.log.length })!;
  expect(checkpoint.keptBusyWhole).toBe(true);
  store.compact(checkpoint);
  store.apply({ name: "add-note", args: { title: "Four" } });
  return { app, store };
}

describe("a bundle of a compacted store", () => {
  it("carries its checkpoint without saying it holds every record kept as Busy, and restores", () => {
    const { app, store } = compacted();
    const bundle = exportBundle(app, store);
    expect(bundle.checkpoint).toBeDefined();
    expect(Object.hasOwn(bundle.checkpoint!, "keptBusyWhole")).toBe(false);
    expect(() => assertBundle(app, bundle)).not.toThrow();
  });

  it("is refused when its checkpoint says it holds every record kept as Busy", () => {
    const { app, store } = compacted();
    const bundle = exportBundle(app, store);
    expect(() => assertBundle(app, { ...bundle, checkpoint: { ...bundle.checkpoint!, keptBusyWhole: true } })).toThrow(/only the store that made it says/);
  });
});
