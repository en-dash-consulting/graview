import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineNode, MOST_BOUNDS, NO_SEAT, seatKeyOf, seatsOf, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";

/**
 * A SEAT BOUNDED PAST WHAT CAN BE READ IS SERVED NOTHING. A seat's bounds are
 * read whole or not at all: bounds more than `MOST_BOUNDS` seats deep, or a
 * bound that bounds a seat it is bounded by, are judged as `NO_SEAT`, which
 * no sight reaches — not even one for every role — and, a bounded seat, it
 * runs no act. The same bound named twice is one bound.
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
const policy: Policy = { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: "*", kinds: ["note"] }] };
const member: Principal = { kind: "human", id: "person:mia", roles: ["member"] };
const owner: Principal = { kind: "human", id: "person:olive", roles: ["owner"] };

const store = () => new Store<AnySchema>({ schema: schema as unknown as AnySchema, mutations: [jot] as never, policy, snapshot: { nodes: [{ id: "note:one", kind: "note", title: "One" }], edges: [] } as never });
const notes = (s: Store<AnySchema>, seat: Principal) => s.seenBy(seat).graph.nodesOfKind("note" as never).length;

/** A seat bounded `depth` seats deep, each by the owner's seat. */
function bounded(depth: number): Principal {
  let seat: Principal = owner;
  for (let at = 1; at < depth; at++) seat = { ...owner, id: `person:owner-${at}`, boundBy: seat };
  return seat;
}

describe("a seat bounded past what can be read is served nothing", () => {
  it("serves a seat bounded as deep as can be read what both see", () => {
    const seat = bounded(MOST_BOUNDS);
    expect(seatsOf(seat)).toHaveLength(MOST_BOUNDS);
    expect(notes(store(), seat)).toBe(1);
  });

  it("serves nothing to a seat bounded deeper, and refuses its acts", () => {
    const seat = bounded(MOST_BOUNDS + 1);
    expect(seatsOf(seat)).toEqual([NO_SEAT]);
    const s = store();
    expect(notes(s, seat)).toBe(0);
    expect(() => s.apply({ name: "jot", args: { title: "Two" } }, { author: seat })).toThrow();
  });

  it("serves nothing to a seat whose bounds bound each other", () => {
    const one: Principal & { boundBy?: Principal } = { ...member };
    const two: Principal = { ...owner, boundBy: one };
    one.boundBy = two;
    expect(seatsOf(one)).toEqual([NO_SEAT]);
    expect(notes(store(), one)).toBe(0);
    const agent: Principal = { kind: "agent", id: "helper", roles: ["member"], onBehalfOf: one };
    expect(seatsOf(agent)).toEqual([NO_SEAT]);
  });

  it("judges one bound named twice once", () => {
    const agent: Principal = { kind: "agent", id: "helper", roles: ["member"], boundBy: owner, onBehalfOf: { ...member, boundBy: owner } };
    expect(seatsOf(agent)).toHaveLength(2);
    expect(notes(store(), agent)).toBe(1);
  });

  it("keys a seat by the seat bounding it", () => {
    expect(seatKeyOf({ ...member, boundBy: owner })).not.toBe(seatKeyOf(member));
    expect(seatKeyOf({ ...member, boundBy: owner })).not.toBe(seatKeyOf({ ...member, boundBy: { ...owner, roles: ["member"] } }));
    expect(seatKeyOf({ ...member, linkVisitor: true })).not.toBe(seatKeyOf(member));
  });

  it("keeps the seat served nothing apart from a seat with no id and no role, in either order", () => {
    const nobody: Principal = { kind: "human", roles: [] };
    expect(seatKeyOf(NO_SEAT)).not.toBe(seatKeyOf(nobody));
    const first = store();
    expect([notes(first, nobody), notes(first, bounded(MOST_BOUNDS + 1))]).toEqual([1, 0]);
    const second = store();
    expect([notes(second, bounded(MOST_BOUNDS + 1)), notes(second, nobody)]).toEqual([0, 1]);
  });
});
