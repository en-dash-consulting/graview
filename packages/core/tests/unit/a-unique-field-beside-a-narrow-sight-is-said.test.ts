import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineApp } from "../../src/app.js";
import { checkApp } from "../../src/cli/check.js";
import { compileDocument } from "../../src/check.js";
import { editDocument, readDocument, toDocument } from "../../src/document/index.js";
import { planMigration } from "../../src/document/migrate.js";
import { defineNode } from "../../src/schema/define-node.js";
import { createSchema } from "../../src/schema/schema.js";
import { NotUniqueError, uniqueFieldsOf } from "../../src/unique.js";
import { Store } from "../../src/store.js";
import type { Principal } from "../../src/permissions/types.js";
import type { AnySchema } from "../../src/schema/schema.js";

const NOW = "2026-06-01T12:00:00.000Z";

/*
 * A FIELD HELD UNIQUE ACROSS THE APP, WRITTEN BY A SEAT THAT SEES ONLY PART
 * OF IT (`unique-beside-a-narrow-sight`): a refusal tells the writer the
 * value is taken, so the checker says which roles may write it while
 * seeing only some records or not the field, and the author chooses
 * `within: "sight"`, `within: "app"`, or who may write it.
 */

type Sees = readonly Record<string, unknown>[];

function suppliers(options: { readonly unique?: unknown; readonly sees?: Sees; readonly grants?: readonly Record<string, unknown>[] } = {}) {
  return {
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
          code: { type: "string", ...(options.unique === false ? {} : { unique: options.unique ?? true }) },
          region: { type: "enum", options: ["north", "south"], default: "north", required: true },
        },
      },
    },
    acts: { "add-supplier": { title: "Add a supplier", creates: "supplier" } },
    roles: ["admin", "member", "maker", "reader"],
    policy: {
      grants: options.grants ?? [{ roles: ["admin", "member", "maker"], mutations: "*" }],
      ...(options.sees ? { sees: options.sees } : {}),
    },
  };
}

const NARROW: Sees = [
  { roles: ["admin"], kinds: ["supplier"] },
  { roles: ["member"], kinds: ["supplier"], where: { field: "region", is: ["north"] } },
  { roles: ["maker"], kinds: ["supplier"], own: true },
  { roles: ["reader"], kinds: ["supplier"], own: true },
];

/** The `unique-beside-a-narrow-sight` findings a document's app is given. */
function said(document: object) {
  const compiled = compileDocument(document);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return checkApp(compiled.app).findings.filter((one) => one.code === "unique-beside-a-narrow-sight");
}

describe("a unique field beside a narrow sight is said", () => {
  it("names each role that may write it while seeing only some records, as a warning", () => {
    const found = said(suppliers({ sees: NARROW }));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ severity: "warning", where: 'defineNode("supplier").unique.code' });
    expect(found[0]!.message).toContain('"maker", "member"');
    expect(found[0]!.message).not.toMatch(/"admin"|"reader"/);
    expect(found[0]!.message).toContain("Whether a code is taken is answered from every supplier, including ones they cannot see. Say where it must be unique.");
    expect(found[0]!.fix).toContain('{ code: { within: "sight" } }');
    expect(found[0]!.fix).toContain('{ code: { within: "app" } }');
  });

  it("is not said where the field says within sight or within the app", () => {
    expect(said(suppliers({ sees: NARROW, unique: { within: "sight" } }))).toEqual([]);
    expect(said(suppliers({ sees: NARROW, unique: { within: "app" } }))).toEqual([]);
  });

  it("is not said where every role that may write it sees every record", () => {
    expect(said(suppliers({ sees: NARROW, grants: [{ roles: ["admin"], mutations: "*" }] }))).toEqual([]);
    expect(said(suppliers())).toEqual([]);
  });

  it("is said of a seat with no role that a grant to everyone lets make the kind", () => {
    const found = said(suppliers({ sees: [{ roles: ["admin"], kinds: ["supplier"] }], grants: [{ roles: "*", mutations: ["add-supplier"] }] }));
    expect(found).toHaveLength(1);
    expect(found[0]!.message).toContain("a seat with no role");
  });

  it("is said of a role that may only set the field, or only set a record aside or remove it, whose undo brings the value back", () => {
    const only = (mutations: readonly string[]) => said(suppliers({ sees: NARROW, grants: [{ roles: ["admin"], mutations: "*" }, { roles: ["member"], mutations }] }));
    expect(only(["edit-supplier"]).map((one) => one.message)).toEqual([expect.stringContaining('and "member" may write it')]);
    expect(only(["archive-supplier"]).map((one) => one.message)).toEqual([expect.stringContaining('and "member" may write it')]);
    expect(only(["remove-supplier"]).map((one) => one.message)).toEqual([expect.stringContaining('and "member" may write it')]);
  });

  it("is said of a role whose undo of its own setting aside is refused for a value another supplier now holds", () => {
    const grants = [
      { roles: ["admin"], mutations: "*" },
      { roles: ["member"], mutations: ["archive-supplier"] },
    ];
    const compiled = compileDocument(suppliers({ sees: NARROW, grants }));
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const app = compiled.app;
    let n = 0;
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, now: () => NOW, ids: () => `s${++n}` });
    const admin: Principal = { kind: "human", id: "a", roles: ["admin"] };
    const member: Principal = { kind: "human", id: "m", roles: ["member"] };
    const made = store.apply({ name: "add-supplier", args: { name: "Acme", code: "A-1", region: "north" } as never }, { author: admin });
    const archived = store.apply({ name: "archive-supplier", args: { id: made.minted![0] } as never }, { author: member });
    store.apply({ name: "add-supplier", args: { name: "Other", code: "a-1", region: "south" } as never }, { author: admin });
    expect(() => store.undo(archived.batch, { author: member } as never)).toThrow(NotUniqueError);
    expect(said(suppliers({ sees: NARROW, grants })).map((one) => one.message)).toEqual([expect.stringContaining('and "member" may write it')]);
  });

  it("holds a value within sight across every record for a seat holding a narrow role beside one that sees every record", () => {
    const sees: Sees = [
      { roles: ["admin"], kinds: ["supplier"] },
      { roles: ["member"], kinds: ["supplier"], where: { field: "region", is: ["north"] } },
    ];
    const compiled = compileDocument(suppliers({ sees, unique: { within: "sight" }, grants: [{ roles: ["admin", "member"], mutations: "*" }] }));
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const open = () => new Store<AnySchema>({ schema: compiled.app.schema, mutations: compiled.app.mutations ?? [], policy: compiled.app.policy!, now: () => NOW, ids: () => "s2", snapshot: { nodes: [{ id: "s1", kind: "supplier", name: "S", code: "X", region: "south" }], edges: [] } as never });
    const both: Principal = { kind: "human", id: "both", roles: ["member", "admin"] };
    const member: Principal = { kind: "human", id: "m", roles: ["member"] };
    expect(open().seenBy(both).graph.nodesOfKind("supplier" as never)).toHaveLength(1);
    expect(() => open().apply({ name: "add-supplier", args: { name: "N", code: "x", region: "north" } as never }, { author: both })).toThrow(NotUniqueError);
    expect(() => open().apply({ name: "add-supplier", args: { name: "N", code: "x", region: "north" } as never }, { author: member })).not.toThrow();
  });

  it("says, as a note, a field held within sight that every seat that may write it sees whole", () => {
    const everyone: Sees = [{ roles: ["admin", "member", "maker", "reader"], kinds: ["supplier"] }];
    const found = (unique: unknown, sees?: Sees) => {
      const compiled = compileDocument(suppliers({ unique, ...(sees ? { sees } : {}) }));
      if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
      return checkApp(compiled.app).findings.filter((one) => one.code === "unique-within-sight-seen-whole");
    };
    expect(found({ within: "sight" }, everyone)).toEqual([expect.objectContaining({ severity: "note", where: 'defineNode("supplier").unique.code' })]);
    expect(found({ within: "sight" }, everyone)[0]!.message).toContain("not reported");
    expect(found({ within: "sight" })).toHaveLength(1);
    expect(found({ within: "sight" }, NARROW)).toEqual([]);
    expect(found({ within: "app" }, everyone)).toEqual([]);
    expect(found(true, everyone)).toEqual([]);
  });

  it("is said of a role that sees every record but not the field", () => {
    const found = said(suppliers({ sees: [{ roles: ["admin"], kinds: ["supplier"] }, { roles: ["member"], kinds: ["supplier"], hide: ["code"] }], grants: [{ roles: ["admin", "member"], mutations: "*" }] }));
    expect(found.map((one) => one.message)).toEqual([expect.stringContaining('and "member" may write it')]);
  });

  it("keeps as written in the choices it offers", () => {
    const found = said(suppliers({ sees: NARROW, unique: { asWritten: true } }));
    expect(found[0]!.fix).toContain('{ code: { asWritten: true, within: "sight" } }');
  });

  it("a TypeScript kind says within alike, and the checker refuses a within it cannot read", () => {
    const vendor = defineNode("vendor", {
      fields: z.object({ name: z.string(), code: z.string().optional(), sku: z.string().optional() }),
      unique: { name: { within: "sight" }, code: { asWritten: true, within: "app" }, sku: { within: 3 } } as never,
    });
    expect(uniqueFieldsOf(vendor as never)).toEqual([
      { field: "code", asWritten: true, within: "app" },
      { field: "name", asWritten: false, within: "sight" },
    ]);
    const codes = checkApp(defineApp({ name: "Vendors", schema: createSchema([vendor] as const) }))
      .findings.filter((one) => one.code.startsWith("unique-"))
      .map((one) => [one.code, one.where]);
    expect(codes).toEqual([
      ["unique-within-sight-seen-whole", 'defineNode("vendor").unique.name'],
      ["unique-shape", 'defineNode("vendor").unique.sku'],
    ]);
  });

  it("a document's within is read, edited and written back", () => {
    const document = readDocument(suppliers({ sees: NARROW })).document!;
    const outcome = editDocument(document, [{ op: "set-unique", kind: "supplier", field: "code", unique: { asWritten: true, within: "sight" } }]);
    if (!outcome.ok) throw new Error(JSON.stringify(outcome.findings));
    expect(outcome.document.kinds["supplier"]!.fields["code"]!.unique).toEqual({ asWritten: true, within: "sight" });
    expect(outcome.said.join(" ")).toContain("another supplier its writer sees");
    const compiled = compileDocument(outcome.document);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    expect((compiled.app.schema.tryDefinition("supplier") as { unique?: unknown }).unique).toEqual({ code: { asWritten: true, within: "sight" } });
    expect(toDocument(compiled.app).document!.kinds["supplier"]!.fields["code"]!.unique).toEqual({ asWritten: true, within: "sight" });
    const across = editDocument(outcome.document, [{ op: "set-unique", kind: "supplier", field: "code", unique: { within: "app" } }]);
    if (!across.ok) throw new Error(JSON.stringify(across.findings));
    expect(across.document.kinds["supplier"]!.fields["code"]!.unique).toEqual({ within: "app" });
    expect(readDocument({ ...suppliers(), kinds: { supplier: { ...suppliers().kinds.supplier, fields: { ...suppliers().kinds.supplier.fields, code: { type: "string", unique: { within: "every where" } } } } } }).document).toBeUndefined();
  });

  it("a field held within sight shares values with no finding, and one then held across the app says them", () => {
    const within = readDocument(suppliers({ unique: { within: "sight" } })).document!;
    const across = readDocument(suppliers({ unique: { within: "app" } })).document!;
    const graph = {
      nodes: [
        { id: "a", kind: "supplier", name: "A", code: "X-1", region: "north" },
        { id: "b", kind: "supplier", name: "B", code: "x-1", region: "south" },
      ],
      edges: [],
    };
    expect(planMigration(readDocument(suppliers({ unique: false })).document!, within, graph).shared).toEqual([]);
    expect(planMigration(within, across, graph).shared).toEqual([{ kind: "supplier", field: "code", asWritten: false, ids: ["a", "b"] }]);
    expect(planMigration(across, across, graph).shared).toEqual([]);
  });
});

/*
 * HELD WITHIN A RELATION (`unique: { within: "team" }`): the relation is one
 * of the kind's own, a keyword is read as itself, a writer's sight through
 * one of the kind's relations is the scope the warning suggests, and a
 * document's edits carry the relation's name.
 */
describe("a unique field held within a relation", () => {
  function tickets(options: { readonly unique?: unknown; readonly relation?: string; readonly sees?: Sees } = {}) {
    const relation = options.relation ?? "assignee";
    return {
      format: "graview-document",
      formatVersion: 2,
      name: "Tickets",
      kinds: {
        person: { noun: "person", plural: "people", people: true, fields: { name: { type: "string", required: true } } },
        ticket: {
          noun: "ticket",
          plural: "tickets",
          fields: { title: { type: "string", required: true }, key: { type: "string", ...(options.unique === false ? {} : { unique: options.unique ?? true }) } },
          edges: { [relation]: { to: ["person"], cardinality: "one", inverse: "tickets" } },
        },
      },
      acts: { "add-ticket": { title: "Add a ticket", creates: "ticket" } },
      roles: ["admin", "member"],
      policy: {
        grants: [{ roles: ["admin", "member"], mutations: "*" }],
        sees: options.sees ?? [
          { roles: ["admin"], kinds: ["ticket", "person"] },
          { roles: ["member"], kinds: ["person"] },
          { roles: ["member"], kinds: ["ticket"], via: relation },
        ],
      },
    };
  }
  const findings = (document: object) => {
    const compiled = compileDocument(document);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    return checkApp(compiled.app).findings.filter((one) => one.code.startsWith("unique-"));
  };

  it("names one of the kind's relations, and a name that is none is an error", () => {
    expect(findings(tickets({ unique: { within: "assignee" } })).filter((one) => one.severity === "error")).toEqual([]);
    const compiled = compileDocument(tickets({ unique: { within: "team" } }));
    expect(compiled.ok).toBe(false);
    const errors = compiled.findings.filter((one) => one.code === "check:unique-within-unknown-relation");
    expect(errors).toEqual([expect.objectContaining({ severity: "error", path: "kinds.ticket.unique.key" })]);
    expect(errors[0]!.fix).toContain('"assignee"');
  });

  it("is warned of beside a narrow sight, and offers no relation as the answer", () => {
    const found = findings(tickets({ unique: { asWritten: true, within: "assignee" } })).filter((one) => one.code === "unique-beside-a-narrow-sight");
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ severity: "warning", where: 'defineNode("ticket").unique.key' });
    expect(found[0]!.message).toContain('Holds "key" unique within each assignee, and "member" may write it');
    expect(found[0]!.message).toContain("including ones they cannot see");
    expect(found[0]!.fix).toContain('{ key: { asWritten: true, within: "sight" } }');
    expect(found[0]!.fix).not.toMatch(/within: "assignee"|within: "app"/);
  });

  it("a field held across the app beside a narrow sight is offered no relation either", () => {
    const found = findings(tickets()).filter((one) => one.code === "unique-beside-a-narrow-sight");
    expect(found).toHaveLength(1);
    expect(found[0]!.fix).not.toContain("assignee");
  });

  it("is not warned of where every writer sees every ticket and its key", () => {
    expect(findings(tickets({ unique: { within: "assignee" }, sees: [{ roles: ["admin", "member"], kinds: ["ticket", "person"] }] }))).toEqual([]);
  });

  it("reads a keyword as itself where the kind has a relation of that name, and says so", () => {
    const found = findings(tickets({ relation: "sight", unique: { within: "sight" }, sees: [{ roles: ["admin", "member"], kinds: ["ticket", "person"] }] }));
    expect(found.map((one) => one.code)).toContain("unique-within-names-a-keyword");
  });

  it("a TypeScript kind says within a relation alike", () => {
    const team = defineNode("team", { fields: z.object({ name: z.string() }) });
    const ticket = defineNode("ticket", { fields: z.object({ key: z.string() }), edges: { team: { to: ["team"] } }, unique: { key: { within: "team" } } } as never);
    expect(uniqueFieldsOf(ticket as never)).toEqual([{ field: "key", asWritten: false, within: "team" }]);
    expect(checkApp(defineApp({ name: "Tickets", schema: createSchema([team, ticket] as const) })).findings.filter((one) => one.code.startsWith("unique-"))).toEqual([]);
  });

  it("a document's edits carry the relation: set, renamed with it, and its removal refused while a field is held within it", () => {
    const document = readDocument(tickets()).document!;
    const set = editDocument(document, [{ op: "set-unique", kind: "ticket", field: "key", unique: { within: "assignee" } }]);
    if (!set.ok) throw new Error(JSON.stringify(set.findings));
    expect(set.said.join(" ")).toContain("within one assignee");
    const compiled = compileDocument(set.document);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    expect(toDocument(compiled.app).document!.kinds["ticket"]!.fields["key"]!.unique).toEqual({ within: "assignee" });
    const renamed = editDocument(set.document, [{ op: "rename-relation", kind: "ticket", relation: "assignee", to: "owner" }]);
    if (!renamed.ok) throw new Error(JSON.stringify(renamed.findings));
    expect(renamed.document.kinds["ticket"]!.fields["key"]!.unique).toEqual({ within: "owner" });
    const removed = editDocument(set.document, [{ op: "remove-relation", kind: "ticket", relation: "assignee" }]);
    expect(removed.ok).toBe(false);
    // Removing the kind the relation leads to would drop the relation too.
    const open = readDocument(tickets({ unique: { within: "assignee" }, sees: [{ roles: ["admin", "member"], kinds: ["ticket", "person"] }] })).document!;
    const gone = editDocument(open, [{ op: "remove-kind", kind: "person" }]);
    expect(JSON.stringify(gone)).toContain('hold their key unique within \\"assignee\\"');
    const held = editDocument(open, [{ op: "set-unique", kind: "ticket", field: "key", unique: true }, { op: "remove-relation", kind: "ticket", relation: "assignee" }]);
    expect(held.ok, JSON.stringify(held)).toBe(true);
  });

  it("a migration that holds a field within a relation says the records that share a value in one scope, and only those", () => {
    const before = readDocument(tickets({ unique: false, sees: [{ roles: ["admin", "member"], kinds: ["ticket", "person"] }] })).document!;
    const after = readDocument(tickets({ unique: { within: "assignee" }, sees: [{ roles: ["admin", "member"], kinds: ["ticket", "person"] }] })).document!;
    const across = readDocument(tickets({ sees: [{ roles: ["admin", "member"], kinds: ["ticket", "person"] }] })).document!;
    const graph = {
      nodes: [
        { id: "ann", kind: "person", name: "Ann" },
        { id: "bo", kind: "person", name: "Bo" },
        { id: "a", kind: "ticket", title: "A", key: "K-1" },
        { id: "b", kind: "ticket", title: "B", key: "k-1" },
        { id: "c", kind: "ticket", title: "C", key: "K-1" },
      ],
      edges: [
        { kind: "assignee", from: "a", to: "ann" },
        { kind: "assignee", from: "b", to: "bo" },
        { kind: "assignee", from: "c", to: "ann" },
      ],
    };
    expect(planMigration(before, after, graph).shared).toEqual([{ kind: "ticket", field: "key", asWritten: false, within: { relation: "assignee", scope: "ann" }, ids: ["a", "c"] }]);
    // Held across the app from within a relation: more is held, and every record that shares the value is said.
    expect(planMigration(after, across, graph).shared).toEqual([{ kind: "ticket", field: "key", asWritten: false, ids: ["a", "b", "c"] }]);
  });
});
