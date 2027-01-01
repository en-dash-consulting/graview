import { describe, expect, it } from "vitest";
import { NotUniqueError, Store, validateGraph, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { memoryPort, openPortStore, type PortStore } from "@graview/core/storage";
import { uniqueWithin } from "@graview/core/storage/unique-within";
import { uniqueKeyOf } from "../packages/core/src/unique.js";

/*
 * A `unique` FIELD, HELD ALIKE (docs/larger-apps.md, D11, P2.2 to P2.5): the
 * store in memory and the store served through a port refuse and allow the
 * same acts, for the same reasons, in the same words. Text compares as a
 * name does (case, accents, compatibility forms and spacing aside, digits as
 * written); `{ asWritten: true }` compares it exactly; a number by value.
 * Held `within: "sight"`, a value is held only among the records the
 * writing seat sees, with the field in sight, and both stores judge that
 * sight alike.
 */

const NOW = "2026-06-01T12:00:00.000Z";
const ADMIN: Principal = { kind: "human", id: "seat-admin", roles: ["admin"] };
const MEMBER: Principal = { kind: "human", id: "seat-member", roles: ["member"] };
/** Sees only the suppliers it made. */
const MAKER: Principal = { kind: "human", id: "seat-maker", roles: ["maker"] };

/** Where `name` and `code` are held unique: across the app, unsaid, or within the writer's sight. */
type Within = "app" | "sight";

function document(within: Within = "app") {
  const held = (said: Record<string, unknown>) => (within === "sight" ? { ...said, within: "sight" } : Object.keys(said).length === 0 ? true : said);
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
          name: { type: "string", required: true, unique: held({}) },
          code: { type: "text", unique: held({ asWritten: true }) },
          seats: { type: "number", unique: true },
          note: { type: "string" },
          region: { type: "enum", options: ["north", "south"], default: "north", required: true },
        },
      },
    },
    acts: {
      "add-supplier": { title: "Add a supplier", creates: "supplier" },
    },
    roles: ["admin", "member", "maker"],
    policy: {
      grants: [{ roles: ["admin", "member", "maker"], mutations: "*" }],
      sees: [
        { roles: ["admin"], kinds: ["supplier"] },
        { roles: ["member"], kinds: ["supplier"], where: { field: "region", is: ["north"] } },
        { roles: ["maker"], kinds: ["supplier"], own: true },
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

function app(within: Within = "app"): GraviewApp<AnySchema> {
  const compiled = compileDocument(document(within));
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
}

/** The app seeded alike in memory and through a port, and the ids each seeded record took (the same in both), by its place in `SEED`. */
function seeded(within: Within = "app") {
  const declared = app(within);
  let m = 0;
  let p = 0;
  const memory = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], ...(declared.policy ? { policy: declared.policy } : {}), now: () => NOW, ids: () => `s${++m}` });
  const port = openPortStore<AnySchema>({ parts: [uniqueWithin], port: memoryPort(), app: declared, now: () => NOW, ids: () => `s${++p}` });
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
function both(asked: readonly Call[], within: Within = "app"): { readonly memory: Said[]; readonly port: Said[] } {
  const { memory, port, ids } = seeded(within);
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
  { row: "a value held by a supplier only a seat's own sight leaves out is still held", calls: [add({ name: "acme" }, MAKER)], last: "refused" },
];

/*
 * HELD WITHIN THE WRITER'S SIGHT: the same acts, `name` and `code` held
 * `within: "sight"` (the number still across the app). A holder the seat
 * does not see, or whose field it is not shown, is not counted; one it
 * sees is, through the port past the working set too.
 */
const ROWS_WITHIN: readonly { readonly row: string; readonly calls: readonly Call[]; readonly last: "allowed" | "refused" }[] = [
  { row: "a name held only by a supplier the seat does not see is allowed", calls: [add({ name: "bloom & co" }, MEMBER)], last: "allowed" },
  { row: "a name held by a supplier the seat sees is refused", calls: [add({ name: "acme" }, MEMBER)], last: "refused" },
  { row: "a seat that sees every supplier is refused a name any holds", calls: [add({ name: "bloom & co" })], last: "refused" },
  { row: "past the working set, a name only an unseen supplier holds is allowed", calls: [{ name: "edit-supplier", args: { id: "s4", name: "BLOOM & CO" }, as: MEMBER }], last: "allowed" },
  { row: "past the working set, a name a seen supplier holds is refused", calls: [{ name: "edit-supplier", args: { id: "s4", name: " Ácme " }, as: MEMBER }], last: "refused" },
  { row: "a seat that sees its own suppliers alone may take a name another's holds", calls: [add({ name: "Acme" }, MAKER)], last: "allowed" },
  { row: "a seat that sees its own suppliers alone is refused a name its own holds", calls: [add({ name: "Mine" }, MAKER), add({ name: "mine" }, MAKER)], last: "refused" },
  { row: "a name taken where the writer did not see is refused to a seat that sees both", calls: [add({ name: "Acme" }, MAKER), { name: "edit-supplier", args: { id: "s3", name: "ACME" } }], last: "refused" },
  { row: "as written within sight, a code a seen supplier holds is refused", calls: [add({ name: "Other", code: "A-01" }, MEMBER)], last: "refused" },
  { row: "as written within sight, a code only an unseen supplier holds is allowed", calls: [add({ name: "Other", code: "B-1" }, MEMBER)], last: "allowed" },
  { row: "a supplier moved out of the seat's sight no longer holds its name against it", calls: [{ name: "edit-supplier", args: { id: "s1", region: "south" } }, add({ name: "acme" }, MEMBER)], last: "allowed" },
  { row: "a number held across the app is still held from a narrow seat", calls: [add({ name: "Other", seats: 5 }, MAKER)], last: "refused" },
  { row: "a supplier moved into the seat's sight holds its name against it, past the working set", calls: [{ name: "edit-supplier", args: { id: "s2", region: "north" } }, { name: "edit-supplier", args: { id: "s4", name: "bloom & co" }, as: MEMBER }], last: "refused" },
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

  for (const { row, calls, last } of ROWS_WITHIN) {
    it(`within sight: ${row}`, () => {
      const { memory, port } = both(calls, "sight");
      expect(port).toEqual(memory);
      for (const answer of memory.slice(0, -1)) expect(answer, JSON.stringify(memory)).toEqual({ ok: true });
      const final = memory.at(-1)!;
      expect(final.ok, JSON.stringify(final)).toBe(last === "allowed");
      if (!final.ok) expect(final.unique).toBe(true);
    });
  }

  it("within sight, two acts committed in one group through the port: a seat that does not see the first may write its value", () => {
    const { port } = seeded("sight");
    const results = port.commit([
      { act: { name: "add-supplier", args: { name: "Zed", region: "south" } }, author: ADMIN },
      { act: { name: "add-supplier", args: { name: "ZED", region: "north" } }, author: MEMBER },
      { act: { name: "add-supplier", args: { name: "zed ", region: "north" } }, author: MEMBER },
    ]);
    expect(results.map((one) => one.ok)).toEqual([true, true, false]);
    expect((results[2] as { error: unknown }).error).toBeInstanceOf(NotUniqueError);
  });

  it("within sight, records that share a value are no finding: each seat may hold its own", () => {
    const declared = app("sight");
    const nodes = [
      { id: "a", kind: "supplier", name: "Acme", region: "north" },
      { id: "b", kind: "supplier", name: "ACME ", region: "south" },
    ];
    expect(validateGraph({ schema: declared.schema }, { nodes, edges: [] } as never).filter((one) => one.code === "unique-shared")).toEqual([]);
  });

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

  it("held within sight, a refusal still says only the value the act wrote", () => {
    const { memory, port } = both([{ name: "edit-supplier", args: { id: "s4", name: " Ácme " }, as: MEMBER }], "sight");
    const final = memory[0] as Extract<Said, { ok: false }>;
    expect(port[0]).toEqual(final);
    expect(final.message).toContain('" Ácme "');
    expect(final.message).not.toMatch(/Acme|first|A-01|s1/);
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

/*
 * WHO HOLDS EACH VALUE, KEPT (`Graph.uniqueHolders`): the memory store looks
 * a value up rather than reading the kind. Every write path keeps it — an
 * act, an undo, a host's primitives, a text spliced, archive and bring back,
 * a change of kind, a change refused and put back — and on each a store that
 * keeps it answers as one that reads the kind whole, and what it keeps is
 * what the kind holds.
 */
describe("who holds each unique value is kept alike on every write path", () => {
  const twoKinds = () => {
    const kind = (noun: string) => ({ noun, plural: `${noun}s`, fields: { name: { type: "string", required: true, unique: true }, code: { type: "text", unique: { asWritten: true } }, seats: { type: "number", unique: true } } });
    const compiled = compileDocument({ format: "graview-document", formatVersion: 2, name: "Two", kinds: { supplier: kind("supplier"), vendor: kind("vendor") }, acts: { "add-supplier": { title: "Add a supplier", creates: "supplier" }, "add-vendor": { title: "Add a vendor", creates: "vendor" } } });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    return compiled.app as GraviewApp<AnySchema>;
  };
  type Step = (store: Store<AnySchema>, made: string[]) => void;
  const act = (name: string, args: Record<string, unknown>): Step => (store, made) => {
    const done = store.apply({ name, args: Object.fromEntries(Object.entries(args).map(([key, value]) => [key, typeof value === "string" && /^#\d$/.test(value) ? made[Number(value.slice(1))] : value])) as never });
    if (done.minted?.[0]) made.push(done.minted[0]);
    batches.set(store, [...(batches.get(store) ?? []), done.batch]);
  };
  const batches = new WeakMap<Store<AnySchema>, string[]>();
  const undoLast: Step = (store) => {
    const kept = batches.get(store)!;
    store.undo(kept.pop()!);
  };
  const primitives = (list: (made: string[]) => unknown[]): Step => (store, made) => {
    store.applyPrimitives(list(made) as never, { author: ADMIN });
  };
  const VALUES = ["acme", "Acme", "ACME ", "Zed", "A-01", "a-01", 5, 6];

  /** The answer of each step in turn, and after each, whether what the store keeps is what its kinds hold. */
  const run = (steps: readonly Step[], kept: boolean) => {
    const declared = twoKinds();
    let n = 0;
    const store = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], now: () => NOW, ids: () => `r${++n}` });
    // The judgment as it was before the store kept who holds each value: the kind read whole, each time.
    const readWhole = (kind: string, field: string, asWritten: boolean, key: string) => new Set(store.graph.nodesOfKind(kind).filter((node) => uniqueKeyOf((node as Record<string, unknown>)[field], asWritten) === key).map((node) => node.id));
    if (!kept) (store.graph as unknown as { uniqueHolders: typeof readWhole }).uniqueHolders = readWhole;
    const made: string[] = [];
    return steps.map((step) => {
      let answer: Said = { ok: true };
      try {
        step(store, made);
      } catch (error) {
        answer = said(error);
      }
      if (kept) {
        for (const kind of ["supplier", "vendor"]) {
          for (const [field, asWritten] of [["name", false], ["code", true], ["seats", false]] as const) {
            for (const value of VALUES) {
              const key = uniqueKeyOf(value, asWritten)!;
              expect([...store.graph.uniqueHolders(kind, field, asWritten, key)].sort(), `${kind}.${field} ${String(value)}`).toEqual([...readWhole(kind, field, asWritten, key)].sort());
            }
          }
        }
      }
      return answer;
    });
  };

  const ROWS_KEPT: readonly { readonly row: string; readonly steps: readonly Step[]; readonly last: "allowed" | "refused"; readonly alsoRefused?: number }[] = [
    { row: "an undo of a record's making frees its value", steps: [act("add-supplier", { name: "Acme" }), undoLast, act("add-supplier", { name: "acme" })], last: "allowed" },
    { row: "an undo of a rename holds the old value again", steps: [act("add-supplier", { name: "Acme" }), act("edit-supplier", { id: "#0", name: "Zed" }), undoLast, act("add-supplier", { name: "ACME " })], last: "refused" },
    { row: "an undo that would bring back a value another now holds is refused", steps: [act("add-supplier", { name: "Acme" }), act("edit-supplier", { id: "#0", name: "Zed" }), act("add-supplier", { name: "acme" }), (store) => store.undo(batches.get(store)!.at(-2)!)], last: "refused" },
    { row: "archived, a record holds nothing; brought back, it holds its value again", steps: [act("add-supplier", { name: "Acme", seats: 5 }), act("archive-supplier", { id: "#0" }), act("add-vendor", { name: "Acme" }), act("unarchive-supplier", { id: "#0" }), act("add-supplier", { name: "Other", seats: 5 })], last: "refused" },
    { row: "an undo of an archive brings the value back with the record", steps: [act("add-supplier", { name: "Acme" }), act("archive-supplier", { id: "#0" }), undoLast, act("add-supplier", { name: "acme" })], last: "refused" },
    { row: "a record that changes kind takes its value with it, out of the kind it left", steps: [act("add-supplier", { name: "Acme", code: "A-01" }), primitives((made) => [{ op: "patch-node", id: made[0], before: { kind: "supplier" }, after: { kind: "vendor" } }]), act("add-supplier", { name: "acme", code: "A-01" })], last: "allowed" },
    { row: "a record that changes kind holds its value in the kind it joined", steps: [act("add-supplier", { name: "Acme" }), primitives((made) => [{ op: "patch-node", id: made[0], before: { kind: "supplier" }, after: { kind: "vendor" } }]), act("add-vendor", { name: "ACME " })], last: "refused" },
    { row: "a record that changes kind into a value its new kind holds is refused, and put back", steps: [act("add-supplier", { name: "Acme" }), act("add-vendor", { name: "acme" }), primitives((made) => [{ op: "patch-node", id: made[0], before: { kind: "supplier" }, after: { kind: "vendor" } }]), act("add-supplier", { name: "Acme" })], last: "refused", alsoRefused: 2 },
    { row: "a rename refused is put back: the old value is held and the asked one is free", steps: [act("add-supplier", { name: "Acme" }), act("add-supplier", { name: "Zed" }), act("edit-supplier", { id: "#1", name: "acme" }), act("add-supplier", { name: "zed" })], last: "refused", alsoRefused: 2 },
    { row: "a host's primitives that make and remove a record keep who holds its value", steps: [primitives(() => [{ op: "add-node", node: { id: "h1", kind: "supplier", name: "Acme" } }]), primitives(() => [{ op: "remove-node", node: { id: "h1", kind: "supplier", name: "Acme" } }]), act("add-supplier", { name: "acme" })], last: "allowed" },
    { row: "a text spliced into another value moves who holds it", steps: [act("add-supplier", { name: "Acme", code: "A-01" }), primitives((made) => [{ op: "splice-text", id: made[0], field: "code", at: 0, removed: "A", inserted: "B" }]), act("add-supplier", { name: "Other", code: "A-01" })], last: "allowed" },
    { row: "a text spliced into a value held is refused", steps: [act("add-supplier", { name: "Acme", code: "A-01" }), act("add-supplier", { name: "Other", code: "B-01" }), primitives((made) => [{ op: "splice-text", id: made[1], field: "code", at: 0, removed: "B", inserted: "A" }])], last: "refused" },
  ];

  it("a kind the host keeps is read as it stands at each revision: a value it comes to hold is held, and one it lets go is free", () => {
    const declared = twoKinds();
    const store = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], now: () => NOW });
    let records: { id: string; kind: string; name: string }[] = [{ id: "h1", kind: "vendor", name: "Acme" }];
    let revision = 1;
    store.graph.holdFromHost({ kinds: new Set(["vendor"]), get revision() { return revision; }, nodesOfKind: (kind) => records.filter((one) => one.kind === kind), getNode: (id) => records.find((one) => one.id === id) });
    expect([...store.graph.uniqueHolders("vendor", "name", false, uniqueKeyOf("acme", false)!)]).toEqual(["h1"]);
    records = [{ id: "h2", kind: "vendor", name: "Zed" }];
    revision = 2;
    expect([...store.graph.uniqueHolders("vendor", "name", false, uniqueKeyOf("acme", false)!)]).toEqual([]);
    expect([...store.graph.uniqueHolders("vendor", "name", false, uniqueKeyOf("ZED ", false)!)]).toEqual(["h2"]);
  });

  for (const { row, steps, last, alsoRefused } of ROWS_KEPT) {
    it(row, () => {
      const kept = run(steps, true);
      expect(kept).toEqual(run(steps, false));
      kept.slice(0, -1).forEach((answer, at) => (at === alsoRefused ? expect(answer).toMatchObject({ ok: false, unique: true }) : expect(answer, JSON.stringify(kept)).toEqual({ ok: true })));
      const final = kept.at(-1)!;
      expect(final.ok, JSON.stringify(final)).toBe(last === "allowed");
      if (!final.ok) expect(final.unique).toBe(true);
    });
  }
});

describe("a value held within sight is judged among many holders alike in memory and through a port", () => {
  /** `count` south suppliers a seat that sees the north alone made, named in turn "x", "X" and "x " (three ways of writing one name), then the suppliers `after` makes. */
  function crowded(count: number, after: readonly Call[]) {
    const declared = app("sight");
    let m = 0;
    let p = 0;
    const memory = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], ...(declared.policy ? { policy: declared.policy } : {}), now: () => NOW, ids: () => `s${++m}` });
    const port = openPortStore<AnySchema>({ parts: [uniqueWithin], port: memoryPort(), app: declared, now: () => NOW, ids: () => `s${++p}` });
    const calls: Call[] = [...Array.from({ length: count }, (_, at) => add({ name: ["x", "X", "x "][at % 3]!, note: `n${at}`, region: "south" }, MEMBER)), ...after];
    for (const call of calls) {
      memory.apply({ name: call.name, args: call.args as never }, { author: call.as ?? ADMIN });
      const done = port.apply({ name: call.name, args: call.args }, { author: call.as ?? ADMIN });
      if (!done.ok) throw done.error;
    }
    return { memory, port };
  }

  const answers = (memory: Store<AnySchema>, port: PortStore<AnySchema>, call: Call) => {
    let inMemory: Said = { ok: true };
    try {
      memory.apply({ name: call.name, args: call.args as never }, { author: call.as ?? ADMIN });
    } catch (error) {
      inMemory = said(error);
    }
    const done = port.apply({ name: call.name, args: call.args }, { author: call.as ?? ADMIN });
    return { memory: inMemory, port: done.ok ? ({ ok: true } as Said) : said(done.error) };
  };

  for (const [row, after, call, last] of [
    ["a seat that sees by a where may take a name only suppliers it does not see hold", [], add({ name: "X" }, MEMBER), true],
    ["a seat that sees by a where is refused a name the last supplier holds, the one it sees", [add({ name: "X ", note: "seen" }, MEMBER)], add({ name: "x" }, MEMBER), false],
    ["a seat that sees its own may take a name only others' suppliers hold", [add({ name: "y" }, MAKER)], add({ name: "x" }, MAKER), true],
    ["a seat that sees its own is refused a name the last supplier holds, its own", [add({ name: "X", note: "mine" }, MAKER)], add({ name: "x" }, MAKER), false],
  ] as const) {
    it(row, () => {
      const { memory, port } = crowded(150, after);
      const said = answers(memory, port as PortStore<AnySchema>, call);
      expect(said.port).toEqual(said.memory);
      expect(said.memory.ok).toBe(last);
    });
  }

  it("two acts committed in one group through the port: the second is held to a supplier the first moved into its writer's sight", () => {
    const { port } = seeded("sight");
    const bloom = port.listPage(ADMIN, { kind: "supplier", limit: 10 }).items.find((one) => (one as { name?: string }).name === "Bloom & Co")!;
    const retired = port.listPage(ADMIN, { kind: "supplier", limit: 10 }).items.find((one) => (one as { name?: string }).name === "Retired")!;
    const results = port.commit([
      { act: { name: "edit-supplier", args: { id: bloom.id, region: "north" } }, author: ADMIN },
      { act: { name: "edit-supplier", args: { id: retired.id, name: "bloom & co" } }, author: MEMBER },
    ]);
    expect(results.map((one) => one.ok)).toEqual([true, false]);
    expect((results[1] as { error: unknown }).error).toBeInstanceOf(NotUniqueError);
  });
});

describe("a change several seats wrote judges each value by the seat that wrote it", () => {
  function store() {
    const declared = app("sight");
    return new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], ...(declared.policy ? { policy: declared.policy } : {}), now: () => NOW, snapshot: { nodes: [{ id: "south", kind: "supplier", name: "Zed", region: "south" }], edges: [] } as never });
  }
  const made = (author: Principal, id: string, name: string) => ({ author, intent: `Add ${name}`, primitives: [{ op: "add-node" as const, node: { id, kind: "supplier", name, region: "north" } as never }] });

  it("a value one author sees held is refused, though another author of the change does not see it", () => {
    expect(() => store().append([made(MEMBER, "a", "Other"), made(ADMIN, "b", "zed")])).toThrow(NotUniqueError);
  });

  it("a value only its own author does not see held is allowed, whoever else wrote the change", () => {
    expect(() => store().append([made(ADMIN, "a", "Other"), made(MEMBER, "b", "zed")])).not.toThrow();
  });
});

/*
 * HELD WITHIN A RELATION (`unique: { within: "team" }`): two tickets linked
 * to the same team can't share a key, whoever writes it, so a per-team key
 * is a real rule; two teams can each hold one. Tickets linked to no team
 * are one scope among themselves. A link changed is judged as a value
 * changed: a move into a team that holds the key is refused. The store in
 * memory and the store through a port answer alike, a holder past an act's
 * working set included.
 */
describe("a value held within a relation is held per scope alike in memory and through a port", () => {
  const tickets = {
    format: "graview-document",
    formatVersion: 2,
    name: "Tickets",
    kinds: {
      team: { noun: "team", plural: "teams", fields: { name: { type: "string", required: true } } },
      ticket: {
        noun: "ticket",
        plural: "tickets",
        // Labeled, and its ids minted, by another field, so an act's working set never holds a record for its key.
        label: "{note}",
        fields: {
          note: { type: "string", required: true },
          key: { type: "string", required: true, unique: { within: "team" } },
          code: { type: "text", unique: { asWritten: true, within: "team" } },
          slot: { type: "number", unique: { within: "squads" } },
        },
        edges: {
          team: { to: ["team"], cardinality: "one", inverse: "tickets" },
          // A ticket may be in several squads, and is held in each.
          squads: { to: ["team"], cardinality: "many", inverse: "squad tickets" },
          // Another relation, which loads a holder into an act's working set without its links.
          blocks: { to: ["ticket"], cardinality: "many", inverse: "blocked by" },
        },
      },
    },
    acts: {
      "add-team": { title: "Add a team", creates: "team" },
      "add-ticket": { title: "Add a ticket", creates: "ticket" },
      "add-team-ticket": {
        title: "Add a ticket to the team",
        on: "team",
        args: { note: { type: "string", required: true }, key: { type: "string", required: true }, code: { type: "text" } },
        effects: [{ create: "ticket", as: "made", set: { note: "$note", key: "$key", code: "$code" } }, { connect: "team", from: "$made", to: "$subject" }],
      },
      "move-ticket": { title: "Move to a team", on: "ticket", connects: "team", replaces: true },
      "leave-team": { title: "Leave the team", on: "ticket", severs: "team" },
      "join-squad": { title: "Join a squad", on: "ticket", connects: "squads" },
      "block": { title: "Block another ticket", on: "ticket", connects: "blocks" },
    },
  };
  const declared = () => {
    const compiled = compileDocument(tickets);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    return compiled.app as GraviewApp<AnySchema>;
  };
  let notes = 0;
  /** A ticket made in the team `to` names, or in none, with a note of its own unless one is given: its id is minted from the note, so ids never step past each other. */
  function ticket({ to, ...given }: Record<string, unknown>): Call {
    const args = { note: `t${++notes}`, ...given };
    return to === undefined ? { name: "add-ticket", args } : { name: "add-team-ticket", args: { ...args, id: to } };
  }
  // @1 Red, @2 Blue; @3 "A-1" in Red, s4 "B-1" in Blue, s5 "C-1" in no team.
  const SEEDED: readonly Call[] = [
    { name: "add-team", args: { name: "Red" } },
    { name: "add-team", args: { name: "Blue" } },
    ticket({ key: "A-1", note: "third", code: "X", to: "@1" }),
    ticket({ key: "B-1", note: "fourth", to: "@2" }),
    ticket({ key: "C-1", note: "fifth" }),
  ];

  function run(calls: readonly Call[]) {
    const app = declared();
    let m = 0;
    let p = 0;
    const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], now: () => NOW, ids: () => `s${++m}` });
    const port = openPortStore<AnySchema>({ parts: [uniqueWithin], port: memoryPort(), app, now: () => NOW, ids: () => `s${++p}` });
    // `@1`… name the records made so far, in the order they were made (the same in both stores).
    const made: string[] = [];
    const answer = (asked: Call) => {
      const call = { ...asked, args: Object.fromEntries(Object.entries(asked.args).map(([key, value]) => [key, typeof value === "string" && /^@\d+$/.test(value) ? made[Number(value.slice(1)) - 1] : value])) };
      let inMemory: Said = { ok: true };
      try {
        const done = memory.apply({ name: call.name, args: call.args as never }, { author: call.as ?? ADMIN });
        made.push(...(done.minted ?? []).filter((id) => memory.graph.getNode(id) !== undefined));
      } catch (error) {
        inMemory = said(error);
      }
      const done = port.apply({ name: call.name, args: call.args }, { author: call.as ?? ADMIN });
      return { memory: inMemory, port: done.ok ? ({ ok: true } as Said) : said(done.error) };
    };
    for (const call of SEEDED) expect(answer(call)).toEqual({ memory: { ok: true }, port: { ok: true } });
    return { answers: calls.map(answer), memory, port, made };
  }

  const ROWS_SCOPED: readonly { readonly row: string; readonly calls: readonly Call[]; readonly last: "allowed" | "refused" }[] = [
    { row: "two teams can each hold A-1", calls: [ticket({ key: "A-1", to: "@2" })], last: "allowed" },
    { row: "one team can't hold A-1 twice, as a name compares", calls: [ticket({ key: " a-1", to: "@1" })], last: "refused" },
    { row: "as written within a team, a code that differs in case is allowed", calls: [ticket({ key: "Z", code: "x", to: "@1" })], last: "allowed" },
    { row: "as written within a team, the same code is refused", calls: [ticket({ key: "Z", code: "X", to: "@1" })], last: "refused" },
    { row: "a ticket in no team is held among the others in no team", calls: [ticket({ key: "c-1" })], last: "refused" },
    { row: "a ticket in no team may take a key a team holds", calls: [ticket({ key: "A-1" })], last: "allowed" },
    { row: "a ticket in a team may take a key only a ticket in no team holds", calls: [ticket({ key: "C-1", to: "@1" })], last: "allowed" },
    { row: "a move into a team that holds the key is refused", calls: [ticket({ key: "A-1", to: "@2" }), { name: "move-ticket", args: { id: "@3", to: "@2" } }], last: "refused" },
    { row: "a move into a team that does not hold the key is allowed", calls: [{ name: "move-ticket", args: { id: "@3", to: "@2" } }], last: "allowed" },
    { row: "leaving a team for no team is refused where a ticket in no team holds the key", calls: [ticket({ key: "C-1", to: "@1" }), { name: "leave-team", args: { id: "@6", to: "@1" } }], last: "refused" },
    { row: "leaving a team for no team is allowed where no ticket in no team holds the key", calls: [{ name: "leave-team", args: { id: "@3", to: "@1" } }], last: "allowed" },
    { row: "past the working set, a key another ticket of the team holds is refused", calls: [ticket({ key: "Z-9", to: "@2" }), { name: "edit-ticket", args: { id: "@4", key: "z-9" } }], last: "refused" },
    { row: "past the working set, a key only another team holds is allowed", calls: [{ name: "edit-ticket", args: { id: "@4", key: "a-1" } }], last: "allowed" },
    { row: "past the working set, a key a ticket in no team holds is refused to another in no team", calls: [ticket({ key: "D-1" }), { name: "edit-ticket", args: { id: "@5", key: "d-1" } }], last: "refused" },
    { row: "a value a ticket of the team was given by an earlier act is held", calls: [ticket({ key: "Q", to: "@2" }), ticket({ key: "q", to: "@2" })], last: "refused" },
    { row: "an edit that leaves the key and the team alone is allowed", calls: [{ name: "edit-ticket", args: { id: "@3", note: "again" } }], last: "allowed" },
    {
      row: "holders reached only through another relation, each in a team of its own, don't hold the key against a ticket of another team",
      calls: [
        { name: "add-team", args: { name: "Green" } },
        { name: "add-team", args: { name: "Gold" } },
        ticket({ key: "K", to: "@2" }),
        ticket({ key: "K", to: "@6" }),
        ticket({ key: "K", to: "@7" }),
        { name: "block", args: { id: "@3", to: "@8" } },
        { name: "block", args: { id: "@8", to: "@9" } },
        { name: "block", args: { id: "@9", to: "@10" } },
        { name: "edit-ticket", args: { id: "@3", key: "k" } },
      ],
      last: "allowed",
    },
    { row: "a holder reached only through another relation, in the same team, holds the key", calls: [ticket({ key: "K", to: "@1" }), { name: "block", args: { id: "@3", to: "@6" } }, { name: "edit-ticket", args: { id: "@3", key: "k" } }], last: "refused" },
    { row: "removing a team is no move: its tickets keep their keys, though a ticket in no team holds one", calls: [ticket({ key: "C-1", to: "@1" }), { name: "remove-team", args: { id: "@1" } }], last: "allowed" },
    { row: "an archived ticket of the team holds no key", calls: [ticket({ key: "Z", to: "@2" }), { name: "archive-ticket", args: { id: "@6" } }, ticket({ key: "z", to: "@2" })], last: "allowed" },
    { row: "a ticket in two squads is held in each: joining the second where it is taken is refused", calls: [ticket({ key: "S1", slot: 1 }), { name: "join-squad", args: { id: "@6", to: "@1" } }, { name: "join-squad", args: { id: "@6", to: "@2" } }, ticket({ key: "S2", slot: 1 }), { name: "join-squad", args: { id: "@7", to: "@2" } }], last: "refused" },
    { row: "a ticket in two squads leaves a third squad free", calls: [ticket({ key: "S1", slot: 1 }), { name: "join-squad", args: { id: "@6", to: "@1" } }, { name: "join-squad", args: { id: "@6", to: "@2" } }, { name: "add-team", args: { name: "Green" } }, ticket({ key: "S2", slot: 1 }), { name: "join-squad", args: { id: "@8", to: "@7" } }], last: "allowed" },
  ];

  for (const { row, calls, last } of ROWS_SCOPED) {
    it(row, () => {
      const { answers } = run(calls);
      for (const one of answers) expect(one.port).toEqual(one.memory);
      for (const one of answers.slice(0, -1)) expect(one.memory, JSON.stringify(answers)).toEqual({ ok: true });
      const final = answers.at(-1)!.memory;
      expect(final.ok, JSON.stringify(final)).toBe(last === "allowed");
      if (!final.ok) expect(final.unique).toBe(true);
    });
  }

  it("a refusal says the scope, and nothing of the record that holds the value", () => {
    const { answers } = run([ticket({ key: " a-1", to: "@1" }), ticket({ key: "c-1" })]);
    expect(answers.map((one) => one.port)).toEqual(answers.map((one) => one.memory));
    expect(answers[0]!.memory).toMatchObject({ ok: false, unique: true, message: expect.stringContaining('Another ticket in the same team already has the key " a-1"') });
    expect(answers[1]!.memory).toMatchObject({ ok: false, unique: true, message: expect.stringContaining('Another ticket in no team already has the key "c-1"') });
    for (const one of answers) expect((one.memory as { message: string }).message).not.toMatch(/third|fifth|Red|A-1"/);
  });

  it("among many holders of the key across teams, the team's own holder is found alike", () => {
    const calls: Call[] = [];
    for (let at = 0; at < 40; at++) calls.push({ name: "add-team", args: { name: `Team ${at}` } });
    // Teams are @6…@45: each holds "x" once.
    for (let at = 0; at < 40; at++) calls.push(ticket({ key: ["x", "X", "x "][at % 3]!, note: `n${at}`, to: `@${6 + at}` }));
    calls.push(ticket({ key: "X", note: "blue", to: "@2" }), ticket({ key: "x", note: "again", to: "@30" }));
    const { answers } = run(calls);
    for (const [at, one] of answers.entries()) expect(one.port, `${at} ${JSON.stringify(calls[at])}`).toEqual(one.memory);
    expect(answers.slice(0, -1).every((one) => one.memory.ok)).toBe(true);
    expect(answers.at(-1)!.memory).toMatchObject({ ok: false, unique: true });
  });

  it("two acts committed in one group through the port: the second is held within the team the first wrote to", () => {
    const { port, made } = run([]);
    const [red, blue] = made;
    const results = port.commit([
      { act: { name: "add-team-ticket", args: { key: "Zed", note: "z1", id: red } }, author: ADMIN },
      { act: { name: "add-team-ticket", args: { key: "ZED", note: "z2", id: blue } }, author: ADMIN },
      { act: { name: "add-team-ticket", args: { key: "zed ", note: "z3", id: red } }, author: ADMIN },
    ]);
    expect(results.map((one) => one.ok)).toEqual([true, true, false]);
    expect((results[2] as { error: unknown }).error).toBeInstanceOf(NotUniqueError);
  });

  it("records that share a value within one scope are each a finding, and the same value in two scopes is none", () => {
    const app = declared();
    const nodes = [
      { id: "red", kind: "team", name: "Red" },
      { id: "blue", kind: "team", name: "Blue" },
      { id: "a", kind: "ticket", note: "a", key: "A-1" },
      { id: "b", kind: "ticket", note: "b", key: "a-1" },
      { id: "c", kind: "ticket", note: "c", key: "A-1 " },
      { id: "d", kind: "ticket", note: "d", key: "Q" },
      { id: "e", kind: "ticket", note: "e", key: "q" },
    ];
    const edges = [
      { kind: "team", from: "a", to: "red" },
      { kind: "team", from: "b", to: "blue" },
      { kind: "team", from: "c", to: "red" },
    ];
    const findings = validateGraph({ schema: app.schema }, { nodes, edges } as never).filter((one) => one.code === "unique-shared");
    expect(findings.map((one) => one.id)).toEqual(["a", "c", "d", "e"]);
    expect(findings[0]!.message).toContain("in the same team");
    expect(findings[2]!.message).toContain("in no team");
  });
});
