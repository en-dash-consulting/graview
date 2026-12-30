import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { comparePortShapes, portShapeOf, type PortShapeChange } from "@graview/core/storage/migrate";
import { memoryPort, openPortStore, sqlitePort, type StoragePort } from "@graview/core/storage";
import { rebuildFieldIndex } from "@graview/core/storage/rebuild";

/*
 * A DECLARATION'S PORT SHAPE SAYS WHETHER A PORT OPENS UNDER ANOTHER (D10).
 * From two declarations alone, with no port opened, `comparePortShapes`
 * says what `openPortStore` does with a port written under the first and
 * opened under the second: it opens, it opens once F is built again alone
 * (`rebuildFieldIndex`), or it is built again from the log. Each change to
 * what the kept indexes read is said as `openPortStore` refuses it.
 */

const NOW = "2026-06-01T12:00:00.000Z";
const ADMIN: Principal = { kind: "human", id: "seat-admin", roles: ["admin"] };

interface Bent {
  readonly extraKind?: boolean;
  readonly people?: boolean;
  readonly requiredNote?: boolean;
  readonly tiers?: readonly string[];
  readonly uniqueName?: boolean;
  readonly watcherSight?: boolean;
  readonly title?: string;
  readonly optionalField?: boolean;
}

function app(bent: Bent = {}): GraviewApp<AnySchema> {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: bent.title ?? "Suppliers",
    kinds: {
      supplier: {
        noun: "supplier",
        plural: "suppliers",
        ...(bent.people ? { people: true } : {}),
        fields: {
          name: { type: "string", required: true, ...(bent.uniqueName ? { unique: true } : {}) },
          tier: { type: "enum", options: [...(bent.tiers ?? ["plain", "gold"])], default: "plain", required: true },
          note: { type: "string", ...(bent.requiredNote ? { required: true, default: "-" } : {}) },
          ...(bent.optionalField ? { phone: { type: "string" } } : {}),
        },
      },
      ...(bent.extraKind ? { depot: { noun: "depot", plural: "depots", fields: { name: { type: "string" } } } } : {}),
    },
    acts: { "add-supplier": { title: "Add a supplier", creates: "supplier" } },
    roles: ["admin", "watcher"],
    policy: {
      grants: [{ roles: ["admin"], mutations: "*" }],
      sees: [{ roles: ["admin"], kinds: ["supplier", ...(bent.extraKind ? ["depot"] : [])] }, ...(bent.watcherSight ? [{ roles: ["watcher"], kinds: ["supplier"], where: { field: "tier", is: ["gold"] } }] : [])],
    },
  } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
}

const PORTS: Readonly<Record<string, () => StoragePort>> = {
  "the memory port": () => memoryPort(),
  "the SQLite port": () => sqlitePort({ database: new DatabaseSync(":memory:") }),
};

/** A port written under `declared`, with two records. */
function written(declared: GraviewApp<AnySchema>, port: StoragePort): StoragePort {
  let n = 0;
  const store = openPortStore<AnySchema>({ port, app: declared, now: () => NOW, ids: () => `s${++n}` });
  for (const name of ["Acme", "Bloom"]) {
    const done = store.apply({ name: "add-supplier", args: { name, tier: "gold", note: "x" } }, { author: ADMIN });
    if (!done.ok) throw done.error;
  }
  return port;
}

const CASES: readonly { readonly said: string; readonly now: Bent; readonly changes: readonly PortShapeChange[]; readonly fieldIndexAlone?: boolean }[] = [
  { said: "a new title", now: { title: "Vendors" }, changes: [] },
  { said: "an optional field added", now: { optionalField: true }, changes: [] },
  { said: "another kind", now: { extraKind: true }, changes: ["kinds"] },
  { said: "the kind made the people", now: { people: true }, changes: ["people kinds"] },
  { said: "a field made required", now: { requiredNote: true }, changes: ["required fields"] },
  { said: "another choice of a required field", now: { tiers: ["plain", "gold", "platinum"] }, changes: ["choices"] },
  { said: "a field made unique", now: { uniqueName: true }, changes: ["fields the field index keeps"], fieldIndexAlone: true },
  { said: "a where sight leading with a field", now: { watcherSight: true }, changes: ["fields the field index keeps"], fieldIndexAlone: true },
  { said: "a field made unique and required", now: { uniqueName: true, requiredNote: true }, changes: ["required fields", "fields the field index keeps"] },
];

describe("a declaration's port shape says whether a port opens under another", () => {
  it("the shape is said from the declaration alone, as a port written under it keeps it", () => {
    expect(portShapeOf(app())).toBe(portShapeOf(app()));
    expect(portShapeOf(app({ uniqueName: true }))).not.toBe(portShapeOf(app()));
    expect(comparePortShapes(portShapeOf(app()), app())).toEqual({ opens: true, fieldIndexAlone: false, changes: [] });
  });

  for (const [portName, makePort] of Object.entries(PORTS)) {
    for (const one of CASES) {
      it(`${portName}: ${one.said} is said as openPortStore takes it`, () => {
        const was = app();
        const now = app(one.now);
        const compared = comparePortShapes(was, now);
        expect(compared.changes).toEqual(one.changes);
        expect(compared.opens).toBe(one.changes.length === 0);
        expect(compared.fieldIndexAlone).toBe(one.fieldIndexAlone ?? false);
        const port = written(was, makePort());
        if (compared.opens) expect(() => openPortStore<AnySchema>({ port, app: now })).not.toThrow();
        else expect(() => openPortStore<AnySchema>({ port, app: now })).toThrow(/Build the port again/);
        // Building F again alone opens it exactly where the compare says it does.
        if (!compared.opens && compared.fieldIndexAlone) {
          expect(rebuildFieldIndex<AnySchema>({ port, app: now }).rebuilt).toBe(true);
          expect(() => openPortStore<AnySchema>({ port, app: now })).not.toThrow();
        } else if (!compared.opens) {
          expect(() => rebuildFieldIndex<AnySchema>({ port, app: now })).toThrow(/build the port again from the app's log/);
        }
        // And the other way: the port written under the new declaration, opened under the old.
        const back = comparePortShapes(now, was);
        expect(back.opens).toBe(compared.opens);
        const other = written(now, makePort());
        if (back.opens) expect(() => openPortStore<AnySchema>({ port: other, app: was })).not.toThrow();
        else expect(() => openPortStore<AnySchema>({ port: other, app: was })).toThrow(/Build the port again/);
      });
    }
  }
});
