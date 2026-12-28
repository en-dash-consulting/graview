import "@graview/core/field-sight";
import "@graview/core/publishing";
import { bindSchema, createSchema, defineNode, PUBLISH, Store, z, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { member, MUTATIONS, policy, schema, visitor } from "../../../core/tests/support/kept-billing.js";
import { health } from "../../src/index.js";

/*
 * HEALTH COUNTS WHAT A SEAT IS SERVED OF WHAT NO LONGER FITS. Asked as a
 * seat, `findings` is the count that seat's own view says; asked as the
 * host, the whole store's.
 */
const misfit = (billing: unknown) =>
  new Store<AnySchema>({
    schema: schema as never,
    mutations: MUTATIONS as never,
    policy,
    snapshot: { nodes: [{ id: "workspace:acme", kind: "workspace", name: "Acme", slug: "acme", billing }], edges: [] } as never,
  });
const counted = (store: Store<AnySchema>, seat?: Principal) => health(store, seat ? { seat } : {}).findings;

describe("health counts what a seat is served", () => {
  it("counts a seat the findings its own view says, and the host every one", () => {
    const store = misfit(4040);
    expect(counted(store)).toBe(1);
    expect(counted(store, member)).toBe(1);
    expect(counted(store, visitor)).toBe(store.seenBy(visitor).findings().length);
    expect(counted(store, visitor)).toBe(0);
  });

  it("counts a seat none of the findings about a record it is not served", () => {
    const store = new Store<AnySchema>({
      schema: schema as never,
      mutations: MUTATIONS as never,
      policy: { ...policy, sees: policy.sees!.filter((sight) => !(sight.roles as readonly string[]).includes("visitor") || !(sight.kinds as readonly string[]).includes("workspace")) },
      snapshot: { nodes: [{ id: "workspace:acme", kind: "workspace", name: "Acme", slug: "acme", billing: 4040 }], edges: [] } as never,
    });
    expect(counted(store)).toBe(1);
    expect(counted(store, visitor)).toBe(0);
    expect(counted(store, { kind: "human" })).toBe(0);
  });
});

describe("health asked as a reader of an app that publishes", () => {
  const note = defineNode("note", { fields: z.object({ label: z.string(), size: z.number().optional() }), edges: { follows: { to: ["note"] } }, plural: "Notes" });
  const notes = createSchema([note]);
  const { defineMutation } = bindSchema(notes);
  const add = defineMutation("add-note", {
    title: "Add a note",
    creates: ["note"],
    input: z.object({ id: z.string(), label: z.string() }),
    apply(ctx, args) {
      ctx.addNode({ id: args.id, kind: "note", label: args.label } as never);
    },
  });
  const remove = defineMutation("remove-note", {
    title: "Remove a note",
    input: z.object({ id: z.string() }),
    apply(ctx, args) {
      ctx.removeNode(args.id);
    },
  });
  const editor: Principal = { kind: "human", id: "pat", roles: ["editor"] };
  const reader: Principal = { kind: "human", id: "rae", roles: ["reader"] };
  const published = (snapshot: object) => {
    const store = new Store<AnySchema>({
      schema: notes as never,
      mutations: [add, remove] as never,
      policy: { grants: [{ roles: ["editor"], mutations: "*" }], sees: [{ roles: "*", kinds: ["note"] }] },
      publishing: { mode: "on-publish", working: ["editor"], publishers: ["editor"] },
      snapshot: snapshot as never,
    });
    store.apply({ name: PUBLISH, args: {} }, { author: editor });
    return store;
  };

  it("counts a reader what was published of what no longer fits, whatever the drafts since", () => {
    const store = published({ nodes: [{ id: "note:bad", kind: "note", label: "Bad", size: "large" }], edges: [] });
    expect(counted(store, reader)).toBe(1);
    store.apply({ name: "remove-note", args: { id: "note:bad" } }, { author: editor });
    expect(counted(store, reader)).toBe(1);
    expect(counted(store, { kind: "human" })).toBe(1);
    expect(counted(store)).toBe(0);
  });

  it("names a reader no link of a record it was not published", () => {
    const held = published({ nodes: [], edges: [] });
    held.apply({ name: "add-note", args: { id: "note:two", label: "Two" } }, { author: editor });
    // The head's graph holding a link that dangles from the record the draft made, as a store gone wrong underneath would.
    const dangling = { kind: "follows", from: "note:two", to: "note:ghost" };
    const edges = held.graph.allEdges.bind(held.graph);
    Object.defineProperty(held.graph, "allEdges", { value: () => [...edges(), dangling] });
    const store = held;
    expect(health(store).danglingEdges).toEqual(["follows:note:two->note:ghost"]);
    expect(health(store, { seat: reader }).danglingEdges).toEqual([]);
    expect(health(store, { seat: { kind: "human" } }).danglingEdges).toEqual([]);
  });
});
