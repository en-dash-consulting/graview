import { describe, expect, it } from "vitest";
import { bindPerson, hostSeat } from "../../src/binding.js";
import { findLinkedRecords, readLinkedRecord, walkLinkedRecord } from "../../src/linked.js";
import { bindSchema, createSchema, defineNode, nodeRef, Store, valuesSaid, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";

/**
 * ANOTHER APP IS TOLD A NAME, NEVER AN ACCOUNT ID. A record read across a
 * link is handed to the linking app's pages and views; who made or last
 * changed it is said there as the person's record the account is bound to,
 * or as a word, never as the account.
 */
const participant = defineNode("participant", { people: true, label: (n: any) => n.name, fields: z.object({ name: z.string() }) } as never);
const gift = defineNode("gift", { label: (n: any) => n.title, fields: z.object({ title: z.string() }), edges: { givenBy: { to: ["participant"] } } } as never);
const schema = createSchema([participant, gift]);
const { defineMutation } = bindSchema(schema);
const addGift = defineMutation("add-gift", { title: "Add a gift", creates: ["gift"], input: z.object({ title: z.string() }), apply: (ctx: any, args: any) => ctx.addNode({ id: ctx.freshId(args.title, "gift"), kind: "gift", title: args.title }) } as never);
const give = defineMutation("give", { title: "Give", input: z.object({ id: nodeRef(["gift"]), by: nodeRef(["participant"]) }), apply: (ctx: any, args: any) => ctx.addEdge({ kind: "givenBy", from: args.id, to: args.by }) } as never);
const policy: Policy = { grants: [{ roles: ["member"], mutations: "*" }], sees: [{ roles: ["member"], kinds: ["participant", "gift"] }] };

const bud: Principal = { kind: "human", id: "bud@mail.example", name: "Bud", roles: ["member"] };
const ann: Principal = { kind: "human", id: "ann@mail.example", name: "Ann", roles: ["member"] };
const reader = { kind: "human", id: "cy@mail.example", roles: ["member"] };

function family(): Store<AnySchema> {
  const store = new Store<AnySchema>({ schema, mutations: [addGift, give] as never, policy, snapshot: { nodes: [{ id: "participant:bud", kind: "participant", name: "Bud" }], edges: [] } } as never);
  bindPerson(store, bud, "participant:bud", { author: hostSeat({ id: "host" }) });
  store.apply({ name: "add-gift", args: { title: "A kite" } }, { author: bud });
  store.apply({ name: "add-gift", args: { title: "A ball" } }, { author: ann });
  store.apply({ name: "give", args: { id: "gift:a-ball", by: "participant:bud" } }, { author: ann });
  return store;
}

describe("another app is told a name, never an account id", () => {
  it("reads, finds and walks records saying their makers as records or words", () => {
    const store = family();
    const kite = readLinkedRecord(store, { address: "family", kind: "gift", id: "gift:a-kite" }, reader);
    const ball = readLinkedRecord(store, { address: "family", kind: "gift", id: "gift:a-ball" }, reader);
    expect(kite?.fields["createdBy"]).toBe("participant:bud");
    expect(ball?.fields["createdBy"]).toBe("someone");
    const found = findLinkedRecords(store, { address: "family", kinds: ["gift"], query: "", limit: 10 }, reader);
    const walked = walkLinkedRecord(store, { from: { address: "family", kind: "participant", id: "participant:bud" }, relation: "givenBy", direction: "in" }, reader);
    expect(walked?.map((one) => one.id)).toEqual(["gift:a-ball"]);
    const said = JSON.stringify([kite, ball, found, walked]);
    for (const account of ["bud@mail.example", "ann@mail.example"]) expect(said).not.toContain(account);
  });

  it("says a maker a value is worked out from as the field itself is said, and leaves every other value as it is", () => {
    const said = valuesSaid(family())({ maker: "ann@mail.example", makers: ["bud@mail.example", "a kite"], count: 2 });
    expect(said).toEqual({ maker: "someone", makers: ["participant:bud", "a kite"], count: 2 });
  });
});
