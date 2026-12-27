import { inspect, format } from "node:util";
import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineNode, Store, z, type AnySchema, type Grant, type Principal } from "../../src/index.js";

/*
 * A SEAT'S VIEW HOLDS ONLY WHAT IT READS. A host handed a seat's view
 * (`store.seenBy(principal)`) — its graph, its log — and looking at it
 * rather than reading it (printing it, listing its keys, asking for a
 * property's descriptor, asking `in`) finds nothing of the store's: no
 * record the seat may not see, no other visitor's key, nothing the store
 * keeps for itself. What it reads is a named list, each judged for the
 * seat; anything else reads as nothing. What it hands on of the store's
 * settings is a copy: changing it changes nothing in the store.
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
    snapshot: { nodes: [{ id: "note:one", kind: "note", label: "One" }, { id: "secret:one", kind: "secret", label: KEPT }] as never, edges: [] },
  });
  if (kept) store.applyPrimitives([{ op: "patch-node", id: "note:one", before: {}, after: { label: "One" } }], { author: visitor as never });
  return store;
};

/** What the store keeps for itself, by a value no reader is ever served. */
const secretOf = (store: Store<AnySchema>): string => (store as unknown as { readonly markSecret: string }).markSecret;

/** Everything a host could print of `value` by mistake. */
const printed = (value: object): string =>
  [inspect(value), inspect(value, { showHidden: true, depth: 8, getters: true }), format("%o", value), format("%O", value), JSON.stringify(value) ?? ""].join("\n");

describe.each([
  ["judged", true],
  ["read as the store is", false],
] as const)("a seat's view %s", (_named, kept) => {
  it("prints nothing of the store it is a view of, nor its graph or its log", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member);
    for (const part of [view, view.graph, view.log] as object[]) {
      const said = printed(part);
      expect(said).not.toContain(secretOf(store));
      expect(said).not.toContain(KEPT);
      expect(said).not.toContain(VISITOR_KEY);
      expect(said).not.toContain("listeners");
    }
    // The store itself prints what it holds, so the claim can fail.
    expect(inspect(store, { depth: 8 })).toContain(secretOf(store));
    expect(inspect(store.graph, { depth: 8 })).toContain(KEPT);
    if (kept) expect(inspect(store.log, { depth: 8 })).toContain(VISITOR_KEY);
  });

  it("holds no key of its own, and says no property's descriptor", () => {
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

  it("reads as nothing what it does not name, of the store, its graph and its log", () => {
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
    // What reads the whole store is the host's.
    for (const name of ["verify", "checking", "nextSightFlip"]) expect(throwsTheHosts(view[name] as () => unknown), name).toBe(true);
  });

  it("answers of a record the seat may not see as of one the store does not hold", () => {
    const store = storeOf(kept);
    const view = store.seenBy(member);
    const graph = view.graph as unknown as { orderOf(id: string): number | undefined; isArchived(id: string): boolean; hasTouched(id: string): boolean; readonly heldFromHost: unknown };
    expect(graph.orderOf("secret:one") === undefined).toBe(kept);
    expect(view.isDeferred("secret:one", "label")).toBe(false);
    expect(view.deferredFieldsOf("secret:one")).toEqual([]);
    expect(view.deferredIds()).toEqual([]);
    expect(view.collaborative("secret:one", "label")).toBe(false);
    expect(view.collaborative("nobody:here", "label")).toBe(false);
  });

  it("hands on a copy of the store's settings: changing it changes nothing in the store", () => {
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
    // The modules on are a copy too: turning an act off in it turns nothing off.
    (view.modules.disabledMutations as Set<string>).add("jot");
    expect(store.modules.disabledMutations.has("jot")).toBe(false);
    expect(view.permits({ name: "jot", args: { id: "note:two", label: "Two" } } as never).ok).toBe(true);
    // And who the store acts as by default.
    const by = (view as unknown as { readonly by?: Principal }).by;
    if (by !== undefined && typeof by === "object") expect(() => ((by as unknown as Record<string, unknown>)["roles"] = ["owner"])).toThrow();
  });

  it("hands its seat's own mark, and no other seat's", () => {
    const store = new Store<AnySchema>({ schema, mutations: [jot] as never, policy: { grants: [{ roles: "*", mutations: ["jot"] }], ...(kept ? { sees: [{ roles: "*", kinds: ["note"], own: true }] } : {}) }, seatMarks: (me: string) => `mark-of-${me}` });
    const view = store.seenBy(member);
    expect(view.seatMarkOf(member)).toBe(store.seatMarkOf(member));
    expect(view.seatMarkOf("ria")).toBe(store.seatMarkOf("ria"));
    expect(store.seatMarkOf(owner)).toBeDefined();
    expect(view.seatMarkOf(owner)).toBeUndefined();
    expect(view.seatMarkOf("olu")).toBeUndefined();
  });
});

describe("the key a seat's view answers with whose view it is", () => {
  it("is never among what the view holds, however it is listed", () => {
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

/** Whether a function a view hands on refuses, saying the part is the host's. */
function throwsTheHosts(read: () => unknown): boolean {
  try {
    read();
  } catch (error) {
    return /the host's/.test(String(error));
  }
  return false;
}
