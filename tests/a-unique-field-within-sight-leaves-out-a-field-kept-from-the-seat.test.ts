import { describe, expect, it } from "vitest";
import "@graview/core/field-sight";
import { NotUniqueError, Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { memoryPort, openPortStore } from "@graview/core/storage";
import { uniqueWithin } from "@graview/core/storage/unique-within";

/*
 * HELD WITHIN THE WRITER'S SIGHT, FIELD BY FIELD: a seat that sees a
 * supplier but is not shown its code is not refused a code that supplier
 * holds, where the code is held `within: "sight"`; held across the app, it
 * is. The memory store and the port answer alike, with field sight loaded.
 */

const NOW = "2026-06-01T12:00:00.000Z";
const ADMIN: Principal = { kind: "human", id: "seat-admin", roles: ["admin"] };
/** Sees every supplier but its code, and its own whole. */
const AUDITOR: Principal = { kind: "human", id: "seat-auditor", roles: ["auditor"] };

function app(within: "app" | "sight"): GraviewApp<AnySchema> {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Suppliers",
    kinds: {
      supplier: {
        noun: "supplier",
        plural: "suppliers",
        label: "{name}",
        fields: {
          name: { type: "string", required: true },
          code: { type: "text", unique: within === "sight" ? { asWritten: true, within: "sight" } : { asWritten: true } },
        },
      },
    },
    acts: { "add-supplier": { title: "Add a supplier", creates: "supplier" } },
    roles: ["admin", "auditor"],
    policy: {
      grants: [{ roles: ["admin", "auditor"], mutations: "*" }],
      sees: [
        { roles: ["admin"], kinds: ["supplier"] },
        { roles: ["auditor"], kinds: ["supplier"], hide: ["code"] },
        { roles: ["auditor"], kinds: ["supplier"], own: true },
      ],
    },
  });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
}

/** Each call in turn, in memory and through the port: whether it was refused as not unique. */
function both(within: "app" | "sight", calls: readonly { readonly args: Record<string, unknown>; readonly as: Principal }[]) {
  const declared = app(within);
  let m = 0;
  let p = 0;
  const memory = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], ...(declared.policy ? { policy: declared.policy } : {}), now: () => NOW, ids: () => `s${++m}` });
  const port = openPortStore<AnySchema>({ parts: [uniqueWithin], port: memoryPort(), app: declared, now: () => NOW, ids: () => `s${++p}` });
  const said = (error: unknown) => (error instanceof NotUniqueError ? "not unique" : `refused: ${(error as Error).message}`);
  const inMemory = calls.map((call) => {
    try {
      memory.apply({ name: "add-supplier", args: call.args as never }, { author: call.as });
      return "allowed";
    } catch (error) {
      return said(error);
    }
  });
  const throughPort = calls.map((call) => {
    const done = port.apply({ name: "add-supplier", args: call.args }, { author: call.as });
    return done.ok ? "allowed" : said(done.error);
  });
  return { memory: inMemory, port: throughPort };
}

describe("a unique field held within sight leaves out a field kept from the seat", () => {
  const calls = [
    { args: { name: "Acme", code: "A-01" }, as: ADMIN },
    { args: { name: "Mine", code: "A-01" }, as: AUDITOR },
  ];

  it("a code held by a supplier whose code the seat is not shown is allowed", () => {
    const { memory, port } = both("sight", calls);
    expect(port).toEqual(memory);
    expect(memory).toEqual(["allowed", "allowed"]);
  });

  it("held across the app, the same code is refused", () => {
    const { memory, port } = both("app", calls);
    expect(port).toEqual(memory);
    expect(memory).toEqual(["allowed", "not unique"]);
  });

  it("a code the seat's own supplier holds, shown to it, is refused", () => {
    const { memory, port } = both("sight", [{ args: { name: "Mine", code: "M-1" }, as: AUDITOR }, { args: { name: "Mine too", code: "M-1" }, as: AUDITOR }]);
    expect(port).toEqual(memory);
    expect(memory).toEqual(["allowed", "not unique"]);
  });
});
