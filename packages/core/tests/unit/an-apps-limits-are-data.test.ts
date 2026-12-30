import { describe, expect, it, vi } from "vitest";
import { bindSchema, createSchema, defineNode, HOST_WINDOW_MOST, Store, z, type AnySchema } from "../../src/index.js";
import { DEFAULT_LIMITS, holdToLimits, isHeldToLimits, jsonBytes, LimitError, limitsHeldBy, limitsOf, limitsUsage, usageWords } from "../../src/limits.js";
import { LARGER_THAN_ONE_CHANGE, refusalOf } from "../../src/refusal.js";
import { untouched } from "../../src/graph/touched.js";
import { describeApp } from "../../src/check.js";
import { defineApp } from "../../src/app.js";
import { bindKindHost, HOST_PAST_CUT_MOST, readHostWindow } from "../../src/host.js";
import { ada, compiledYours, FakeHost, record, storeOf } from "../support/host-kinds.js";

/**
 * AN APP'S LIMITS ARE DATA (Graview HQ feature:f-limits-as-data).
 *
 * How much an app may hold and one change may carry is one shape,
 * `AppLimits`, with the framework's defaults; a host hands its tier — any
 * part of it — and what it names stands over the default. A store held to
 * limits refuses a change over them whole, naming the limit, and nothing
 * of it is kept: not the graph, not the log, and no subscriber hears it.
 */
const task = defineNode("task", { fields: z.object({ label: z.string(), notes: z.string().optional() }), edges: { after: { to: ["task"], cardinality: "many" } } });
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add", {
  title: "Add",
  creates: ["task"],
  input: z.object({ id: z.string(), notes: z.string().optional() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "task", label: args.id, ...(args.notes ? { notes: args.notes } : {}) });
  },
});
const addMany = defineMutation("add-many", {
  title: "Add many",
  creates: ["task"],
  input: z.object({ count: z.number() }),
  apply(ctx, args) {
    for (let at = 0; at < args.count; at++) ctx.addNode({ id: `many-${at}`, kind: "task", label: `Many ${at}` });
  },
});
const drop = defineMutation("drop", {
  title: "Drop",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});
const seed = { nodes: [{ id: "a", kind: "task", label: "A" }, { id: "b", kind: "task", label: "B" }], edges: [{ kind: "after", from: "b", to: "a" }] };
const aStore = (limits?: ConstructorParameters<typeof Store>[0]["limits"]) =>
  new Store<AnySchema>({
    schema: schema as unknown as AnySchema,
    mutations: [add, addMany, drop] as never,
    snapshot: seed as never,
    ...(limits ? { limits } : {}),
  });

/** What its records (as written, not their stamps) and links take as JSON, measured whole. */
const measuredWhole = (store: Store<AnySchema>): number => store.snapshot().nodes.reduce((sum, node) => sum + jsonBytes(untouched(node)), 0) + store.snapshot().edges.reduce((sum, edge) => sum + jsonBytes(edge), 0);

/** The store as it stands: what a refusal must leave exactly as it was. */
const standing = (store: Store<AnySchema>) => ({ graph: JSON.stringify(store.snapshot()), log: store.log.length });

describe("an app's limits are data", () => {
  it("refuses whole an op over the per-op limits, naming the limit, and keeps nothing of it", () => {
    const store = aStore({ perOp: { primitives: 3 } });
    const was = standing(store);
    let heard = 0;
    store.subscribe(() => heard++);
    let refused: unknown;
    try {
      store.apply({ name: "add-many", args: { count: 4 } });
    } catch (error) {
      refused = error;
    }
    expect(refused).toBeInstanceOf(LimitError);
    expect(refused).toMatchObject({ code: "perOp.primitives", limit: 3, at: 4 });
    expect((refused as Error).message).toBe("One change may make 3 changes to records and links, and this one makes 4. Nothing was changed; make it in smaller parts.");
    // A seat is told it in one sentence, with none of the app's totals; the message is the host's to log.
    expect(refusalOf(refused)).toEqual({ reason: "limit", sentence: LARGER_THAN_ONE_CHANGE });
    expect(standing(store)).toEqual(was);
    expect(heard).toBe(0);
    // Within the limit, the same act is kept.
    store.apply({ name: "add-many", args: { count: 3 } });
    expect(store.graph.size.nodes).toBe(5);
  });

  it("refuses whole an op over the per-op bytes", () => {
    const store = aStore({ perOp: { bytes: 2_000 } });
    const was = standing(store);
    expect(() => store.apply({ name: "add", args: { id: "long", notes: "x".repeat(4_000) } })).toThrow(LimitError);
    try {
      store.apply({ name: "add", args: { id: "long", notes: "x".repeat(4_000) } });
    } catch (error) {
      expect(error).toMatchObject({ code: "perOp.bytes", limit: 2_000 });
      expect((error as LimitError).at).toBeGreaterThan(4_000);
    }
    expect(standing(store)).toEqual(was);
  });

  it("refuses whole a write that would take the app past its records, and still takes records out", () => {
    const store = aStore({ records: 3 });
    store.apply({ name: "add", args: { id: "c" } });
    const was = standing(store);
    let refused: unknown;
    try {
      store.applyAll([{ name: "drop", args: { id: "c" } }, { name: "add", args: { id: "d" } }, { name: "add", args: { id: "e" } }]);
    } catch (error) {
      refused = error;
    }
    expect(refused).toMatchObject({ code: "records", limit: 3, at: 4 });
    expect((refused as Error).message).toBe("This app may hold 3 records, and this change would make it 4. Nothing was changed.");
    // The whole batch, the removal it began with too.
    expect(standing(store)).toEqual(was);
    expect(store.graph.has("c")).toBe(true);
    // A tier lowered under what the app holds still lets it take records out.
    holdToLimits(store, { records: 1 });
    store.apply({ name: "drop", args: { id: "c" } });
    expect(store.graph.size.nodes).toBe(2);
    expect(() => store.apply({ name: "add", args: { id: "f" } })).toThrow(LimitError);
  });

  it("refuses whole a write that would take its records and links past their bytes", () => {
    const store = aStore({ graphBytes: jsonBytes(seed.nodes[0]) + jsonBytes(seed.nodes[1]) + jsonBytes(seed.edges[0]) + 200 });
    store.apply({ name: "add", args: { id: "c" } });
    const was = standing(store);
    expect(() => store.apply({ name: "add", args: { id: "d", notes: "y".repeat(500) } })).toThrow(expect.objectContaining({ code: "graphBytes" }));
    expect(standing(store)).toEqual(was);
    // What it holds is measured as it lands: the store says the bytes a whole measure would.
    expect(limitsUsage(store).graphBytes).toBe(measuredWhole(store));
  });

  it("holds an undo to the limits, and keeps the bytes it measured true through a host's admit refusing", () => {
    const store = aStore({ records: 3 });
    store.apply({ name: "add", args: { id: "c" } });
    const dropped = store.apply({ name: "drop", args: { id: "a" } }).batch;
    store.apply({ name: "add", args: { id: "d" } });
    const was = standing(store);
    expect(() => store.undo(dropped)).toThrow(expect.objectContaining({ code: "records", at: 4 }));
    expect(standing(store)).toEqual(was);
    const whole = () => measuredWhole(store);
    expect(limitsUsage(store).graphBytes).toBe(whole());
    // Within the limits, refused by the host's own admit: put back, and the bytes are what the graph takes.
    expect(() => store.apply({ name: "drop", args: { id: "d" } }, { admit: () => { throw new Error("Not now."); } })).toThrow("Not now.");
    expect(limitsUsage(store).graphBytes).toBe(whole());
    store.apply({ name: "drop", args: { id: "d" } });
    expect(limitsUsage(store).graphBytes).toBe(whole());
  });

  it("keeps what it measured true through ops received from another store, which it does not hold again", () => {
    const store = aStore({ records: 3 });
    expect(limitsUsage(store).graphBytes).toBe(measuredWhole(store));
    const other = aStore();
    const made = other.applyAll([{ name: "add", args: { id: "c", notes: "from elsewhere" } }, { name: "add", args: { id: "d" } }]).ops;
    store.receive(made);
    expect(store.graph.size.nodes).toBe(4);
    expect(limitsUsage(store).graphBytes).toBe(measuredWhole(store));
  });

  it("holds a host's ops to the limits as an act's are", () => {
    const store = aStore({ records: 2 });
    const was = standing(store);
    expect(() => store.append([{ intent: "Import a row", author: { kind: "system", id: "importer" }, primitives: [{ op: "add-node", node: { id: "x", kind: "task", label: "X" } }] }] as never)).toThrow(LimitError);
    expect(standing(store)).toEqual(was);
    expect(() => store.applyPrimitives([{ op: "add-node", node: { id: "y", kind: "task", label: "Y" } }] as never)).toThrow(LimitError);
    expect(standing(store)).toEqual(was);
  });

  it("refuses a preview exactly where the apply would be refused", () => {
    const store = aStore({ perOp: { primitives: 3 } });
    const was = standing(store);
    expect(() => store.previewAll([{ name: "add-many", args: { count: 4 } }])).toThrow(expect.objectContaining({ code: "perOp.primitives" }));
    expect(store.previewAll([{ name: "add-many", args: { count: 3 } }]).kept).toBe(false);
    expect(standing(store)).toEqual(was);
  });

  it("holds a store through one copy of the entry and refuses through another", async () => {
    const store = aStore();
    vi.resetModules();
    const another = (await import("../../src/limits.js")) as typeof import("../../src/limits.js");
    expect(another.holdToLimits).not.toBe(holdToLimits);
    another.holdToLimits(store, { records: 2 });
    expect(isHeldToLimits(store)).toBe(true);
    expect(() => store.apply({ name: "add", args: { id: "c" } })).toThrow(expect.objectContaining({ code: "records" }));
  });

  it("refuses nothing for its size where the host gave it no limits", () => {
    const store = aStore();
    expect(isHeldToLimits(store)).toBe(false);
    expect(limitsHeldBy(store)).toBe(DEFAULT_LIMITS);
    store.apply({ name: "add-many", args: { count: 50 } });
    expect(store.graph.size.nodes).toBe(52);
  });

  it("lets a host's tier stand over every default it names and keeps the rest", () => {
    const tier = { records: 1, graphBytes: 2, tailOps: 3, tailBytes: 4, perOp: { primitives: 5, bytes: 6 }, seatWindow: 7, historyPage: 8, copyReach: 9, fieldsPage: 10, pastCut: 11, migrationReplans: 12, windowsPerSocket: 13, windowsPerSeat: 14, windowsPerApp: 15, windowsForVisitors: 18, windowOpensPerSecond: 16, windowPage: 17, recordNeighbors: 19, asksPerSecond: 20 };
    expect(limitsOf(tier)).toEqual(tier);
    // Every limit the shape has is one a tier can name.
    expect(Object.keys(limitsOf(tier)).sort()).toEqual(Object.keys(DEFAULT_LIMITS).sort());
    expect(limitsOf({ records: 100_000, perOp: { bytes: 1024 } })).toEqual({ ...DEFAULT_LIMITS, records: 100_000, perOp: { ...DEFAULT_LIMITS.perOp, bytes: 1024 } });
    expect(limitsOf(undefined)).toBe(DEFAULT_LIMITS);
    // Nothing a tier says that is not a count stands over a default.
    expect(limitsOf({ records: -1, graphBytes: Number.NaN, tailOps: "many" as never })).toEqual(DEFAULT_LIMITS);
    expect(limitsHeldBy(aStore({ seatWindow: 40 }))).toEqual({ ...DEFAULT_LIMITS, seatWindow: 40 });
  });

  it("reads a seat a host's window as wide as the tier says", async () => {
    const app = compiledYours();
    const host = new FakeHost();
    host.apps.set("ada", ["a1", "a2", "a3"].map((id) => record(id, { name: id })));
    const store = storeOf(app);
    const [whole] = await readHostWindow(bindKindHost(app, host), store, ada);
    expect(whole).toMatchObject({ whole: true });
    expect(whole!.records).toHaveLength(3);
    expect(whole!.cut).toBeUndefined();
    holdToLimits(store, { seatWindow: 2 });
    const [cut] = await readHostWindow(bindKindHost(app, host), store, ada);
    expect(cut!.records.map((one) => one.id)).toEqual(["a1", "a2"]);
    expect(cut!.cut).toBe(true);
  });

  it("keeps every moved constant at its old default", () => {
    expect(DEFAULT_LIMITS.seatWindow).toBe(500);
    expect(HOST_WINDOW_MOST).toBe(500);
    expect(DEFAULT_LIMITS.copyReach).toBe(300);
    expect(DEFAULT_LIMITS.fieldsPage).toBe(200);
    expect(DEFAULT_LIMITS.pastCut).toBe(200);
    expect(HOST_PAST_CUT_MOST).toBe(200);
    expect(DEFAULT_LIMITS.records).toBe(20_000);
    expect(DEFAULT_LIMITS.tailBytes).toBe(32 * 1024 * 1024);
  });

  it("says what the app holds against its limits in describeApp", () => {
    const store = aStore({ records: 4 });
    store.apply({ name: "add", args: { id: "c" } });
    const usage = limitsUsage(store);
    expect(usage).toMatchObject({ records: 3, tailOps: 1, held: true, limits: { records: 4 } });
    expect(usage.tailBytes).toBe(jsonBytes(store.log.opsFrom(0)[0]));
    const app = defineApp({ name: "Tasks", schema: schema as never, mutations: [add, addMany, drop] as never });
    const said = describeApp(app, { usage });
    expect(said).toContain("## Its limits");
    expect(said).toContain("Records: 3 of 4 (75%).");
    expect(said).toContain("A change over these is refused whole.");
    expect(describeApp(app)).not.toContain("## Its limits");
    expect(usageWords(limitsUsage(aStore())).at(-1)).toBe("The store refuses nothing at these limits: its host has given it none to hold.");
  });
});
