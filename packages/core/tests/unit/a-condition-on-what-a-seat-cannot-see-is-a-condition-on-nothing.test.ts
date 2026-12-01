import { describe, expect, it } from "vitest";
import { createSchema, defineNode, Store, z, type AnySchema, type Principal } from "../../src/index.js";
import { search } from "../../src/search.js";
import "../../src/field-sight.js";
import { parent, world } from "../support/hidden-phones.js";

/*
 * A CONDITION ON WHAT A SEAT CANNOT SEE IS A CONDITION ON NOTHING. A field a
 * seat's sight keeps on every record of a kind is, for that seat, a field the
 * kind does not have: a search that names it answers as a search naming a
 * field no kind has. A field with no value holds no value asked for. And a
 * condition on a link reads the far records as the seat is served them.
 */

const found = (store: Store<AnySchema>, query: string, seat: Principal, everyCondition = false) => {
  const result = search(store, query, { principal: seat, everyCondition });
  return JSON.stringify({ hits: result.hits.map((hit) => ("id" in hit ? hit.id : hit.about)), byKind: result.byKind, total: result.total, conditions: result.conditions.map((c) => c.admittedBy) });
};

describe("a condition on what a seat cannot see is a condition on nothing", () => {
  it("answers a condition on a field kept on every record as one on a field no kind has, whatever the field holds", () => {
    // A parent sees a contact's name and nothing else.
    for (const query of ["kind:contact phone:555", "kind:contact phone>1", "kind:contact Doc phone:555", "kind:contact phone:undefined"]) {
      for (const every of [false, true]) {
        const hidden = found(world("555 0101"), query, parent, every);
        expect(hidden, query).toBe(found(world("555 0101"), query.replace("phone", "nosuchfield"), parent, every));
        expect(hidden, query).toBe(found(world("777 0202"), query, parent, every));
        expect(hidden, query).toBe(found(world(undefined), query, parent, every));
      }
    }
  });

  it("held to every condition, a kind that cannot be narrowed by one finds nothing", () => {
    const store = world("555 0101");
    expect(JSON.parse(found(store, "Doc nosuchfield:1", parent)).total).toBe(1);
    expect(JSON.parse(found(store, "Doc nosuchfield:1", parent, true)).total).toBe(0);
  });

  it("finds no record by a value it does not hold", () => {
    const hits = (query: string) => search(world("555 0101"), query, { principal: parent }).hits;
    expect(hits("phone:undefined")).toEqual([]);
    expect(hits("medical:undefined")).toEqual([]);
  });

  it("reads a condition on a link through the records the seat is served", () => {
    const note = defineNode("note", { fields: z.object({ title: z.string() }), edges: { about: { to: ["secret"], cardinality: "one" } }, plural: "Notes" });
    const secret = defineNode("secret", { fields: z.object({ title: z.string() }), plural: "Secrets" });
    const store = new Store<AnySchema>({
      schema: createSchema([note, secret]) as unknown as AnySchema,
      policy: { roles: ["reader", "keeper"], grants: [], sees: [{ roles: ["reader"], kinds: ["note"] }, { roles: ["keeper"], kinds: ["note", "secret"] }] },
      snapshot: {
        nodes: [
          { id: "note:a", kind: "note", title: "Plain" },
          { id: "note:b", kind: "note", title: "Tied" },
          { id: "secret:x", kind: "secret", title: "Vault" },
        ],
        edges: [{ kind: "about", from: "note:b", to: "secret:x" }],
      } as never,
    });
    const reader: Principal = { kind: "human", id: "r", roles: ["reader"] };
    const keeper: Principal = { kind: "human", id: "k", roles: ["keeper"] };
    const ids = (query: string, seat: Principal) => search(store, `kind:note ${query}`, { principal: seat }).hits.map((hit) => ("id" in hit ? hit.id : hit.about));
    expect(ids("about:*", keeper)).toEqual(["note:b"]);
    expect(ids("about:secret:x", keeper)).toEqual(["note:b"]);
    expect(ids("about:*", reader)).toEqual([]);
    expect(ids("about:secret:x", reader)).toEqual([]);
    expect(ids("about:none", reader).sort()).toEqual(["note:a", "note:b"]);
  });

  it("still narrows by a link for a seat whose sight lists only some fields", () => {
    const note = defineNode("note", { fields: z.object({ title: z.string(), body: z.string().optional() }), edges: { next: { to: ["note"], cardinality: "one" } }, plural: "Notes" });
    const store = new Store<AnySchema>({
      schema: createSchema([note]) as unknown as AnySchema,
      policy: { roles: ["reader"], grants: [], sees: [{ roles: ["reader"], kinds: ["note"], fields: ["title"] }] },
      snapshot: { nodes: [{ id: "note:a", kind: "note", title: "First", body: "x" }, { id: "note:b", kind: "note", title: "Second" }], edges: [{ kind: "next", from: "note:a", to: "note:b" }] } as never,
    });
    const reader: Principal = { kind: "human", id: "r", roles: ["reader"] };
    const ids = (query: string) => search(store, `kind:note ${query}`, { principal: reader, everyCondition: true }).hits.map((hit) => ("id" in hit ? hit.id : hit.about));
    expect(ids("next:note:b")).toEqual(["note:a"]);
    expect(ids("body:x")).toEqual([]);
  });
});
