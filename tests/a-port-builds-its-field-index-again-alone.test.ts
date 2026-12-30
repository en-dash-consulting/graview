import { describe, expect, it } from "vitest";
import { NotUniqueError, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { encodeNumber, formatKey, layout, memoryPort, openPortStore, type StoragePort } from "@graview/core/storage";
import { rebuildFieldIndex } from "@graview/core/storage/rebuild";

/*
 * F BUILT AGAIN ALONE (docs/storage-port.md, D10): a declaration that only
 * adds or drops a `unique` field (or a field a `where` sight leads with)
 * changes F and nothing else the port keeps, so F is written again from the
 * records the port holds, and the port opens; it then holds exactly what a
 * port written under that declaration from the start holds. A declaration
 * that changes more is refused, and nothing is written.
 */

const NOW = "2026-06-01T12:00:00.000Z";
const ADMIN: Principal = { kind: "human", id: "seat-admin", roles: ["admin"] };

function app(unique: boolean, required = false): GraviewApp<AnySchema> {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Suppliers",
    kinds: {
      supplier: {
        noun: "supplier",
        plural: "suppliers",
        label: "{note}",
        fields: {
          name: { type: "string", required: true, ...(unique ? { unique: true } : {}) },
          code: { type: "text", ...(unique ? { unique: { asWritten: true } } : {}) },
          note: { type: "string", ...(required ? { required: true, default: "-" } : {}) },
        },
      },
    },
    acts: { "add-supplier": { title: "Add a supplier", creates: "supplier" } },
    roles: ["admin"],
    policy: { grants: [{ roles: ["admin"], mutations: "*" }] },
  });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
}

const SEED = [
  { name: "add-supplier", args: { name: "Acme", code: "A-01", note: "first" } },
  { name: "add-supplier", args: { name: "Bloom & Co", code: "B-1", note: "second" } },
  { name: "add-supplier", args: { name: "Corner", note: "third" } },
  { name: "add-supplier", args: { name: "Retired", code: "R-1", note: "fourth" } },
];

/** A port with the seed written under `declared`, the fourth record archived. */
function written(declared: GraviewApp<AnySchema>): StoragePort {
  const port = memoryPort();
  let n = 0;
  const store = openPortStore<AnySchema>({ port, app: declared, now: () => NOW, ids: () => `s${++n}` });
  const ids: string[] = [];
  for (const call of SEED) {
    const done = store.apply(call, { author: ADMIN });
    if (!done.ok) throw done.error;
    ids.push((done.ops[0]!.primitives[0] as { node: { id: string } }).node.id);
  }
  const archived = store.apply({ name: "archive-supplier", args: { id: ids[3] } }, { author: ADMIN });
  if (!archived.ok) throw archived.error;
  return port;
}

const everything = (port: StoragePort) => [...port.scan({ from: new Uint8Array([0]), to: new Uint8Array([255, 255, 255, 255]), limit: Number.MAX_SAFE_INTEGER })].map(([key, value]) => [[...key].join(","), [...value].join(",")]);
const ofF = (port: StoragePort) => [layout.F.all(), layout.F.counts(), layout.F.allAside()].flatMap((range) => [...port.scan({ ...range, limit: Number.MAX_SAFE_INTEGER })].map(([key, value]) => [[...key].join(","), [...value].join(",")]));

describe("a port builds its field index again alone", () => {
  it("a declaration that makes fields unique opens the port once F is built again, which then holds what a port written under it holds", () => {
    const port = written(app(false));
    expect(() => openPortStore<AnySchema>({ port, app: app(true) })).toThrow(/Build the port again/);
    const before = everything(port);
    const rebuilt = rebuildFieldIndex<AnySchema>({ port, app: app(true) });
    // The live records of the kind, and the archived one, kept apart under its own values.
    expect(rebuilt).toEqual({ rebuilt: true, records: 4, entries: 7 });
    // F and the declaration said: nothing else the port keeps is written.
    const fKeys = new Set(ofF(port).map(([key]) => key));
    const after = everything(port);
    const changed = after.filter((one) => !before.some((was) => was[0] === one[0] && was[1] === one[1])).map(([key]) => key);
    expect(changed.filter((key) => !fKeys.has(key)).length).toBeLessThanOrEqual(1);
    expect(before.filter((was) => !after.some((one) => one[0] === was[0])).length).toBe(0);
    expect(ofF(port)).toEqual(ofF(written(app(true))));
    // Built again, a second time is nothing.
    expect(rebuildFieldIndex<AnySchema>({ port, app: app(true) }).rebuilt).toBe(false);
    let n = 10;
    const store = openPortStore<AnySchema>({ port, app: app(true), now: () => NOW, ids: () => `t${++n}` });
    const refused = store.apply({ name: "add-supplier", args: { name: "ACME ", note: "again" } }, { author: ADMIN });
    expect(refused.ok).toBe(false);
    expect((refused as { error: unknown }).error).toBeInstanceOf(NotUniqueError);
    const code = store.apply({ name: "add-supplier", args: { name: "Other", code: "B-1", note: "again" } }, { author: ADMIN });
    expect((code as { error: unknown }).error).toBeInstanceOf(NotUniqueError);
    // An archived record holds nothing, so its code is free.
    expect(store.apply({ name: "add-supplier", args: { name: "Other", code: "R-1", note: "again" } }, { author: ADMIN }).ok).toBe(true);
  });

  it("a declaration that drops its unique fields empties F of them, as a port written under it keeps", () => {
    const port = written(app(true));
    rebuildFieldIndex<AnySchema>({ port, app: app(false) });
    expect(ofF(port)).toEqual(ofF(written(app(false))));
    expect(() => openPortStore<AnySchema>({ port, app: app(false) })).not.toThrow();
  });

  it("F kept in a format newer than this version reads is refused, and nothing is written", () => {
    const port = written(app(false));
    port.batch([{ put: formatKey("F"), value: encodeNumber(99) }]);
    const before = everything(port);
    expect(() => rebuildFieldIndex<AnySchema>({ port, app: app(true) })).toThrow(/format 99/);
    expect(everything(port)).toEqual(before);
  });

  it("a port whose K lists no record set aside, written by an earlier version, opens, and F built again keeps the live records alone, in the format it was", () => {
    const port = written(app(false));
    port.batch([...port.scan({ ...layout.K.allAside(), limit: Number.MAX_SAFE_INTEGER })].map(([key]) => ({ delete: key })));
    port.batch([...port.scan({ ...layout.F.allAside(), limit: Number.MAX_SAFE_INTEGER })].map(([key]) => ({ delete: key })));
    port.batch([{ put: formatKey("K"), value: encodeNumber(1) }, { put: formatKey("C"), value: encodeNumber(1) }, { put: formatKey("F"), value: encodeNumber(2) }]);
    expect(() => openPortStore<AnySchema>({ port, app: app(false) })).not.toThrow();
    expect(openPortStore<AnySchema>({ port, app: app(false) }).keepsAside()).toBe(false);
    expect(rebuildFieldIndex<AnySchema>({ port, app: app(true) })).toEqual({ rebuilt: true, records: 3, entries: 5 });
    expect(port.formats()["F"]).toBe(2);
    expect([...port.scan({ ...layout.F.allAside(), limit: 10 })]).toEqual([]);
    expect(rebuildFieldIndex<AnySchema>({ port, app: app(true) }).rebuilt).toBe(false);
  });

  it("a declaration that changes more than F is refused, and nothing is written", () => {
    const port = written(app(false));
    const before = everything(port);
    expect(() => rebuildFieldIndex<AnySchema>({ port, app: app(true, true) })).toThrow(/build the port again from the app's log/);
    expect(everything(port)).toEqual(before);
  });
});
