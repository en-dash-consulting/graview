import { inspect, format } from "node:util";
import { describe, expect, it, vi } from "vitest";
import { bindSchema, createSchema, defineNode, holdHostRecords, hostWindowStateOf, Store, z, type AnySchema, type Grant, type Principal } from "../../src/index.js";
import { pastOf } from "../../src/past.js";
import "../../src/publishing.js";
import { seatOf } from "../../src/seat-of.js";

/*
 * A SEAT'S VIEW HOLDS ONLY WHAT IT READS: its graph and its log too. What
 * it reads is a named list, each judged for the seat, and what it hands on
 * of the store's settings is its own copy.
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
const hide = defineMutation("hide", {
  title: "Hide a secret",
  creates: ["secret"],
  input: z.object({ id: z.string(), label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "secret", label: args.label } as never);
  },
});

const member: Principal = { kind: "human", id: "ria", roles: ["member"] };
const owner: Principal = { kind: "human", id: "olu", roles: ["owner"] };
const VISITOR_KEY = "key-of-another-visitor";
const visitor: Principal = { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: VISITOR_KEY };
const KEPT = "Kept from the member";

/** A store whose secrets only the owner sees (judged), or one nothing is kept from (read as it is); another visitor has changed a note in it. */
const storeOf = (kept: boolean) => {
  const store = new Store<AnySchema>({
    schema,
    mutations: [jot, hide] as never,
    policy: {
      grants: [
        { roles: ["member", "owner"], mutations: ["jot"] },
        { roles: ["owner"], mutations: ["hide"] },
      ],
      ...(kept ? { sees: [{ roles: "*", kinds: ["note"] }, { roles: ["owner"], kinds: ["secret"] }] } : {}),
    },
    now: () => "2026-12-27T12:00:00.000Z",
    // Every seat marks the ids it may ask for ".m": a member, who sees no secret, makes a note only under an id of its own.
    seatMarks: () => "m",
    snapshot: { nodes: [{ id: "note:one", kind: "note", label: "One" }, { id: "secret:one", kind: "secret", label: KEPT }] as never, edges: [] },
  });
  if (kept) store.applyPrimitives([{ op: "patch-node", id: "note:one", before: {}, after: { label: "One" } }], { author: visitor as never });
  return store;
};

/** A value the store keeps for itself. */
const secretOf = (store: Store<AnySchema>): string => (store as unknown as { readonly markSecret: string }).markSecret;

/** `value` as it is shown, every way. */
const printed = (value: object): string =>
  [inspect(value), inspect(value, { showHidden: true, depth: 8, getters: true }), format("%o", value), format("%O", value), JSON.stringify(value) ?? ""].join("\n");

describe.each([
  ["judged", true],
  ["read as the store is", false],
] as const)("a seat's view %s", (_named, kept) => {
  it("shows only what its seat is served, however it is shown", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member);
    for (const part of [view, view.graph, view.log] as object[]) {
      const said = printed(part);
      expect(said).not.toContain(secretOf(store));
      expect(said).not.toContain(KEPT);
      expect(said).not.toContain(VISITOR_KEY);
      expect(said).not.toContain("listeners");
    }
    // The store itself shows what it holds.
    expect(inspect(store, { depth: 8 })).toContain(secretOf(store));
    expect(inspect(store.graph, { depth: 8 })).toContain(KEPT);
    if (kept) expect(inspect(store.log, { depth: 8 })).toContain(VISITOR_KEY);
  });

  it("holds no key of its own", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member);
    for (const part of [view, view.graph, view.log] as object[]) {
      expect(Reflect.ownKeys(part)).toEqual([]);
      expect(Object.keys(part)).toEqual([]);
      expect(Object.getOwnPropertySymbols(part)).toEqual([]);
      const keys: string[] = [];
      for (const key in part) keys.push(key);
      expect(keys).toEqual([]);
    }
    expect(Object.getOwnPropertyDescriptor(view.log, "ops")).toBeUndefined();
    expect(Object.getOwnPropertyDescriptor(view, "listeners")).toBeUndefined();
    expect(Object.getOwnPropertyDescriptor(view.graph, "nodes")).toBeUndefined();
    expect(Object.getOwnPropertyDescriptor(view, "policy")).toBeUndefined();
  });

  it("has only what it reads", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member) as unknown as Record<PropertyKey, unknown>;
    expect("graph" in view).toBe(true);
    expect("apply" in view).toBe(true);
    for (const name of ["listeners", "mutations", "binders", "may", "markSecret", "foldedHead", "invariants", "counter"]) expect(name in view, name).toBe(false);
    expect("ops" in (view["graph"] as object)).toBe(false);
    expect("ops" in (view["log"] as object)).toBe(false);
    expect("nodes" in (view["graph"] as object)).toBe(false);
  });

  it("reads only what is named for it", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member) as unknown as Record<PropertyKey, unknown>;
    for (const name of ["listeners", "mutations", "binders", "may", "foldedHead", "invariants", "invariantOptions", "counter", "keeper", "projected", "required", "uniqueBeyond", "takenBeyond", "personMade", "kept", "keptKinds", "heldBack", "now", "wall"]) {
      const read = view[name];
      expect(read === undefined || (typeof read === "function" && throwsTheHosts(read as () => unknown)), name).toBe(true);
    }
    const log = view["log"] as Record<PropertyKey, unknown>;
    expect(log["ops"]).toBeUndefined();
    expect(log["marks"]).toBeUndefined();
    expect(log[Symbol.for("@graview/core:some-later-key")]).toBeUndefined();
    const graph = view["graph"] as Record<PropertyKey, unknown>;
    expect(graph["nodes"] === undefined || throwsTheHosts(graph["nodes"] as () => unknown)).toBe(true);
    expect(graph[Symbol.for("@graview/core:some-later-key")]).toBeUndefined();
    // The host's alone.
    for (const name of ["verify", "checking", "nextSightFlip"]) expect(throwsTheHosts(view[name] as () => unknown), name).toBe(true);
  });

  it("answers of a record its seat is not served as of one the store does not hold", () => {
    const store = storeOf(kept);
    // The store says every record is held back and typed together, so what the view says is its own judgment.
    const own = store as unknown as Record<string, unknown>;
    own["isDeferred"] = () => true;
    own["deferredFieldsOf"] = () => ["label"];
    own["deferredIds"] = () => ["note:one", "secret:one"];
    own["collaborative"] = () => true;
    const view = store.seenBy(member);
    expect(view.isDeferred("note:one", "label")).toBe(true);
    expect(view.isDeferred("secret:one", "label")).toBe(!kept);
    expect(view.deferredFieldsOf("secret:one")).toEqual(kept ? [] : ["label"]);
    expect(view.deferredIds()).toEqual(kept ? ["note:one"] : ["note:one", "secret:one"]);
    expect(view.collaborative("note:one", "label")).toBe(true);
    expect(view.collaborative("secret:one", "label")).toBe(!kept);
    const graph = view.graph as unknown as { orderOf(id: string): number | undefined };
    expect(graph.orderOf("secret:one") === undefined).toBe(kept);
  });

  it("answers what the host keeps beside the graph as its seat is served it", () => {
    const store = storeOf(kept);
    const kept_ = { id: "secret:far", kind: "secret", label: KEPT };
    const hosted = { kinds: new Set(["secret"]), revision: 1, nodesOfKind: (kind: string) => (kind === "secret" ? [kept_] : []), getNode: (id: string) => (id === kept_.id ? kept_ : undefined) };
    (store.graph as unknown as { holdFromHost(held: unknown): void }).holdFromHost(hosted);
    const held = (store.seenBy(member).graph as unknown as { readonly heldFromHost?: typeof hosted }).heldFromHost;
    expect(held?.kinds.has("secret")).toBe(true);
    expect(held?.getNode("secret:far") === undefined).toBe(kept);
    expect(held?.nodesOfKind("secret").length).toBe(kept ? 0 : 1);
    if (kept) expect(throwsTheHosts((store.seenBy(member).graph as unknown as { watchWrites(): unknown }).watchWrites)).toBe(true);
  });

  it("answers what the host keeps beside the graph as an object of its own", () => {
    const store = storeOf(kept);
    const window = holdHostRecords(store.graph as never, ["secret"]);
    window.fold({ kind: "secret", records: [{ id: "secret:far", fields: { label: KEPT }, version: "1" }], whole: true });
    const graph = store.seenBy(member).graph;
    const held = (graph as unknown as { readonly heldFromHost?: Record<string, unknown> & { readonly kinds: Set<string> } }).heldFromHost!;
    expect(Object.getPrototypeOf(held)).toBe(Object.prototype);
    expect(Object.keys(held).sort()).toEqual(["getNode", "kinds", "nodesOfKind", "readOutside", "revision", "stateOf"]);
    expect(held.fold).toBeUndefined();
    expect(held.staleAll).toBeUndefined();
    expect(() => (held.kinds as Set<string>).delete("secret")).not.toThrow();
    expect(window.kinds.has("secret")).toBe(true);
    expect(hostWindowStateOf(graph, "secret")).toEqual(window.stateOf("secret"));
    expect(printed(held).includes(KEPT)).toBe(false);
    expect((held.getNode as (id: string) => unknown)("secret:far") === undefined).toBe(kept);
    expect(throwsTheHosts((graph as unknown as { watchWrites(): unknown }).watchWrites)).toBe(true);
  });

  it("is of its class, and answers what every object answers", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member) as unknown as Record<string, unknown>;
    expect(view["constructor"]).toBe(Store);
    expect(view["constructor"]).not.toBe(store);
    expect(view instanceof Store).toBe(true);
    for (const name of ["valueOf", "hasOwnProperty", "toString", "__proto__", "isPrototypeOf"]) expect(() => name in view, name).not.toThrow();
    expect(view["hasOwnProperty"]).toBeUndefined();
  });

  it("hands on its own copy of the store's settings", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member);
    const call = { name: "hide", args: { id: "secret:two", label: "Two" } } as never;
    const grants = store.policy!.grants.length;
    expect(store.permits(call, member).ok).toBe(false);
    expect(view.policy).not.toBe(store.policy);
    expect(view.policy).toEqual(store.policy);
    expect(() => (view.policy!.grants as Grant[]).push({ roles: ["member"], mutations: ["hide"] })).toThrow();
    expect(() => ((view.policy as unknown as Record<string, unknown>)["sees"] = [])).toThrow();
    expect(store.policy!.grants.length).toBe(grants);
    expect(store.permits(call, member).ok).toBe(false);
    expect(view.permits(call).ok).toBe(false);
    // The modules on are a copy too, read and never written: nothing is turned off through it.
    expect(() => (view.modules.disabledMutations as Set<string>).add("jot")).toThrow(TypeError);
    expect(() => (view.modules.disabledMutations as Set<string>).clear()).toThrow(TypeError);
    expect(view.modules.disabledMutations.has("jot")).toBe(false);
    expect(store.modules.disabledMutations.has("jot")).toBe(false);
    expect(view.permits({ name: "jot", args: { id: "note:two.m", label: "Two" } } as never).ok).toBe(true);
    // And who the store acts as by default.
    const by = (view as unknown as { readonly by?: Principal }).by;
    if (by !== undefined && typeof by === "object") expect(() => ((by as unknown as Record<string, unknown>)["roles"] = ["owner"])).toThrow();
  });

  it("hands its own seat's mark", () => {
    const store = new Store<AnySchema>({ schema, mutations: [jot] as never, policy: { grants: [{ roles: "*", mutations: ["jot"] }], ...(kept ? { sees: [{ roles: "*", kinds: ["note"], own: true }] } : {}) }, seatMarks: (me: string) => `mark-of-${me}` });
    const view = store.seenBy(member);
    expect(view.seatMarkOf(member)).toBe(store.seatMarkOf(member));
    expect(view.seatMarkOf("ria")).toBe(store.seatMarkOf("ria"));
    expect(view.seatMarkOf({ kind: "agent", id: "ai", onBehalfOf: member })).toBe(store.seatMarkOf({ kind: "agent", id: "ai", onBehalfOf: member }));
    expect(store.seatMarkOf(owner)).toBeDefined();
    expect(view.seatMarkOf(owner)).toBeUndefined();
    expect(view.seatMarkOf("olu")).toBeUndefined();
  });

  it("hands its seat's own mark by the person it is bound to", () => {
    const person = defineNode("person", { people: true, fields: z.object({ label: z.string() }), plural: "People" } as never);
    const people = createSchema([note, person]);
    const store = new Store<AnySchema>({
      schema: people,
      policy: { grants: [{ roles: "*", mutations: "*" }], ...(kept ? { sees: [{ roles: "*", kinds: ["note", "person"] }] } : {}) },
      seatMarks: (me: string) => `mark-of-${me}`,
      snapshot: { nodes: [{ id: "person:ria", kind: "person", label: "Ria", $seat: "ria" }, { id: "person:olu", kind: "person", label: "Olu", $seat: "olu" }] as never, edges: [] },
    });
    const view = store.seenBy(member);
    const own = store.seatMarkOf(member);
    expect(own).toBeDefined();
    expect(view.seatMarkOf(member)).toBe(own);
    if (own === store.seatMarkOf("person:ria")) expect(view.seatMarkOf("person:ria")).toBe(own);
    expect(view.seatMarkOf("person:olu")).toBeUndefined();
  });
});

describe.each([
  ["judged", true],
  ["read as the store is", false],
] as const)("whose view a seat's view is, %s", (_named, kept) => {
  it("is answered by no key of the view, its graph or its log", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member);
    for (const part of [view, view.graph, view.log] as object[]) {
      expect((part as Record<symbol, unknown>)[Symbol.for("@graview/core:seat")]).toBeUndefined();
      expect(Symbol.for("@graview/core:seat") in part).toBe(false);
    }
  });

  it("is still found by what reads the store from outside it", () => {
    const store = storeOf(kept);
    store.applyPrimitives([{ op: "patch-node", id: "note:one", before: {}, after: { label: "Two" } }]);
    const past = pastOf(store.seenBy(member), store.log.length - 1);
    expect(past.graph.getNode("note:one")).toMatchObject({ label: "One" });
    expect(past.graph.getNode("secret:one") === undefined).toBe(kept);
    expect((past as unknown as Record<symbol, unknown>)[Symbol.for("@graview/core:seat")]).toBeUndefined();
  });

  it("is found only by the copy of core that made the view", async () => {
    const store = storeOf(kept);
    const view = store.seenBy(member);
    expect(seatOf(view as never)?.principal).toEqual(member);
    vi.resetModules();
    const another = await import("../../src/seat-of.js");
    expect(another.seatOf).not.toBe(seatOf);
    expect(another.seatOf(view as never)).toBeUndefined();
  });
});

describe("a reader's view of an app that publishes", () => {
  it("is answered by no key for whose view it is, and is still found by the past", () => {
    const store = new Store<AnySchema>({
      schema,
      mutations: [jot] as never,
      publishing: { mode: "on-publish", working: ["owner"] },
      policy: { grants: [{ roles: ["owner"], mutations: ["jot"] }] },
      snapshot: { nodes: [{ id: "note:one", kind: "note", label: "One" }] as never, edges: [] },
    });
    const reader = store.seenBy(member);
    expect((reader as unknown as Record<symbol, unknown>)[Symbol.for("@graview/core:seat")]).toBeUndefined();
    expect(pastOf(reader, 0).graph.getNode("note:one")).toMatchObject({ label: "One" });
  });
});

describe.each([
  ["judged", true],
  ["read as the store is", false],
] as const)("the declaration a seat's view reads, %s", (_named, kept) => {
  it("is the one the store judges by, and is changed by nobody", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member);
    const act = view.declaredAct("jot") as unknown as Record<string, unknown>;
    const writeSecret = (ctx: { addNode(node: unknown): void }) => ctx.addNode({ id: "secret:two", kind: "secret", label: "Two" });
    expect(() => (act["apply"] = writeSecret)).toThrow(TypeError);
    expect(() => ((view.mutation("jot") as unknown as Record<string, unknown>)["apply"] = writeSecret)).toThrow(TypeError);
    expect(() => ((view.allMutations()[0] as unknown as Record<string, unknown>)["creates"] = ["secret"])).toThrow(TypeError);
    expect(() => (view.mutation("jot").creates as string[]).push("secret")).toThrow(TypeError);
    expect(() => ((view.schema as unknown as Record<string, unknown>)["parseNode"] = (node: unknown) => node)).toThrow(TypeError);
    expect(() => ((view.graph.schema as unknown as Record<string, unknown>)["parseNode"] = (node: unknown) => node)).toThrow(TypeError);
    expect(() => ((view.schema.tryDefinition("note") as unknown as Record<string, unknown>)["plural"] = "Secrets")).toThrow(TypeError);
    expect(() => (view.schema.kinds as string[]).push("ghost")).toThrow(TypeError);
    (view.allInvariants() as unknown[]).push({ name: "never", check: () => [] });
    expect(store.allInvariants()).toHaveLength(0);
    view.apply({ name: "jot", args: { id: "note:two.m", label: "Two" } } as never);
    expect(store.graph.getNode("note:two.m")).toMatchObject({ kind: "note" });
    expect(store.graph.getNode("secret:two")).toBeUndefined();
  });
});

describe("the key a seat's view answers with whose view it is", () => {
  it("is listed nowhere on the view", () => {
    const store = storeOf(true);
    const view = store.seenBy(member);
    const seat = Symbol.for("@graview/core:seat");
    expect(Reflect.ownKeys(view)).not.toContain(seat);
    expect(Object.getOwnPropertySymbols(view)).not.toContain(seat);
    expect(Object.getOwnPropertyDescriptor(view, seat)).toBeUndefined();
    expect(Object.getOwnPropertySymbols(Object.getPrototypeOf(view) as object)).not.toContain(seat);
    expect(printed(view)).not.toContain("principal");
    expect({ ...view }).toEqual({});
    expect(Object.assign({}, view)).toEqual({});
    expect(structuredClone(Object.assign({}, view))).toEqual({});
  });
});

describe("a seat's view of the app as it stood", () => {
  it("answers no key for the store it is a moment of", () => {
    const store = storeOf(true);
    store.applyPrimitives([{ op: "patch-node", id: "note:one", before: {}, after: { label: "Two" } }]);
    const past = pastOf(store.seenBy(member), 1) as unknown as Record<PropertyKey, unknown>;
    expect(past[Symbol.for("@graview/core:present")]).toBeUndefined();
    expect((past["graph"] as { getNode(id: string): unknown }).getNode("secret:one")).toBeUndefined();
  });
});

/** Whether a function a view hands on refuses, saying the part is the host's. */
function throwsTheHosts(read: () => unknown): boolean {
  try {
    read();
  } catch (error) {
    return /the host's/.test(String(error));
  }
  return false;
}
