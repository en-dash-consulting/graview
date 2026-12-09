import { describe, expect, it } from "vitest";
import { PERSON_SEAT, Store, type AnySchema, type Principal } from "../../src/index.js";
import { compileDocument } from "../../src/check.js";
import { editDocument, type GraviewDocument } from "../../src/document/index.js";

/*
 * THE OWNER ENTERED ALREADY IS MATCHED, NOT MADE AGAIN (Graview HQ
 * feature:f-sights-sharp-edges).
 *
 * A kind that already held records — the owner's among them, under their
 * name — was made the people (`set-people`), and the owner's first act
 * done as them made a second record beside their own: a profile's person
 * is made on first use. Now the owner is bound to the one record of the
 * people that bears their name and is nobody's. Only the owner, who sees
 * and may change every record already: anybody else's person is made, as
 * before, and so is the owner's where two records bear the name.
 */
const crew = {
  format: "graview-document",
  formatVersion: 1,
  name: "Crew",
  roles: ["owner", "member"],
  kinds: {
    sailor: { noun: "sailor", plural: "sailors", fields: { name: { type: "string", required: true } } },
    watch: { noun: "watch", plural: "watches", fields: { title: { type: "string", required: true } }, edges: { keptBy: { to: ["sailor"], description: "who keeps it", inverse: "the watches they keep" } } },
  },
  acts: { "keep-watch": { title: "I'll keep it", on: "watch", effects: [{ connect: "keptBy", from: "$subject", to: "$me" }] } },
  policy: { grants: [{ roles: ["owner", "member"], mutations: ["keep-watch"] }] },
} as unknown as GraviewDocument;

/** The crew after set-people, over the records it held before. */
function storeOf(sailors: readonly { readonly id: string; readonly name: string }[], document: GraviewDocument = crew) {
  const edited = editDocument(document, [{ op: "set-people", kind: "sailor", people: true }]);
  if (!edited.ok) throw new Error(JSON.stringify(edited.findings));
  const compiled = compileDocument(edited.document);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const { app } = compiled;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    ...(app.policy ? { policy: app.policy } : {}),
    snapshot: { nodes: [...sailors.map((one) => ({ ...one, kind: "sailor" })), { id: "watch:dawn", kind: "watch", title: "Dawn" }], edges: [] } as never,
  });
}

const nick: Principal = { kind: "human", id: "acct-nick", roles: ["owner"], profile: { id: "prf_nick", name: "Nick Daniel" } };
const sailors = (store: Store<AnySchema>) => store.graph.allNodes().filter((one) => one.kind === "sailor");

describe("the owner's first act done as them, once a kind with records is the people", () => {
  it("binds the owner to the record bearing their name instead of making a second", () => {
    const store = storeOf([
      { id: "sailor:nick", name: "nick  daniel" },
      { id: "sailor:ann", name: "Ann" },
    ]);
    store.apply({ name: "keep-watch", args: { id: "watch:dawn" } }, { author: nick });
    expect(sailors(store)).toHaveLength(2);
    expect(store.graph.getNode("sailor:nick")).toMatchObject({ [PERSON_SEAT]: "acct-nick~prf_nick" });
    expect(store.personOf(nick)).toBe("sailor:nick");
    expect(store.graph.out("watch:dawn", "keptBy" as never).map((one) => one.id)).toEqual(["sailor:nick"]);
  });

  it("makes a person for a member who is not the owner, though a record bears their name", () => {
    const store = storeOf([{ id: "sailor:ann", name: "Ann" }]);
    const ann: Principal = { kind: "human", id: "acct-ann", roles: ["member"], profile: { id: "prf_ann", name: "Ann" } };
    store.apply({ name: "keep-watch", args: { id: "watch:dawn" } }, { author: ann });
    expect(sailors(store)).toHaveLength(2);
    expect(store.graph.getNode("sailor:ann")).not.toHaveProperty(PERSON_SEAT);
  });

  it("makes the owner a person where two records bear the name, or the one that does is somebody's", () => {
    const twice = storeOf([
      { id: "sailor:nick", name: "Nick Daniel" },
      { id: "sailor:nick-2", name: "Nick Daniel" },
    ]);
    twice.apply({ name: "keep-watch", args: { id: "watch:dawn" } }, { author: nick });
    expect(sailors(twice)).toHaveLength(3);

    const taken = storeOf([{ id: "sailor:nick", name: "Nick Daniel", [PERSON_SEAT]: "acct-other" } as never]);
    taken.apply({ name: "keep-watch", args: { id: "watch:dawn" } }, { author: nick });
    expect(sailors(taken)).toHaveLength(2);
    expect(taken.graph.getNode("sailor:nick")).toMatchObject({ [PERSON_SEAT]: "acct-other" });
  });

  it("makes the owner a person where the one record bearing the name is one a member made", () => {
    const acts = { ...(crew as unknown as { acts: object }).acts, "add-sailor": { title: "Add a sailor", creates: "sailor", writes: ["name"] } };
    const open = { ...crew, acts, policy: { grants: [{ roles: ["owner", "member"], mutations: "*" }] } } as unknown as GraviewDocument;
    const store = storeOf([], open);
    const ann: Principal = { kind: "human", id: "acct-ann", roles: ["member"] };
    store.apply({ name: "add-sailor", args: { name: "Nick Daniel" } }, { author: ann });
    const planted = sailors(store)[0]!.id;
    store.apply({ name: "keep-watch", args: { id: "watch:dawn" } }, { author: nick });
    expect(sailors(store)).toHaveLength(2);
    expect(store.personOf(nick)).not.toBe(planted);
    expect(store.graph.getNode(planted)).not.toHaveProperty(PERSON_SEAT);
  });
});
