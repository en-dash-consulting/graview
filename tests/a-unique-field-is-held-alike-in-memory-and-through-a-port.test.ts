import { describe, expect, it } from "vitest";
import { NotUniqueError, Store, validateGraph, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { memoryPort, openPortStore, type PortStore } from "@graview/core/storage";

/*
 * A `unique` FIELD, HELD ALIKE (docs/larger-apps.md, D11, P2.2 to P2.5): the
 * store in memory and the store served through a port refuse and allow the
 * same acts, for the same reasons, in the same words. Text compares as a
 * name does (case, accents, compatibility forms and spacing aside, digits as
 * written); `{ asWritten: true }` compares it exactly; a number by value.
 */

const NOW = "2026-06-01T12:00:00.000Z";
const ADMIN: Principal = { kind: "human", id: "seat-admin", roles: ["admin"] };
const MEMBER: Principal = { kind: "human", id: "seat-member", roles: ["member"] };

function document() {
  return {
    format: "graview-document",
    formatVersion: 2,
    name: "Suppliers",
    kinds: {
      supplier: {
        noun: "supplier",
        plural: "suppliers",
        // Labeled by another field, so an act's working set never holds a record for its name: a holder past it is found in F.
        label: "{note}",
        fields: {
          name: { type: "string", required: true, unique: true },
          code: { type: "text", unique: { asWritten: true } },
          seats: { type: "number", unique: true },
          note: { type: "string" },
          region: { type: "enum", options: ["north", "south"], default: "north", required: true },
        },
      },
    },
    acts: {
      "add-supplier": { title: "Add a supplier", creates: "supplier" },
    },
    roles: ["admin", "member"],
    policy: {
      grants: [{ roles: ["admin", "member"], mutations: "*" }],
      sees: [
        { roles: ["admin"], kinds: ["supplier"] },
        { roles: ["member"], kinds: ["supplier"], where: { field: "region", is: ["north"] } },
      ],
    },
  };
}

type Call = { readonly name: string; readonly args: Record<string, unknown>; readonly as?: Principal };
type Said = { readonly ok: true } | { readonly ok: false; readonly unique: boolean; readonly message: string };

const SEED: readonly Call[] = [
  { name: "add-supplier", args: { name: "Acme", note: "first", code: "A-01", seats: 5, region: "north" } },
  { name: "add-supplier", args: { name: "Bloom & Co", note: "second", code: "B-1", region: "south" } },
  { name: "add-supplier", args: { name: "Unit A-01", note: "third", region: "north" } },
  { name: "add-supplier", args: { name: "Retired", note: "fourth", region: "north" } },
  { name: "add-supplier", args: { name: "ẞ", note: "fifth", region: "north" } },
];

function app(): GraviewApp<AnySchema> {
  const compiled = compileDocument(document());
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
}

/** The app seeded alike in memory and through a port, and the ids each seeded record took (the same in both), by its place in `SEED`. */
function seeded() {
  const declared = app();
  let m = 0;
  let p = 0;
  const memory = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], ...(declared.policy ? { policy: declared.policy } : {}), now: () => NOW, ids: () => `s${++m}` });
  const port = openPortStore<AnySchema>({ port: memoryPort(), app: declared, now: () => NOW, ids: () => `s${++p}` });
  const ids: string[] = [];
  for (const call of SEED) {
    const made = memory.apply({ name: call.name, args: call.args as never }, { author: ADMIN });
    const done = port.apply({ name: call.name, args: call.args }, { author: ADMIN });
    if (!done.ok) throw done.error;
    ids.push(made.minted![0]!);
    expect(done.ops[0]!.primitives[0]).toMatchObject({ op: "add-node", node: { id: made.minted![0] } });
  }
  expect(m).toBe(p);
  return { memory, port, ids };
}

const said = (error: unknown): Said => ({ ok: false, unique: error instanceof NotUniqueError, message: (error as Error).message });

/** Each call in turn, in memory and through the port, each answered. */
function both(asked: readonly Call[]): { readonly memory: Said[]; readonly port: Said[] } {
  const { memory, port, ids } = seeded();
  // `s1`… name the seeded records, in `SEED`'s order.
  const named = (args: Record<string, unknown>) => Object.fromEntries(Object.entries(args).map(([key, value]) => [key, typeof value === "string" && /^s\d$/.test(value) ? ids[Number(value.slice(1)) - 1] : value]));
  const calls = asked.map((call) => ({ ...call, args: named(call.args) }));
  const inMemory = calls.map((call): Said => {
    try {
      memory.apply({ name: call.name, args: call.args as never }, { author: call.as ?? ADMIN });
      return { ok: true };
    } catch (error) {
      return said(error);
    }
  });
  const throughPort = calls.map((call): Said => {
    const done = (port as PortStore<AnySchema>).apply({ name: call.name, args: call.args }, { author: call.as ?? ADMIN });
    return done.ok ? { ok: true } : said(done.error);
  });
  return { memory: inMemory, port: throughPort };
}

const add = (args: Record<string, unknown>, as?: Principal): Call => ({ name: "add-supplier", args: { region: "north", ...args }, ...(as ? { as } : {}) });

const ROWS: readonly { readonly row: string; readonly calls: readonly Call[]; readonly last: "allowed" | "refused" }[] = [
  { row: "a name that differs only in case is refused", calls: [add({ name: "acme" })], last: "refused" },
  { row: "a name that differs only in accents is refused", calls: [add({ name: "Ácme" })], last: "refused" },
  { row: "a name that differs only in spacing is refused", calls: [add({ name: "  ACME " })], last: "refused" },
  { row: "a name in compatibility forms is refused", calls: [add({ name: "Ａｃｍｅ" })], last: "refused" },
  { row: "a name with a space inside is another name", calls: [add({ name: "Ac me" })], last: "allowed" },
  { row: "digits compare as written: Unit A-1 beside Unit A-01 is allowed", calls: [add({ name: "Unit A-1" })], last: "allowed" },
  { row: "as written, a code that differs in case is allowed", calls: [add({ name: "Other", code: "a-01" })], last: "allowed" },
  { row: "as written, the same code is refused", calls: [add({ name: "Other", code: "A-01" })], last: "refused" },
  { row: "as written, digits differ: A-1 beside A-01 is allowed", calls: [add({ name: "Other", code: "A-1" })], last: "allowed" },
  { row: "a number held by another record is refused", calls: [add({ name: "Other", seats: 5 })], last: "refused" },
  { row: "another number is allowed", calls: [add({ name: "Other", seats: 6 })], last: "allowed" },
  { row: "a blank code holds nothing, twice over", calls: [add({ name: "One", code: "" }), add({ name: "Two", code: "  " })], last: "allowed" },
  { row: "a record renamed by case alone keeps its own name", calls: [{ name: "edit-supplier", args: { id: "s1", name: "ACME" } }], last: "allowed" },
  { row: "renaming one record to another's name is refused", calls: [{ name: "edit-supplier", args: { id: "s3", name: "acme" } }], last: "refused" },
  { row: "an edit that leaves the unique fields alone is allowed", calls: [{ name: "edit-supplier", args: { id: "s1", note: "called" } }], last: "allowed" },
  { row: "an archived record holds no value", calls: [{ name: "archive-supplier", args: { id: "s4" } }, add({ name: "retired" })], last: "allowed" },
  { row: "a record brought back holding a value another now holds is refused", calls: [{ name: "archive-supplier", args: { id: "s4" } }, add({ name: "retired" }), { name: "unarchive-supplier", args: { id: "s4" } }], last: "refused" },
  { row: "a value made by an earlier act in the same run is held", calls: [add({ name: "Zed" }), add({ name: "zed" })], last: "refused" },
  { row: "a value a seat may not see is still held", calls: [add({ name: "bloom & co" }, MEMBER)], last: "refused" },
  { row: "renaming an unrelated record to a name held past the working set, by case, is refused", calls: [{ name: "edit-supplier", args: { id: "s4", name: "ACME" } }], last: "refused" },
  { row: "renaming an unrelated record to a name held past the working set, by accents and spacing, is refused", calls: [{ name: "edit-supplier", args: { id: "s4", name: " Ácme  " } }], last: "refused" },
  { row: "renaming an unrelated record to a code held past the working set, as written, is refused", calls: [{ name: "edit-supplier", args: { id: "s4", code: "B-1" } }], last: "refused" },
  { row: "renaming an unrelated record to a code that differs in case is allowed", calls: [{ name: "edit-supplier", args: { id: "s4", code: "b-1" } }], last: "allowed" },
  { row: "renaming an unrelated record to a seat count held past the working set is refused", calls: [{ name: "edit-supplier", args: { id: "s4", seats: 5 } }], last: "refused" },
  { row: "digits as written past the working set: Unit A-1 beside Unit A-01 is allowed", calls: [{ name: "edit-supplier", args: { id: "s4", name: "Unit A-1" } }], last: "allowed" },
  { row: "a name a seat may not see, held past the working set, is still held", calls: [{ name: "edit-supplier", args: { id: "s4", name: "BLOOM & CO" }, as: MEMBER }], last: "refused" },
  { row: "the small sharp s is the capital's name: ß beside ẞ is refused", calls: [{ name: "edit-supplier", args: { id: "s4", name: "ß" } }], last: "refused" },
  { row: "ss is another name than ẞ", calls: [{ name: "edit-supplier", args: { id: "s4", name: "SS" } }], last: "allowed" },
  { row: "a unique text past 512 characters is refused", calls: [add({ name: "Long", code: "x".repeat(513) })], last: "refused" },
];

describe("a unique field is held alike in memory and through a port", () => {
  for (const { row, calls, last } of ROWS) {
    it(row, () => {
      const { memory, port } = both(calls);
      expect(port).toEqual(memory);
      for (const answer of memory.slice(0, -1)) expect(answer).toEqual({ ok: true });
      const final = memory.at(-1)!;
      expect(final.ok, JSON.stringify(final)).toBe(last === "allowed");
      if (!final.ok) expect(final.unique).toBe(true);
    });
  }

  it("two acts committed in one group through the port: the second is held to what the first wrote", () => {
    const { port } = seeded();
    const results = port.commit([
      { act: { name: "add-supplier", args: { name: "Zed", region: "north" } }, author: ADMIN },
      { act: { name: "add-supplier", args: { name: "ZED", region: "south" } }, author: MEMBER },
    ]);
    expect(results.map((one) => one.ok)).toEqual([true, false]);
    expect((results[1] as { error: unknown }).error).toBeInstanceOf(NotUniqueError);
  });

  it("a refusal says the value the act wrote, and nothing of the record that holds it", () => {
    const { memory } = both([add({ name: "bloom & co" }, MEMBER)]);
    const final = memory[0] as Extract<Said, { ok: false }>;
    expect(final.message).toContain('"bloom & co"');
    expect(final.message).not.toMatch(/Bloom|second|B-1/);
  });

  it("records that shared a value before it was unique are each a finding, and are not refused for an edit elsewhere", () => {
    const declared = app();
    const nodes = [
      { id: "a", kind: "supplier", name: "Acme", region: "north" },
      { id: "b", kind: "supplier", name: "ACME ", region: "north" },
      { id: "c", kind: "supplier", name: "Unit A-1", region: "north" },
      { id: "d", kind: "supplier", name: "Unit A-01", region: "north" },
    ];
    const findings = validateGraph({ schema: declared.schema }, { nodes, edges: [] } as never).filter((one) => one.code === "unique-shared");
    expect(findings.map((one) => [one.id, one.detail])).toEqual([
      ["a", "name"],
      ["b", "name"],
    ]);
    const store = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], snapshot: { nodes, edges: [] } as never, now: () => NOW });
    expect(() => store.apply({ name: "edit-supplier", args: { id: "b", note: "the same firm" } as never })).not.toThrow();
    expect(() => store.apply({ name: "edit-supplier", args: { id: "c", name: "acme" } as never })).toThrow(NotUniqueError);
  });
});
