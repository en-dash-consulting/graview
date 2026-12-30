import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { Graph, repairPlan, seenBy, snapshotHash, Store, validateGraph, type AnySchema, type Author, type GraphSnapshot, type Operation, type Policy, type Principal } from "../../src/index.js";
import { computedValues } from "../../src/document/computed-values.js";
import { arrange } from "../../src/arrange.js";
import { readDateTime } from "../../src/import/index.js";
import { isMoment } from "../../src/days.js";
import { checksMoment, momentFromBefore } from "../../src/moment-from-before.js";

/*
 * A STORED DATETIME THAT AN EARLIER VERSION ACCEPTED STILL LOADS (Graview HQ
 * feature:f-core-datetime-reads-what-it-stored). Up to 0.4.10 a document's
 * `datetime` field took whatever `Date.parse` read, and a job's runs were
 * stored with a `through` of "19592". Since 0.4.11 the field takes only a
 * moment written by its letters. What was stored stays as it was, is read
 * as no date and time, and is said apart from a misfit; only a write that
 * sets the field is held to the strict check.
 */

const made = compileDocument({
  format: "graview-document",
  formatVersion: 2,
  name: "Jobs",
  kinds: {
    "job-run": {
      label: "{name}",
      fields: { name: { type: "string", required: true }, through: { type: "datetime" }, notes: { type: "string" }, status: { type: "enum", options: ["queued", "done"] } },
      computed: { late: { expr: "present(through) && through < '2026-01-01'" }, gap: { expr: "if(present(through), days(through, '2026-12-30'), -1)" } },
    },
    job: { label: "{name}", fields: { name: { type: "string", required: true }, due: { type: "datetime", required: true } } },
  },
  acts: {
    "add-run": { creates: "job-run" },
    "note-run": { on: "job-run", writes: ["notes"] },
    "set-through": { on: "job-run", writes: ["through"] },
  },
  rules: { recent: { title: "A run is recent", over: "job-run", when: "present(through)", require: "through > '2026-01-01'", says: "{name} ran long ago" } },
} as never);
if (!made.ok) throw new Error(JSON.stringify(made.findings.filter((one) => one.severity === "error")));
const app = made.app;

const OLD = "19592";
const snapshot = (): GraphSnapshot => ({
  nodes: [
    { id: "job-run:old", kind: "job-run", name: "Old", through: OLD, status: "done" },
    { id: "job-run:none", kind: "job-run", name: "None", status: "done" },
    { id: "job-run:dated", kind: "job-run", name: "Dated", through: "2026-06-01T00:00:00Z" },
    { id: "job:required", kind: "job", name: "Required", due: OLD },
  ],
  edges: [],
});
const store = () => new Store({ schema: app.schema, mutations: app.mutations, invariants: app.invariants, snapshot: snapshot() } as never) as unknown as Store<AnySchema>;

describe("what an earlier version took", () => {
  it("is the words `Date.parse` read that a date and time field no longer takes, and only a document's date and time field holds it", () => {
    expect(isMoment(OLD)).toBe(false);
    expect(momentFromBefore(OLD)).toBe(true);
    expect(momentFromBefore("2026-06-01T00:00:00Z")).toBe(false);
    expect(momentFromBefore("not a date at all")).toBe(false);
    expect(momentFromBefore(19592)).toBe(false);
    const shape = (app.schema.tryDefinition("job-run")!.fields as unknown as { shape: Record<string, unknown> }).shape;
    expect(checksMoment(shape["through"])).toBe(true);
    expect(checksMoment(shape["notes"])).toBe(false);
  });
});

describe("a stored graph holding one", () => {
  it("loads as it was stored, to the same hash", () => {
    expect(snapshotHash(store().snapshot())).toBe(snapshotHash(snapshot()));
    expect(store().graph.getNode("job-run:old")?.["through"]).toBe(OLD);
  });

  it("is said by validateGraph as a date and time from before, not as a misfit: cleared where optional, kept where required", () => {
    const findings = validateGraph(app, snapshot());
    expect(findings.filter((one) => one.code === "node-shape")).toEqual([]);
    expect(findings.map((one) => [one.code, one.id, one.detail])).toEqual([
      ["moment-from-before", "job-run:old", "through"],
      ["moment-from-before", "job:required", "due"],
    ]);
    expect(findings[0]!.repair?.action).toBe("clear");
    expect(findings[1]!.repair).toBeUndefined();
    expect(store().findings().map((one) => one.code)).toEqual(["moment-from-before", "moment-from-before"]);
    // The clear repairs as any other: the field goes, and the record then fits.
    const plan = repairPlan(findings);
    const graph = Graph.from(app.schema, snapshot() as never);
    expect(plan.said).toEqual(["1 field that no longer fits would be cleared"]);
    graph.applyPrimitives(plan.primitives);
    expect(graph.getNode("job-run:old")?.["through"]).toBeUndefined();
  });

  it("still says a misfit of its record beside it, and what no version took is still a misfit", () => {
    const stored = { nodes: [{ id: "job-run:old", kind: "job-run", name: "Old", through: OLD, status: "lost" }, { id: "job-run:never", kind: "job-run", name: "Never", through: "not a date at all" }], edges: [] };
    const findings = validateGraph(app, stored as never);
    expect(findings.map((one) => [one.code, one.id, one.detail])).toEqual([
      ["node-shape", "job-run:never", "through"],
      ["node-shape", "job-run:old", "status"],
      ["moment-from-before", "job-run:old", "through"],
    ]);
    // The status is cleared alone: the date and time from before does not make the record unfixable.
    expect(findings[1]!.repair).toMatchObject({ action: "clear", primitives: [{ op: "patch-node", after: { status: expect.anything() } }] });
  });
});

describe("a log that wrote one", () => {
  const author: Author = { kind: "human", id: "pat", name: "Pat" };
  const op = (seq: number, primitives: Operation["primitives"]): Operation => ({ id: `op-${seq}`, seq, batch: `b-${seq}`, author, intent: "Change", mutation: null, primitives, reads: [], writes: [], at: `2026-10-0${seq + 1}T09:00:00.000Z` });
  const logged = (status: string) => [
    op(0, [{ op: "add-node", node: { id: "job-run:old", kind: "job-run", name: "Old", through: OLD } as never }]),
    op(1, [{ op: "patch-node", id: "job-run:old", before: {}, after: { notes: "checked" } }]),
    op(2, [{ op: "add-node", node: { id: "job-run:later", kind: "job-run", name: "Later" } as never }]),
    op(3, [{ op: "patch-node", id: "job-run:later", before: {}, after: { through: OLD, status } }]),
  ];

  it("folds and verifies as written, to the same hash", () => {
    const held = new Store({ schema: app.schema, mutations: app.mutations, log: logged("done") } as never) as unknown as Store<AnySchema>;
    expect(held.graph.getNode("job-run:old")).toMatchObject({ through: OLD, notes: "checked" });
    expect(held.graph.getNode("job-run:later")).toMatchObject({ through: OLD, status: "done" });
    expect(held.verify()).toEqual({ ok: true, hash: snapshotHash(held.snapshot()) });
    expect(snapshotHash(held.log.fold(app.schema).snapshot())).toBe(snapshotHash(held.snapshot()));
  });

  it("still does not verify where the op that wrote it was refused for anything else", () => {
    const held = new Store({ schema: app.schema, mutations: app.mutations, log: logged("lost") } as never) as unknown as Store<AnySchema>;
    expect(held.verify()).toMatchObject({ ok: false, reason: expect.stringContaining('op "op-3"') });
  });

  it("verifies where one op adds a record and writes one to it", () => {
    const held = new Store({ schema: app.schema, mutations: app.mutations, log: [op(0, [{ op: "add-node", node: { id: "job-run:both", kind: "job-run", name: "Both" } as never }, { op: "patch-node", id: "job-run:both", before: {}, after: { through: OLD } }])] } as never) as unknown as Store<AnySchema>;
    expect(held.graph.getNode("job-run:both")?.["through"]).toBe(OLD);
    expect(held.verify()).toMatchObject({ ok: true });
  });
});

describe("a write", () => {
  it("to another field of its record is not refused for it, by an act or by an edit's patch", () => {
    const held = store();
    held.apply({ name: "note-run", args: { id: "job-run:old", notes: "checked" } });
    expect(held.graph.getNode("job-run:old")).toMatchObject({ notes: "checked", through: OLD });
    held.graph.applyPrimitives([{ op: "patch-node", id: "job-run:old", before: { status: "done" }, after: { status: "queued" } }] as never);
    expect(held.graph.getNode("job-run:old")).toMatchObject({ status: "queued", through: OLD });
    // A whole record saved, the words from before written again as they are held: not set by the patch.
    held.graph.applyPrimitives([{ op: "patch-node", id: "job-run:old", before: { notes: "checked", through: OLD }, after: { notes: "saved", through: OLD } }] as never);
    expect(held.graph.getNode("job-run:old")).toMatchObject({ notes: "saved", through: OLD });
  });

  it("that replaced it can be undone, which puts it back as it was held", () => {
    const held = store();
    const set = held.apply({ name: "set-through", args: { id: "job-run:old", through: "2026-02-02T00:00:00Z" } });
    expect(held.graph.getNode("job-run:old")?.["through"]).toBe("2026-02-02T00:00:00Z");
    expect(held.previewUndo(set.batch)).toMatchObject({ ok: true });
    held.undo(set.batch);
    expect(held.graph.getNode("job-run:old")?.["through"]).toBe(OLD);
    expect(held.verify()).toMatchObject({ ok: true });
  });

  it("that sets the field to it is refused: an act, an edit's patch, a new record and an import", () => {
    const held = store();
    expect(() => held.apply({ name: "set-through", args: { id: "job-run:dated", through: OLD } })).toThrow(/a date and time like/);
    expect(() => held.apply({ name: "add-run", args: { name: "New", through: OLD } })).toThrow(/a date and time like/);
    expect(() => held.graph.applyPrimitives([{ op: "patch-node", id: "job-run:dated", before: { through: "2026-06-01T00:00:00Z" }, after: { through: OLD } }] as never)).toThrow();
    expect(() => held.graph.applyPrimitives([{ op: "add-node", node: { id: "job-run:new", kind: "job-run", name: "New", through: OLD } }] as never)).toThrow();
    // An act handed the same words again sets the field: its argument is judged as any.
    expect(() => held.apply({ name: "set-through", args: { id: "job-run:old", through: OLD } })).toThrow(/a date and time like/);
    expect(readDateTime(OLD)).toBeUndefined();
    expect(held.graph.getNode("job-run:dated")?.["through"]).toBe("2026-06-01T00:00:00Z");
  });
});

describe("a reader reads it as no date and time", () => {
  it("a rule passes it by as it passes a record with none", () => {
    const violations = store().violations().map((one) => one.subjectId);
    expect(violations).not.toContain("job-run:old");
    expect(violations).not.toContain("job-run:none");
  });

  it("a computed value works out what it works out for a record with none", () => {
    const held = store();
    const of = (id: string) => computedValues(app.schema, held.graph, held.graph.getNode(id)!).values;
    expect(of("job-run:old")).toEqual(of("job-run:none"));
    expect(of("job-run:old")).toEqual({ late: false, gap: -1 });
    expect(of("job-run:dated")).toMatchObject({ late: false, gap: 212 });
  });

  it("a sight by its time hides it, as it hides a record with none", () => {
    const policy: Policy = { grants: [{ roles: "*", mutations: "*" }], sees: [{ name: "lately", roles: ["support"], kinds: ["job-run"], where: [{ field: "through", before: "now" }] }] };
    const staff: Principal = { kind: "human", id: "staff:sam", roles: ["support"] };
    const held = new Store({ schema: app.schema, mutations: app.mutations, policy, sightClock: () => Date.parse("2026-12-30T00:00:00Z"), snapshot: snapshot() } as never) as unknown as Store<AnySchema>;
    expect(seenBy(held, staff).graph.allNodes({ archived: "all" } as never).filter((node) => node.kind === "job-run").map((node) => node.id)).toEqual(["job-run:dated"]);
  });

  it("a value written with a lowercase z or a space before its zone reads as the moment it names", () => {
    const held = new Store({ schema: app.schema, mutations: app.mutations, invariants: app.invariants, snapshot: { nodes: [{ id: "job-run:z", kind: "job-run", name: "Z", through: "2026-06-01 10:00z" }], edges: [] } } as never) as unknown as Store<AnySchema>;
    expect(computedValues(app.schema, held.graph, held.graph.getNode("job-run:z")!).values).toMatchObject({ late: false, gap: 212 });
    expect(validateGraph(app, held.snapshot()).map((one) => one.code)).toEqual(["moment-from-before"]);
  });

  it("a list sorts, filters and groups it with the records that have none", () => {
    const held = store();
    const runs = held.graph.allNodes().filter((node) => node.kind === "job-run");
    const ctx = { schema: app.schema, graph: held.graph, today: "2026-12-30" } as never;
    const sorted = (direction: "asc" | "desc") => arrange(runs as never, { sort: { by: "through", direction } } as never, ctx).nodes.map((node) => node.id);
    expect(sorted("asc")).toEqual(["job-run:dated", "job-run:old", "job-run:none"]);
    expect(sorted("desc")).toEqual(["job-run:dated", "job-run:old", "job-run:none"]);
    const filtered = arrange(runs as never, { filter: [{ key: "through", value: "before:2027-01-01" }] } as never, ctx).nodes.map((node) => node.id);
    expect(filtered).toEqual(["job-run:dated"]);
    const groups = arrange(runs as never, { group: { by: "through", bucket: "year" } } as never, ctx).groups.map((group) => [group.key, group.nodes.map((node) => node.id)]);
    expect(groups).toEqual([
      ["2026-01-01", ["job-run:dated"]],
      ["", ["job-run:old", "job-run:none"]],
    ]);
  });
});
