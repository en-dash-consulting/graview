import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineNode, readLinkedThrough, readsAsTheStore, Store, z, type AnySchema, type Principal } from "../../src/index.js";
import { mayRun } from "../../src/seat.js";
import { linkedReaderOf } from "../../src/schema/linked.js";

/*
 * A SEAT'S VIEW DOES ONLY WHAT ITS SEAT MAY. Whether it reads the store as
 * it is (nothing kept from the seat yet) or is judged (once something is),
 * a view changes the app only by the seat's own acts: what only the host
 * does to its store — the log taken in, put back or cut, text filled,
 * subscribers told, the modules, the clocks, a sweep, a reading again — is
 * refused, and so is writing its graph. It acts and asks only as its own
 * seat (or an agent for it), and another seat's view taken from it is
 * bounded by its sight. Its graph is one object for its life, so a graph
 * held from before reads no more than one asked for now.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const secret = defineNode("secret", { fields: z.object({ label: z.string() }), plural: "Secrets" });
const schema = createSchema([note, secret]);
const { defineMutation } = bindSchema(schema);
const jot = defineMutation("jot", {
  title: "Jot a note",
  creates: ["note"],
  input: z.object({ id: z.string(), label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "note", label: args.label } as never);
  },
});

const member: Principal = { kind: "human", id: "ria", roles: ["member"] };
const owner: Principal = { kind: "human", id: "olu", roles: ["owner"] };
const visitor: Principal = { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "key-of-a-visitor" };

/** A store nothing is kept from (its views read it as it is), or one whose secrets only the owner sees. */
const storeOf = (kept: boolean) =>
  new Store<AnySchema>({
    schema,
    mutations: [jot] as never,
    policy: {
      grants: [
        { roles: ["member", "owner"], mutations: ["jot"] },
      ],
      ...(kept ? { sees: [{ roles: "*", kinds: ["note"] }, { roles: ["owner"], kinds: ["secret"] }] } : {}),
    },
    now: () => "2026-12-27T12:00:00.000Z",
    // Every seat marks the ids it may ask for ".m": a member, who sees no secret, makes a note only under an id of its own.
    seatMarks: () => "m",
    snapshot: { nodes: [{ id: "note:one", kind: "note", label: "One" }, { id: "secret:one", kind: "secret", label: "Kept" }] as never, edges: [] },
  });

const op = { id: "op-x", seq: 0, batch: "b-x", author: owner, intent: "x", primitives: [], reads: [], writes: [], at: "2026-12-27T12:00:00.000Z" };

/** Each of the host's doings, asked of a store. */
const hostDoings: Record<string, (store: Store<AnySchema>) => unknown> = {
  append: (store) => store.append([{ author: owner, intent: "x", primitives: [] } as never]),
  receive: (store) => store.receive([op as never]),
  adopt: (store) => store.adopt({ snapshot: { nodes: [], edges: [] } } as never),
  rebase: (store) => store.rebase({ confirmed: [], pending: [], drop: [] } as never),
  compact: (store) => store.compact(store.log.epochs()[0] as never),
  fill: (store) => store.fill({}),
  notify: (store) => store.notify({ addedNodes: [], removedNodes: [], changedNodes: [], addedEdges: [], removedEdges: [], touched: [] } as never, []),
  setEnabledModules: (store) => store.setEnabledModules([]),
  tick: (store) => store.tick(new Date("2026-12-28T00:00:01Z")),
  tickSight: (store) => store.tickSight(),
  sweep: (store) => store.sweep(),
  reread: (store) => store.reread(),
  applyPrimitives: (store) => store.applyPrimitives([{ op: "patch-node", id: "note:one", before: {}, after: { label: "Changed" } }] as never),
  holdRulesDay: (store) => store.holdRulesDay(),
};

/** Each write of a graph, asked of a graph. */
const graphWrites: Record<string, (graph: Record<string, (...args: unknown[]) => unknown>) => unknown> = {
  load: (graph) => graph["load"]!({ nodes: [], edges: [] }),
  applyPrimitives: (graph) => graph["applyPrimitives"]!([{ op: "patch-node", id: "note:one", before: {}, after: { label: "Changed" } }]),
  touch: (graph) => graph["touch"]!(op),
  holdFromHost: (graph) => graph["holdFromHost"]!(undefined),
  begin: (graph) => graph["begin"]!(),
  preview: (graph) => graph["preview"]!([{ op: "patch-node", id: "note:one", before: {}, after: { label: "Changed" } }]),
};

describe.each([
  ["read as the store is", false],
  ["judged", true],
] as const)("a seat's view %s", (_named, kept) => {
  it.each(Object.keys(hostDoings))("refuses %s, the host's alone, and the store is as it was", (name) => {
    const store = storeOf(kept);
    const view = store.seenBy(member);
    expect(readsAsTheStore(view, store)).toBe(!kept);
    const state = () => ({ length: store.log.length, version: store.version, label: (store.graph.getNode("note:one") as unknown as { label: string }).label, rulesDay: store.heldRulesDay });
    const before = state();
    expect(() => hostDoings[name]!(view)).toThrow(/the host's/);
    expect(state()).toEqual(before);
  });

  it.each(Object.keys(graphWrites))("refuses writing its graph by %s", (name) => {
    const store = storeOf(kept);
    const graph = store.seenBy(member).graph as unknown as Record<string, (...args: unknown[]) => unknown>;
    expect(() => graphWrites[name]!(graph)).toThrow(/the host's/);
    expect((store.graph.getNode("note:one") as unknown as { label: string }).label).toBe("One");
  });

  it("hands on of its graph only what reads, whatever else the graph holds", () => {
    const store = storeOf(kept);
    const graph = store.seenBy(member).graph as unknown as Record<string, unknown>;
    const reads = new Set(["constructor", "getNode", "has", "allNodes", "count", "heldFromHost", "allEdges", "nodesOfKind", "edgesOfKind", "out", "in", "neighbors", "isArchived", "personSaidFor", "toldTouches", "personBoundTo", "hasPersonSeats", "outEdges", "inEdges", "linkById", "snapshot", "size", "readsOf", "noteReads", "uniqueHolders", "readsWatched", "watchWrites", "orderMoves", "orderOf", "hasTouched", "revision", "subscribe", "schema", "everBound", "servedTold", "heldServed"]);
    const members = new Set<string>(Object.getOwnPropertyNames(store.graph));
    for (let at = Object.getPrototypeOf(store.graph) as object | null; at !== null && at !== Object.prototype; at = Object.getPrototypeOf(at) as object | null) for (const name of Object.getOwnPropertyNames(at)) members.add(name);
    const others = [...members].filter((name) => !reads.has(name));
    expect(others.length).toBeGreaterThan(20);
    for (const name of others) expect(() => (graph[name] as (...args: unknown[]) => unknown)({ op: "patch-node", id: "note:one", before: {}, after: { label: "Changed" } }), name).toThrow(/the host's/);
    expect((store.graph.getNode("note:one") as unknown as { label: string }).label).toBe("One");
  });

  it("reads a record by its id as the seat is served it, and keeps the store's internals to the host", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member) as unknown as Record<string, unknown> & Store<AnySchema>;
    expect((view["readNode"] as (id: string) => unknown)("secret:one")).toEqual(view.graph.getNode("secret:one" as never));
    expect((view["readNode"] as (id: string) => unknown)("note:one")).toMatchObject({ label: "One" });
    expect(view["markSecret"]).not.toBe((store as unknown as Record<string, unknown>)["markSecret"]);
    for (const name of ["markSecret", "nextId", "mintBatch", "tellSightMoved", "judgedKept"]) expect(() => (view[name] as () => unknown)(), name).toThrow(/the host's/);
  });

  it("is read and never written: nothing is set or taken away on it, its graph or its log, and none hands out what the store holds", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member) as unknown as Record<string, unknown>;
    const policy = store.policy;
    expect(() => (view["policy"] = { grants: [] })).toThrow(/never written/);
    expect(() => delete view["policy"]).toThrow(/the host's/);
    expect(() => Object.defineProperty(view, "policy", { value: {} })).toThrow(/never written/);
    expect(() => ((view["graph"] as Record<string, unknown>)["validate"] = false)).toThrow(/never written/);
    expect(() => ((view["log"] as Record<string, unknown>)["ops"] = [])).toThrow(/never written/);
    expect(store.policy).toBe(policy);
    expect(Object.getOwnPropertyDescriptor(view, "graph")).toBeUndefined();
    expect(Object.getOwnPropertyDescriptor(view, "log")).toBeUndefined();
    expect(view["graph"]).not.toBe(store.graph);
  });

  it("acts as its own seat, said with its session, and as an agent for it", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member);
    view.apply({ name: "jot", args: { id: "note:two.m", label: "Two" } } as never, { author: { ...member, session: "tab-1" } } as never);
    view.apply({ name: "jot", args: { id: "note:three.m", label: "Three" } } as never, { author: { kind: "agent", id: "ai", onBehalfOf: member } } as never);
    expect(store.log.all().slice(-2).map((one) => [one.author.kind, one.author.id])).toEqual([
      ["human", "ria"],
      ["agent", "ai"],
    ]);
  });

  it("lets an agent that names nobody act for the seat, and hold no more than the seat does", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member);
    view.apply({ name: "jot", args: { id: "note:two.m", label: "Two" } } as never, { author: { kind: "agent", id: "chat", roles: ["member"] } } as never);
    const own = store.log.all().at(-1)!.author as Principal;
    expect(own).toMatchObject({ kind: "agent", id: "chat", onBehalfOf: { id: "ria" } });
    const length = store.log.length;
    expect(() => view.apply({ name: "jot", args: { id: "note:three.m", label: "Three" } } as never, { author: { kind: "agent", id: "chat", roles: ["owner"] } } as never)).toThrow(/Not permitted/);
    expect(store.log.length).toBe(length);
  });

  it("serves each seat its own records, though their chats sign with one agent's name", () => {
    const store = new Store<AnySchema>({
      schema,
      mutations: [jot] as never,
      policy: { grants: [{ roles: ["member", "owner"], mutations: ["jot"] }], sees: [{ roles: "*", kinds: ["note"], own: true }] },
      now: () => "2026-12-27T12:00:00.000Z",
      seatMarks: () => "m",
    });
    const chat = (session: string) => ({ author: { kind: "agent", id: "chat", session, roles: ["member"] } }) as never;
    store.seenBy(member).apply({ name: "jot", args: { id: "note:ria.m", label: "Ria's" } } as never, chat("s1"));
    expect(store.seenBy(member).graph.has("note:ria.m")).toBe(true);
    const other: Principal = { kind: "human", id: "sol", roles: ["member"] };
    expect(store.seenBy(other).graph.has("note:ria.m")).toBe(false);
    expect(store.seenBy(other).sees({ kind: "agent", id: "chat", session: "s2", roles: ["member"] }, "note:ria.m" as never)).toBe(false);
  });

  it("answers for its own seat when asked as nobody named", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member);
    const call = { name: "jot", args: { id: "note:two.m", label: "Two" } } as never;
    expect(view.permits(call, { kind: "human" })).toEqual(view.permits(call));
    view.apply(call, { author: { kind: "human" } } as never);
    expect(store.log.all().at(-1)!.author).toMatchObject({ kind: "human", id: "ria" });
  });

  it("never acts or asks as another seat, and the store is as it was", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member);
    const call = { name: "jot", args: { id: "note:two.m", label: "Two" } } as never;
    const length = store.log.length;
    for (const other of [owner, visitor, { kind: "system" } as Principal, { kind: "agent", id: "ai", onBehalfOf: owner } as Principal, { kind: "system", id: "sync", onBehalfOf: member } as Principal]) {
      expect(() => view.apply(call, { author: other } as never)).toThrow(/own seat/);
      expect(() => view.applyAll([call], { author: other } as never)).toThrow(/own seat/);
      expect(() => view.previewAll([call], { author: other } as never)).toThrow(/own seat/);
      expect(() => view.preview(call, undefined, { author: other })).toThrow(/own seat/);
      expect(() => view.permits(call, other)).toThrow(/own seat/);
      expect(() => view.wouldDo([call], other)).toThrow(/own seat/);
      expect(() => view.sees(other, "secret:one")).toThrow(/own seat/);
      expect(() => view.judgedAs(other)).toThrow(/own seat/);
      expect(() => view.wouldApply(call, other, () => undefined)).toThrow();
    }
    expect(store.log.length).toBe(length);
  });

  it("is never the store itself where a call is judged, and answers what may run as the seat", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member);
    expect(view.judgedAs(member)).not.toBe(store);
    expect(mayRun(view, member, { act: "jot", args: { id: "note:two.m", label: "Two" } }).answer).toBe("allowed");
    expect(() => mayRun(view, owner, { act: "jot" })).toThrow(/own seat/);
  });
});

describe("another seat's view taken from a seat's view", () => {
  it("is bounded by the seat it was taken from: the owner's view through a member's sees no secret", () => {
    const store = storeOf(true);
    const view = store.seenBy(member);
    expect(store.seenBy(owner).graph.getNode("secret:one")).toBeDefined();
    expect(view.graph.getNode("secret:one")).toBeUndefined();
    expect(view.seenBy(owner).graph.getNode("secret:one")).toBeUndefined();
    expect(view.seenBy(owner).graph.allNodes().map((node) => node.id)).toEqual(["note:one"]);
    // Its own seat's is its own, and so is the host's asked of it.
    expect(view.seenBy(member)).toBe(view);
    expect(view.seenBy({ kind: "system" })).toBe(view);
    expect(view.seenBy({ kind: "system" }).graph.getNode("secret:one")).toBeUndefined();
  });

  it("is asked as the seat it was taken for, bounded as it is, and changes nothing", () => {
    const store = storeOf(true);
    const bounded = store.seenBy(member).seenBy(owner);
    const length = store.log.length;
    // Judged as the bounded seat, which the store lets change nothing.
    expect(() => bounded.apply({ name: "jot", args: { id: "note:two.m", label: "Two" } } as never, { author: { ...owner, session: "tab-1" } } as never)).toThrow(/as somebody else/);
    expect(() => bounded.apply({ name: "jot", args: { id: "note:three.m", label: "Three" } } as never, { author: member } as never)).toThrow(/own seat/);
    expect(store.log.length).toBe(length);
  });
});

describe("a judged view's graph", () => {
  it("tells a subscriber each change as the seat is served it", () => {
    const store = storeOf(true);
    const heard: string[] = [];
    (store.seenBy(member).graph as unknown as { subscribe(listener: (diff: { addedNodes: { id: string }[] }) => void): () => void }).subscribe((diff) => heard.push(...diff.addedNodes.map((node) => node.id)));
    store.applyPrimitives([{ op: "add-node", node: { id: "secret:two", kind: "secret", label: "Kept too" } }, { op: "add-node", node: { id: "note:two.m", kind: "note", label: "Two" } }] as never);
    expect(heard).toEqual(["note:two.m"]);
  });
});

describe("an open view's graph", () => {
  it("is one object for the life of the view, and held from before reads only what the seat is served now", () => {
    const store = new Store<AnySchema>({
      schema,
      mutations: [jot] as never,
      policy: { grants: [{ roles: ["member", "owner"], mutations: ["jot"] }] },
      snapshot: { nodes: [{ id: "note:one", kind: "note", label: "One" }, { id: "secret:one", kind: "secret", label: "Kept" }] as never, edges: [] },
    });
    const view = store.seenBy(member);
    expect(readsAsTheStore(view, store)).toBe(true);
    const held = view.graph;
    expect(held).not.toBe(store.graph);
    expect(view.graph).toBe(held);
    expect(held.getNode("secret:one")).toBeDefined();
    // A visitor's change: from here the store keeps which visitor did what, and the member's view is judged.
    store.applyPrimitives([{ op: "patch-node", id: "note:one", before: {}, after: { label: "One" } }], { author: visitor as never });
    expect(readsAsTheStore(view, store)).toBe(false);
    expect(view.graph).toBe(held);
    expect(held.getNode("note:one")).toEqual(view.seenBy(member).graph.getNode("note:one"));
    // Its rules are judged over it as over the store's own while it reads the store as it is.
    const again = storeOf(false);
    const open = again.seenBy(member);
    expect(again.violations(undefined, open.graph as never)).toEqual(again.violations());
  });

  it("takes back only the far records' reader it registered, never one the store's own graph was given", () => {
    const store = storeOf(false);
    const host = Object.assign(() => ({ state: "missing" }), { walk: undefined }) as never;
    readLinkedThrough(store.graph, host);
    const view = store.seenBy(member);
    const mine = Object.assign(() => ({ state: "missing" }), { walk: undefined }) as never;
    readLinkedThrough(view.graph, mine);
    expect(linkedReaderOf(store.graph)).toBe(mine);
    readLinkedThrough(view.graph, undefined);
    expect(linkedReaderOf(store.graph)).toBe(host);
    // And one set on the store's graph while the view's is set stays.
    const later = Object.assign(() => ({ state: "missing" }), { walk: undefined }) as never;
    readLinkedThrough(view.graph, mine);
    readLinkedThrough(store.graph, later);
    readLinkedThrough(view.graph, undefined);
    expect(linkedReaderOf(store.graph)).toBe(later);
  });

  it("reads far records through what is registered on it, as the store's own graph does", () => {
    const store = storeOf(false);
    const graph = store.seenBy(member).graph;
    const reader = Object.assign(() => ({ unread: true as const }), {});
    readLinkedThrough(graph, reader as never);
    expect(linkedReaderOf(graph)).toBe(reader);
    expect(linkedReaderOf(store.graph)).toBe(reader);
    readLinkedThrough(graph, undefined);
    expect(linkedReaderOf(store.graph)).toBeUndefined();
    // And one registered on the store's own graph is read over the view's too.
    readLinkedThrough(store.graph, reader as never);
    expect(linkedReaderOf(graph)).toBe(reader);
    readLinkedThrough(store.graph, undefined);
  });
});
