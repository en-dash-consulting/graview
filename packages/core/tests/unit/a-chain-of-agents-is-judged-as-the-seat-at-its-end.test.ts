import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { actingAs, bindSchema, createSchema, defineNode, isBounded, isVisitorSeat, NO_SEAT, seatKeyOf, seatsOf, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import { admitsSeat, membersOnly } from "../../src/permissions/sight.js";
import { credentialIdOf } from "../../src/permissions/conditions/credential.js";

/**
 * A CHAIN OF AGENTS IS JUDGED AS THE SEAT AT ITS END. An agent acting for an
 * agent acting for a person is judged as that person, however many agents
 * stand between them: its roles are what every seat in the chain holds, a
 * visitor or a seat on a link anywhere in it makes the chain a visitor's, a
 * bound anywhere in it bounds the chain, and two chains through different
 * agents are two seats. A chain deeper than any host builds holds no role,
 * and is judged as the seat that sees nothing and runs no act.
 */
const note = defineNode("note", { fields: z.object({ title: z.string() }), label: (node) => node.title, plural: "Notes" });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const jot = defineMutation("jot", {
  title: "Jot",
  creates: ["note"],
  input: z.object({ title: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.title, "note"), kind: "note", title: args.title });
  },
});
const policy: Policy = { roles: ["member"], grants: [{ roles: ["member"], mutations: "*" }], sees: [{ roles: ["member"], kinds: ["note"] }] };
const store = () => new Store({ schema: schema as AnySchema, mutations: [jot] as never, policy, snapshot: { nodes: [{ id: "note:a", kind: "note", title: "A" }] as never, edges: [] } });

const agent = (id: string, onBehalfOf: Principal, roles?: string[]): Principal => ({ kind: "agent", id, ...(roles ? { roles } : {}), onBehalfOf });
const member: Principal = { kind: "human", id: "person:mo", roles: ["member"] };
const formVisitor: Principal = { kind: "visitor", id: "visitor:1", roles: [] };
const signedOut: Principal = { kind: "human", shared: true, roles: [] };
const chain = (end: Principal, depth: number): Principal => {
  let at = end;
  for (let one = 0; one < depth; one += 1) at = agent(`agent:${one}`, at, one === depth - 1 ? undefined : ["member"]);
  return at;
};

describe("a chain of agents", () => {
  it("acts with the roles every seat in it holds, as the person at its end", () => {
    expect(actingAs(chain(member, 3))).toMatchObject({ id: "person:mo", roles: ["member"] });
    for (const end of [formVisitor, signedOut]) for (const depth of [2, 3, 5]) expect(actingAs(chain(end, depth)).roles).toEqual([]);
  });

  it("is a visitor's where its end is a visitor's, however deep", () => {
    for (const end of [formVisitor, signedOut]) for (const depth of [1, 2, 4]) expect(isVisitorSeat(chain(end, depth))).toBe(true);
    expect(isVisitorSeat(chain(member, 3))).toBe(false);
  });

  it("is shown nothing by a sight only members are shown by, where its end is a visitor's", () => {
    const sight = membersOnly({ roles: "*", kinds: ["note"] });
    for (const end of [formVisitor, signedOut]) for (const depth of [2, 3]) expect(admitsSeat(sight, chain(end, depth))).toBe(false);
    expect(admitsSeat(sight, chain(member, 3))).toBe(true);
  });

  it("is served and may do only what the seat at its end may", () => {
    const s = store();
    for (const end of [formVisitor, signedOut]) {
      const seat = chain(end, 2);
      expect(s.seenBy(seat).graph.has("note:a")).toBe(false);
      expect(s.permits({ name: "jot", args: { title: "B" } }, seat).ok).toBe(false);
    }
    expect(s.seenBy(chain(member, 3)).graph.has("note:a")).toBe(true);
    expect(s.permits({ name: "jot", args: { title: "B" } }, chain(member, 3)).ok).toBe(true);
  });

  it("is bounded where any seat in it is, and is judged as each bound", () => {
    const bound: Principal = { kind: "human", id: "person:viewer", roles: [] };
    const seat = agent("agent:a", agent("agent:b", { ...member, boundBy: bound }));
    expect(isBounded(seat)).toBe(true);
    const seats = seatsOf(seat);
    expect(seats).toHaveLength(2);
    expect(seats.some((one) => one.id === "person:viewer")).toBe(true);
    // The seat itself, its bound left off at every depth.
    expect(isBounded(seats[0]!)).toBe(false);
    const s = store();
    expect(s.seenBy(seat).graph.has("note:a")).toBe(false);
    expect(s.permits({ name: "jot", args: { title: "B" } }, seat).ok).toBe(false);
  });

  it("came in on the credential of the seat at its end, whatever an agent in it names", () => {
    const person: Principal = { ...member, credential: "pass:narrow" } as Principal;
    const seat = { ...agent("agent:a", { ...agent("agent:b", person), credential: "pass:wide" } as Principal), credential: "pass:wider" } as Principal;
    expect(credentialIdOf(seat)).toBe("pass:narrow");
    expect(credentialIdOf(chain(person, 20))).toBeUndefined();
  });

  it("is a seat of its own through each agent in it", () => {
    const through = (middle: string) => agent("agent:a", agent(middle, member));
    expect(seatKeyOf(through("agent:b"))).not.toBe(seatKeyOf(through("agent:c")));
    expect(seatKeyOf(through("agent:b"))).toBe(seatKeyOf(through("agent:b")));
  });

  it("deeper than any host builds holds no role, and is served nothing and runs no act", () => {
    const deep = chain(member, 20);
    expect(actingAs(deep).roles).toEqual([]);
    expect(isVisitorSeat(deep)).toBe(true);
    expect(seatsOf(deep)).toEqual([NO_SEAT]);
    expect(seatKeyOf(deep)).toBe(seatKeyOf(NO_SEAT));
    expect(store().seenBy(deep).graph.has("note:a")).toBe(false);
    expect(store().permits({ name: "jot", args: { title: "B" } }, deep).ok).toBe(false);
  });
});
