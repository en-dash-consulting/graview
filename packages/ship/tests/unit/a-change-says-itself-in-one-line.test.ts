import { createSchema, defineNode, Store, type Operation } from "@graview/core";
import { changeWords, ticksOf, tickDetails } from "@graview/core/history";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { applySteps, sayStep, stepsMigration, type GraphSnapshot, type MigrationStep } from "../../src/index.js";

/**
 * A CHANGE SAYS ITSELF IN ONE LINE. A seed sync that patched 66 records
 * was said as every record's id and every field's key, joined — "trunk-
 * tenant:baycounty is patched: reactTaxForms; …" — and the timeline showed
 * that wall whole. Now it is counted by kind, in the declaration's words,
 * and the store's ids and keys stay the store's.
 */
const fields = z.object({ name: z.string(), reactTaxForms: z.number().optional(), reactForms: z.number().optional() });
const display = { labels: { reactTaxForms: "Tax form classes", reactForms: "Form classes not ready" } };
const tenant = defineNode("trunk-tenant", { fields, plural: "tenants", noun: "tenant", display, label: (node) => String(node.name) });
const branch = defineNode("migration-branch", { fields, plural: "migration branches", noun: "migration branch", display, label: (node) => String(node.name) });
const schema = createSchema([tenant, branch]);

const tenants = Array.from({ length: 52 }, (_, i) => ({ id: `trunk-tenant:county${i}`, kind: "trunk-tenant", name: `county${i}` }));
const branches = Array.from({ length: 14 }, (_, i) => ({ id: `migration-branch:migrate-town${i}`, kind: "migration-branch", name: `migrate/town${i}` }));
const snapshot: GraphSnapshot = { nodes: [...tenants, ...branches] as never, edges: [] };
/** Every record's tax forms, and the branches' forms too: 66 records of two kinds. */
const steps: MigrationStep[] = [
  ...tenants.map((node) => ({ what: "patch-node" as const, id: node.id, fields: { reactTaxForms: 3 } })),
  ...branches.map((node) => ({ what: "patch-node" as const, id: node.id, fields: { reactForms: 2, reactTaxForms: 1 } })),
];
const LINE = "Changed tax form classes and form classes not ready on 52 tenants and 14 migration branches";

describe("a change of 66 records of two kinds", () => {
  it("lands as one sentence counted by kind, in the declaration's words", () => {
    const store = new Store({ schema, snapshot: snapshot as never });
    const landed = applySteps(store, steps)!;
    expect(landed.intent).toBe(LINE);
    expect(ticksOf(store).at(-1)!.said).toBe(LINE);
  });

  it("is said in one line on the timeline though its log kept every id (a store synced before this)", () => {
    const store = new Store({ schema, snapshot: snapshot as never });
    const landed = applySteps(store, steps, { intent: `seed sync: ${steps.map((step) => sayStep(step)).join("; ")}` })!;
    expect(landed.intent).toMatch(/trunk-tenant:county0 is patched/);
    const tick = ticksOf(store).at(-1)!;
    expect(tick.said).toBe(LINE);
    // The breakdown behind "Details": each kind, its fields by their labels, its records by theirs.
    const details = tickDetails(store, tick);
    expect(details).toHaveLength(2);
    expect(details[0]).toBe("52 tenants: tax form classes (52) — “county0”, “county1”, “county2”, “county3”, “county4” and 47 more");
    expect(details[1]).toMatch(/^14 migration branches: tax form classes \(14\); form classes not ready \(14\) — “migrate\/town0”/);
    for (const line of [tick.said, ...details]) expect(line).not.toMatch(/trunk-tenant:|migration-branch:|reactTaxForms|reactForms/);
  });

  it("keeps a gesture's own short sentence as it was said", () => {
    const store = new Store({ schema, snapshot: snapshot as never });
    applySteps(store, steps.slice(0, 1), { intent: "Counted the tax forms" });
    expect(ticksOf(store).at(-1)!.said).toBe("Counted the tax forms");
  });

  it("names one record by its label, never its id", () => {
    const store = new Store({ schema, snapshot: snapshot as never });
    expect(applySteps(store, steps.slice(0, 1))!.intent).toBe("Changed tax form classes on “county0”");
  });

  it("is a migration's title too: short, with no record's id", () => {
    const migration = stepsMigration({ from: 1, to: 2, steps });
    // Before it runs nothing of the stored graph is known, so its records are counted, not told apart by kind.
    expect(migration.title).toBe("Changed react tax forms and react forms on 66 records");
    expect(stepsMigration({ from: 1, to: 2, steps: steps.slice(0, 1) }).title).toBe("Changed react tax forms on 1 record");
    expect(migration.title).not.toMatch(/county|town/);
  });

  it("cuts a long list to its first few and says how many more", () => {
    const many = defineNode("trunk-tenant", { fields: z.object(Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`field${i}`, z.number().optional()]))), plural: "tenants" });
    const store = new Store({ schema: createSchema([many]), snapshot: { nodes: [{ id: "trunk-tenant:a1", kind: "trunk-tenant" }], edges: [] } as never });
    const landed = applySteps(store, [{ what: "patch-node", id: "trunk-tenant:a1", fields: Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`field${i}`, i])) }]) as Operation;
    expect(landed.intent).toBe("Changed field0, field1 and 4 more fields on 1 trunk tenant");
  });

  it("is counted alone when the kinds and fields will not fit one line", () => {
    const primitives = Array.from({ length: 9 }, (_, i) => ({ op: "add-node" as const, node: { id: `kind${i}:x`, kind: `kind-number-${i}` } as never }));
    const patches = Array.from({ length: 30 }, (_, i) => ({ op: "patch-node" as const, id: `other${i % 9}:y`, before: {}, after: { [`someLongFieldName${i}`]: i } }));
    const node = (id: string) => ({ id, kind: `kind-number-${id.slice(5, 6)}` });
    const { line } = changeWords([...primitives, ...patches, { op: "add-edge", edge: { kind: "holds", from: "kind0:x", to: "kind1:x" } }], { node });
    expect(line).toBe("Added 9 and changed 9 records across 9 kinds; added 1 link");
  });

  it("keeps a gesture that quotes a record whose label is its id, and says no details for one record", () => {
    const store = new Store({ schema, snapshot: { nodes: [{ id: "follow-up", kind: "trunk-tenant", name: "follow-up" }], edges: [] } as never });
    applySteps(store, [{ what: "patch-node", id: "follow-up", fields: { reactTaxForms: 1 } }], { intent: "Counted “follow-up”" });
    const tick = ticksOf(store).at(-1)!;
    expect(tick.said).toBe("Counted “follow-up”");
    expect(tickDetails(store, tick)).toEqual([]);
  });

  it("says again a short sync sentence an old log kept, which named fields by their keys", () => {
    const store = new Store({ schema, snapshot: snapshot as never });
    applySteps(store, steps.slice(0, 1), { intent: "seed sync: settings is patched: reactTaxForms" });
    expect(ticksOf(store).at(-1)!.said).toBe("Changed tax form classes on “county0”");
  });

  it("never names a record “undefined” where its label reads a field it lacks", () => {
    const { line, details } = changeWords([{ op: "add-node", node: { id: "trunk-tenant:a1", kind: "trunk-tenant" } as never }], { schema });
    expect(line).toBe("Added 1 tenant");
    expect(details).toEqual(["Added 1 tenant"]);
  });

  it("keeps a sentence quoting a record whose label is its id after the record is removed", () => {
    const store = new Store({ schema, snapshot: { nodes: [{ id: "follow-up", kind: "trunk-tenant", name: "follow-up" }], edges: [] } as never });
    applySteps(store, [{ what: "patch-node", id: "follow-up", fields: { reactTaxForms: 1 } }], { intent: "Counted “follow-up”", id: "sync:1", batch: "sync:1" });
    applySteps(store, [{ what: "drop-node", id: "follow-up" }], { intent: "Removed “follow-up”", id: "sync:2", batch: "sync:2" });
    expect(ticksOf(store).map((tick) => tick.said)).toEqual(["Counted “follow-up”", "Removed “follow-up”"]);
  });
});
