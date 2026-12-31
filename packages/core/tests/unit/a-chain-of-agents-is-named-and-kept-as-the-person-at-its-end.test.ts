import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { bindPerson, hostSeat } from "../../src/binding.js";
import { BIND_PERSON, bindSchema, createSchema, defineNode, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import { madeByFor } from "../../src/made-by.js";
import { toucherOf } from "../../src/graph/touched.js";
import { subscriberOf } from "../../src/subscription-shape.js";

/**
 * A CHAIN OF AGENTS IS NAMED AND KEPT AS THE PERSON AT ITS END. Whoever
 * reads the log is told the person a chain of agents acted for as that
 * person is told by one agent: by their record, never their account; a
 * chain ending at the seat signed-out visitors share made nothing of its
 * own; and a subscription is the person's, with the roles the chain acts
 * with.
 */
const agent = (id: string, onBehalfOf: Principal, roles?: string[]): Principal => ({ kind: "agent", id, ...(roles ? { roles } : {}), onBehalfOf });
const deep = (end: Principal, depth: number): Principal => {
  let at = end;
  for (let one = 0; one < depth; one += 1) at = agent(`agent:${one}`, at);
  return at;
};

describe("the log, read by another member", () => {
  const participant = defineNode("participant", { people: true, label: (node) => node.name, fields: z.object({ name: z.string() }) });
  const gift = defineNode("gift", { label: (node) => node.title, fields: z.object({ title: z.string() }) });
  const schema = createSchema([participant, gift]);
  const { defineMutation } = bindSchema(schema);
  const addGift = defineMutation("add-gift", { title: "Add a gift", creates: ["gift"], input: z.object({ title: z.string() }), apply: (ctx, args) => ctx.addNode({ id: ctx.freshId(args.title, "gift"), kind: "gift", title: args.title }) });
  const policy: Policy = { grants: [{ roles: ["member"], mutations: ["add-gift"] }], sees: [{ roles: ["member"], kinds: ["participant", "gift"] }] };
  const bud = { kind: "human", id: "acct-bud", name: "budster", roles: ["member"], session: "sess-123" } as unknown as Principal;
  const ann: Principal = { kind: "human", id: "acct-ann", roles: ["member"] };

  it("names the person a chain of agents acted for by their record, however deep", () => {
    for (const depth of [1, 2, 3]) {
      const store = new Store<AnySchema>({ schema: schema as AnySchema, mutations: [addGift] as never, policy, snapshot: { nodes: [{ id: "participant:bud", kind: "participant", name: "Bud" }] as never, edges: [] } });
      bindPerson(store as never, bud, "participant:bud", { author: hostSeat({ id: "host" }) });
      store.apply({ name: "add-gift", args: { title: "A ball" } }, { author: deep(bud, depth) });
      const said = JSON.stringify(store.seenBy(ann).log.all().filter((op) => op.mutation?.name !== BIND_PERSON).map((op) => op.author));
      expect(said).toContain("participant:bud");
      expect(said).not.toContain("acct-bud");
      expect(said).not.toContain("sess-123");
    }
  });
});

describe("what a chain made", () => {
  it("is nothing of its own where it ends at the seat signed-out visitors share", () => {
    const note = defineNode("note", { fields: z.object({ title: z.string() }), label: (node) => node.title, plural: "Notes" });
    const schema = createSchema([note]);
    const { defineMutation } = bindSchema(schema);
    const jot = defineMutation("jot", { title: "Jot", creates: ["note"], input: z.object({ title: z.string() }), apply: (ctx, args) => ctx.addNode({ id: ctx.freshId(args.title, "note"), kind: "note", title: args.title }) });
    const store = new Store<AnySchema>({ schema: schema as AnySchema, mutations: [jot] as never, policy: { roles: ["member"], grants: [{ roles: "*", mutations: "*", visitors: true }], sees: [{ roles: "*", kinds: ["note"], visitors: true } as never] } });
    const shared: Principal = { kind: "human", id: "public", shared: true, roles: [] };
    store.apply({ name: "jot", args: { title: "by a visitor" } }, { author: shared });
    const made = store.graph.allNodes()[0]! as { id: string; kind: string };
    for (const depth of [0, 1, 2, 3]) expect(madeByFor(store as never, deep(shared, depth))(made)).not.toHaveProperty("$mine", true);
  });
});

describe("who made a record", () => {
  it("is kept as the person at the end of the chain, however deep", () => {
    for (const depth of [1, 2, 3]) expect(toucherOf(deep({ kind: "human", id: "person:ada", roles: ["member"] }, depth) as never)).toBe("person:ada");
    expect(toucherOf(deep({ kind: "human", id: "person:ada", roles: ["member"] }, 20) as never)).toBe("agent");
  });
});

describe("a subscription", () => {
  it("is the person's at the end of the chain, with the roles the chain acts with", () => {
    const mo: Principal = { kind: "human", id: "person:mo", roles: ["member"] };
    const seat = agent("agent:a", agent("agent:b", mo, ["owner", "member"]));
    expect(subscriberOf(seat)).toMatchObject({ kind: "human", id: "person:mo", roles: ["member"] });
    expect(subscriberOf(agent("agent:a", agent("agent:b", { kind: "human", id: "public", shared: true, roles: [] }, ["member"])))).toMatchObject({ shared: true, roles: [] });
  });
});
