import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineNode, logSeenBy, nodeRef, PermissionDeniedError, seatsKept, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import "../../src/field-sight.js";
import { answerSeenBy, leftOut } from "../../src/seat.js";
import { search } from "../../src/search.js";
import { seesEveryRecord, toldTouches, viewKey } from "../../src/seen.js";
import { keptOnEveryRecord } from "../../src/permissions/sight.js";
import { readLinkedRecord } from "../../src/linked.js";

/**
 * A SEAT BOUNDED BY ANOTHER SEAT'S SIGHT IS SERVED WHAT BOTH SEE (Graview
 * HQ feature:f-seat-bounded-by-another-seat).
 *
 * An owner viewing the app as a member must not be shown what is kept from
 * the owner: a secret held only by the member (owner-bound, as a gift
 * exchange's match is), a field the owner's sight hides, the member's own
 * conversation with the AI. `Principal.boundBy` serves the member's seat
 * bounded by the owner's: a record when both see it, a field kept when
 * either keeps it, a field naming a record either may not see cleared (or
 * the record withheld where it cannot be without it) — on every surface,
 * as the store moves — and says, yes or no, that something was left out.
 */
const person = defineNode("person", { fields: z.object({ name: z.string(), phone: z.string().optional() }), people: true, plural: "People" });
const secret = defineNode("secret", { fields: z.object({ title: z.string() }), edges: { heldBy: { to: ["person"], cardinality: "many" } }, label: (node) => node.title, plural: "Secrets" });
const gift = defineNode("gift", { fields: z.object({ title: z.string(), hint: nodeRef(["secret"]).optional() }), label: (node) => node.title, plural: "Gifts" });
const clue = defineNode("clue", { fields: z.object({ title: z.string(), secret: nodeRef(["secret"]) }), label: (node) => node.title, plural: "Clues" });
const chat = defineNode("chat", { fields: z.object({ words: z.string(), asker: z.string() }), plural: "Chats" });
const schema = createSchema([person, secret, gift, clue, chat]);
const { defineMutation, defineInvariant } = bindSchema(schema);
const addGift = defineMutation("add-gift", {
  title: "Add a gift",
  creates: ["gift"],
  input: z.object({ title: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.title, "gift"), kind: "gift", title: args.title });
  },
});
/** A rule about each secret: its problem names the secret, and is told only to a seat served it. */
const hinted = defineInvariant("a-secret-has-a-gift", {
  scope: { kind: "secret" },
  evaluate: ({ subject }) => [{ invariant: "a-secret-has-a-gift", label: "A secret has a gift", message: `${subject.title} has no gift yet.`, subjectId: subject.id, nodeIds: [subject.id], repairs: [] }],
});

const policy: Policy = {
  grants: [{ roles: "*", mutations: "*" }],
  sees: [
    { roles: ["member", "owner"], kinds: ["gift", "clue"] },
    { roles: ["member"], kinds: ["person"] },
    // The owner sees every person without a phone number.
    { roles: ["owner"], kinds: ["person"], hide: ["phone"] },
    // A secret is its holders' own, the owner held to it too.
    { roles: ["member", "owner"], kinds: ["secret"], via: "heldBy", owner: "bound" },
    // A conversation with the AI is its asker's.
    { roles: "*", kinds: ["chat"], mine: "asker" },
    // The host's sight of every record for its owners, as Graview Cloud hands one.
    { roles: ["owner"], kinds: ["secret", "gift", "clue"] },
    // An admin sees everything.
    { roles: ["admin"], kinds: ["person", "secret", "gift", "clue", "chat"] },
  ],
};

const olive: Principal = { kind: "human", id: "person:olive", name: "Olive", roles: ["owner"] };
const mia: Principal = { kind: "human", id: "person:mia", name: "Mia", roles: ["member"] };
const ada: Principal = { kind: "human", id: "person:ada", name: "Ada", roles: ["admin"] };
/** A guest sees only their own conversations. */
const gus: Principal = { kind: "human", id: "person:gus", name: "Gus", roles: ["guest"] };
const host: Principal = { kind: "system", id: "host" };
/** Mia's seat, as Olive views the app as her. */
const miaAsOlive: Principal = { ...mia, boundBy: olive };

const HIDDEN = ["Mia's own secret", "555 0101", "What Mia asked the AI", "A clue to Mia's secret"];

function club(): Store<AnySchema> {
  return new Store<AnySchema>({
    schema: schema as unknown as AnySchema,
    mutations: [addGift] as never,
    invariants: [hinted] as never,
    policy,
    snapshot: {
      nodes: [
        { id: "person:olive", kind: "person", name: "Olive" },
        { id: "person:mia", kind: "person", name: "Mia", phone: "555 0101" },
        { id: "secret:mine", kind: "secret", title: "Mia's own secret" },
        { id: "secret:shared", kind: "secret", title: "A secret they share" },
        { id: "secret:olives", kind: "secret", title: "Olive's own secret" },
        { id: "gift:scarf", kind: "gift", title: "A scarf", hint: "secret:mine" },
        { id: "gift:kite", kind: "gift", title: "A kite", hint: "secret:shared" },
        { id: "clue:one", kind: "clue", title: "A clue to Mia's secret", secret: "secret:mine" },
        { id: "clue:two", kind: "clue", title: "A clue they share", secret: "secret:shared" },
        { id: "chat:mia", kind: "chat", words: "What Mia asked the AI", asker: "person:mia" },
      ] as never,
      edges: [
        { kind: "heldBy", from: "secret:mine", to: "person:mia" },
        { kind: "heldBy", from: "secret:shared", to: "person:mia" },
        { kind: "heldBy", from: "secret:shared", to: "person:olive" },
        { kind: "heldBy", from: "secret:olives", to: "person:olive" },
      ],
    },
  });
}
const ids = (store: Store<AnySchema>, seat: Principal) =>
  store
    .seenBy(seat)
    .graph.allNodes()
    .map((node) => node.id)
    .sort();

describe("a seat bounded by another seat's sight", () => {
  it("is served only the records both seats see: not the member's own secret, nor the owner's", () => {
    const store = club();
    expect(ids(store, mia)).toContain("secret:mine");
    expect(ids(store, olive)).toContain("secret:olives");
    const bounded = ids(store, miaAsOlive);
    expect(bounded).toContain("secret:shared");
    expect(bounded).not.toContain("secret:mine");
    expect(bounded).not.toContain("secret:olives");
    expect(store.sees(miaAsOlive, "secret:mine")).toBe(false);
    expect(store.seenBy(miaAsOlive).graph.count("secret" as never)).toBe(1);
    expect(store.seenBy(miaAsOlive).graph.in("person:mia", "heldBy").map((node) => node.id)).toEqual(["secret:shared"]);
  });

  it("keeps a field either seat has kept, and clears a field naming a record either may not see, withholding a record that cannot be without it", () => {
    const store = club();
    const view = store.seenBy(miaAsOlive).graph;
    expect(store.seenBy(mia).graph.getNode("person:mia")).toMatchObject({ phone: "555 0101" });
    expect(view.getNode("person:mia")).not.toHaveProperty("phone");
    expect(view.getNode("gift:scarf")).toMatchObject({ title: "A scarf" });
    expect(view.getNode("gift:scarf")).not.toHaveProperty("hint");
    expect(view.getNode("gift:kite")).toMatchObject({ hint: "secret:shared" });
    expect(store.seenBy(mia).graph.getNode("clue:one")).toBeDefined();
    expect(view.getNode("clue:one")).toBeUndefined();
    expect(view.getNode("clue:two")).toBeDefined();
    expect(keptOnEveryRecord(policy, miaAsOlive, "person", "phone")).toBe(true);
    expect(keptOnEveryRecord(policy, mia, "person", "phone")).toBe(false);
  });

  it("tells it nothing kept from either on the snapshot, the log, a search, a name, the problems and an answer", () => {
    const store = club();
    store.apply({ name: "add-gift", args: { title: "A gift Mia added" } }, { author: mia });
    const view = store.seenBy(miaAsOlive);
    const served = JSON.stringify({
      snapshot: view.snapshot(),
      log: logSeenBy(store, miaAsOlive),
      viewLog: view.log.all(),
      found: ["secret", "555", "clue", "asked"].map((query) => search(store, query, { principal: miaAsOlive }).hits),
      problems: view.violations(),
      findings: view.findings(),
    });
    // Asked by its name, it names nothing, as for a record that is not there.
    expect(store.resolveRef({ name: "id", kinds: ["secret"] }, "Mia's own secret", miaAsOlive).ok).toBe(false);
    expect(store.resolveRef({ name: "id", kinds: ["secret"] }, "Mia's own secret", mia).ok).toBe(true);
    for (const hidden of HIDDEN) expect(served).not.toContain(hidden);
    expect(served).toContain("A secret they share");
    // Each seat alone is told what it sees.
    expect(JSON.stringify(store.seenBy(mia).violations())).toContain("Mia's own secret");
    // A change somebody else makes is told as both may see it.
    const made = store.applyPrimitives([{ op: "patch-node", id: "secret:mine", before: { title: "Mia's own secret" }, after: { title: "Mia's own secret, kept" } } as never], { author: host });
    const answered = JSON.stringify(answerSeenBy(store, miaAsOlive, made));
    expect(answered).not.toContain("Mia's own secret");
  });

  it("is told no seat binding, no time stamps and no record wholly where either seat is not", () => {
    const store = club();
    expect(seatsKept(mia)("person:mia")).toBe(true);
    expect(seatsKept(miaAsOlive)("person:mia")).toBe(false);
    expect(seesEveryRecord(store as never, mia)("chat")).toBe(false);
    expect(seesEveryRecord(store as never, ada)("secret")).toBe(true);
    expect(seesEveryRecord(store as never, { ...ada, boundBy: olive })("secret")).toBe(false);
    expect(toldTouches(store as never, ada)).toBe(true);
    expect(toldTouches(store as never, { ...ada, boundBy: olive })).toBe(false);
  });

  it("keeps its view apart from the member's own: another key, another view", () => {
    expect(viewKey(miaAsOlive, "head")).not.toBe(viewKey(mia, "head"));
    expect(viewKey(miaAsOlive, "head")).not.toBe(viewKey({ ...mia, boundBy: ada }, "head"));
    const store = club();
    const own = store.seenBy(mia);
    expect(store.seenBy(miaAsOlive)).not.toBe(own);
    expect(own.graph.getNode("secret:mine")).toBeDefined();
    expect(store.seenBy(miaAsOlive).graph.getNode("secret:mine")).toBeUndefined();
    expect([...store.kindsKeptFrom(mia)]).not.toContain("gift");
    expect([...store.kindsKeptFrom({ ...mia, boundBy: gus })]).toContain("gift");
  });

  it("says yes or no that something was left out, and nothing of what", () => {
    const store = club();
    expect(leftOut(store as never, miaAsOlive)).toBe(true);
    expect(leftOut(store as never, mia)).toBe(false);
    // Bounded by a seat that sees everything the member sees, nothing is left out.
    expect(leftOut(store as never, { ...mia, boundBy: ada })).toBe(false);
  });

  it("follows the store live: a record the owner comes to see shows, one kept from the owner after the view opened goes, and the signal moves with them", () => {
    const store = club();
    const view = store.seenBy(miaAsOlive);
    const kept = { ...mia, boundBy: ada };
    expect(view.graph.getNode("secret:mine")).toBeUndefined();
    // Olive comes to hold Mia's secret too: both see it now.
    store.applyPrimitives([{ op: "add-edge", edge: { kind: "heldBy", from: "secret:mine", to: "person:olive" } }], { author: host });
    expect(view.graph.getNode("secret:mine")).toMatchObject({ title: "Mia's own secret" });
    expect(view.graph.getNode("gift:scarf")).toMatchObject({ hint: "secret:mine" });
    expect(view.graph.getNode("clue:one")).toBeDefined();
    // Olive lets the shared one go: it is Mia's alone, and leaves the bounded view.
    store.applyPrimitives([{ op: "remove-edge", edge: { kind: "heldBy", from: "secret:shared", to: "person:olive" } }], { author: host });
    expect(view.graph.getNode("secret:shared")).toBeUndefined();
    expect(view.graph.getNode("gift:kite")).not.toHaveProperty("hint");
    expect(JSON.stringify(view.log.all())).not.toContain("A secret they share");
    // A new record of Mia's own after the view opened is kept from it.
    store.applyPrimitives([{ op: "add-node", node: { id: "chat:later", kind: "chat", words: "Mia asked again", asker: "person:mia" } }], { author: host });
    expect(view.graph.getNode("chat:later")).toBeUndefined();
    expect(JSON.stringify(view.snapshot())).not.toContain("Mia asked again");
    expect(store.seenBy(mia).graph.getNode("chat:later")).toBeDefined();
    // The signal follows: with every one of Mia's things taken out and her phone hidden from Olive still, something stays left out; bounded by the admin, nothing.
    expect(leftOut(store as never, miaAsOlive)).toBe(true);
    expect(leftOut(store as never, kept)).toBe(false);
    store.applyPrimitives([{ op: "patch-node", id: "person:mia", before: { phone: "555 0101" }, after: { phone: undefined } } as never], { author: host });
    for (const id of ["chat:mia", "chat:later"]) store.applyPrimitives([{ op: "remove-node", node: store.graph.getNode(id) as never }], { author: host });
    store.applyPrimitives([{ op: "remove-node", node: store.graph.getNode("secret:shared") as never }], { author: host });
    expect(leftOut(store as never, miaAsOlive)).toBe(false);
  });

  it("refuses every act, with no policy as with one, and offers none", () => {
    for (const store of [club(), new Store<AnySchema>({ schema: schema as unknown as AnySchema, mutations: [addGift] as never })]) {
      let refused: PermissionDeniedError["refusal"] | undefined;
      try {
        store.apply({ name: "add-gift", args: { title: "Snuck in" } }, { author: miaAsOlive });
      } catch (error) {
        if (error instanceof PermissionDeniedError) refused = error.refusal;
      }
      expect(refused?.readOnly).toBe(true);
      expect(store.graph.allNodes().some((node) => (node as { title?: string }).title === "Snuck in")).toBe(false);
      expect(store.permits({ name: "add-gift", args: { title: "x" } }, miaAsOlive).ok).toBe(false);
      expect(store.permittedMutations(miaAsOlive)).toEqual([]);
      expect(store.mayPropose({ name: "add-gift", args: { title: "x" } }, miaAsOlive)).toBe(false);
      // Through the bounded view too, and an undo of the member's own change.
      const made = store.apply({ name: "add-gift", args: { title: "Mia's gift" } }, { author: mia });
      expect(() => store.seenBy(miaAsOlive).apply({ name: "add-gift", args: { title: "Through the view" } } as never)).toThrow();
      expect(() => store.undo(made.ops[0]!.batch, { author: miaAsOlive })).toThrow();
      expect(store.graph.allNodes().some((node) => (node as { title?: string }).title === "Mia's gift")).toBe(true);
    }
  });

  it("reads another app's records as both see them, a linked record through the bounded viewer", () => {
    const store = club();
    const ref = (kind: string, id: string) => ({ address: "@club/club", kind, id });
    const viewer = { kind: "human", id: "person:mia", roles: ["member"], boundBy: { kind: "human", id: "person:olive", roles: ["owner"] } };
    expect(readLinkedRecord(store, ref("secret", "secret:mine"), { kind: "human", id: "person:mia", roles: ["member"] })).not.toBeNull();
    expect(readLinkedRecord(store, ref("secret", "secret:mine"), viewer)).toBeNull();
    expect(readLinkedRecord(store, ref("person", "person:mia"), viewer)?.fields).not.toHaveProperty("phone");
  });
});
