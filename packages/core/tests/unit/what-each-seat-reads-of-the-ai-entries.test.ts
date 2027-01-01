import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, Store, z, type AnySchema, type Principal } from "../../src/index.js";
import { interactionBy, interactionsOf, interactionsServed, interactionServed, interactionTurn, type AiInteraction } from "../../src/catalog.js";
import { SHARE_CONVERSATION } from "../../src/rooms.js";
import { ownFriction, type FrictionEvent } from "../../src/friction.js";
import { ownTold, toldFor, type Telling } from "../../src/told.js";

/*
 * WHAT EACH SEAT READS OF THE AI'S ENTRIES: the seat every signed-out
 * visitor shares reads only what the same visitor asked, a seat naming no
 * visitor reads none, a member and the owner read only what they asked,
 * and everybody but the host's own seat and that visitor is served them
 * without the host's key for the visitor.
 */

const installation = declareInstallation({ roles: ["owner", "editor"], admin: "owner" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const app = defineApp({
  name: "entries",
  schema: createSchema([task, ...installation.kinds]),
  mutations: [...installation.mutations] as never,
  policy: installation.withPolicy({ grants: [{ roles: ["owner", "editor"], mutations: "*" }], sees: [{ roles: "*", kinds: ["task", "user"] }] }),
});

const ONE = "a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1";
const TWO = "b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2";
const seat = { kind: "human", id: "anonymous", name: "Anyone", roles: [], shared: true } as const;
const first: Principal = { ...seat, visitorKey: ONE };
const second: Principal = { ...seat, visitorKey: TWO };
const nobody: Principal = { ...seat };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["owner"] };
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["editor"] };
const host: Principal = { kind: "system" };
const aiFor = (who: Principal): Principal => ({ kind: "agent", id: "ai", name: "AI", onBehalfOf: who });

const people = [
  { id: "user:nora", kind: "user", label: "Nora", email: "nora@home.test", roles: ["owner"], status: "active" },
  { id: "user:sam", kind: "user", label: "Sam", email: "sam@home.test", roles: ["editor"], status: "active" },
];

let clock = 0;
const open = () => {
  clock = 0;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    now: () => `2026-12-30T09:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [{ id: "task:van", kind: "task", label: "Book the van" }, ...people] as never, edges: [] },
  });
};

const entry = (id: string, by: Principal, said: string): AiInteraction => ({
  id,
  at: `2026-12-30T09:00:0${id.length % 10}.000Z`,
  by,
  target: { on: "record", id: "task:van" },
  targetLabel: "Book the van",
  ask: { kind: "ask", said },
  offered: [{ id: "fill:task:van:label", type: "fill", label: "Label: Van booked" }],
  outcome: "offered",
  answer: `Answered: ${said}`,
});

/** Each seat's entry kept in the graph, as the AI desk keeps it. */
function kept(): Store<AnySchema> {
  const store = open();
  for (const [id, who, said] of [
    ["ai-first", first, "What did the first visitor ask?"],
    ["ai-second", second, "What did the second visitor ask?"],
    ["ai-sam", sam, "What did Sam ask?"],
  ] as const) {
    store.apply(interactionTurn(store, entry(id, who, said))!, { author: aiFor(who) });
  }
  return store;
}

const read = (store: Store<AnySchema>, who: Principal) => interactionsOf(store.seenBy(who).graph as never, { principal: who, policy: store.policy });

describe("the AI's entries kept in the graph", () => {
  it("are each visitor's own to read back, and no other visitor's", () => {
    const store = kept();
    expect(read(store, first).map((one) => one.id)).toEqual(["ai-first"]);
    expect(read(store, second).map((one) => one.id)).toEqual(["ai-second"]);
  });

  it("are read back by the visitor who asked them as theirs, with their own key", () => {
    const store = kept();
    const [mine] = read(store, first);
    expect(mine!.by).toMatchObject({ id: "anonymous", shared: true, visitorKey: ONE });
    expect(interactionBy(mine!, first)).toBe(true);
    expect(interactionBy(mine!, second)).toBe(false);
    expect(interactionBy(mine!, nobody)).toBe(false);
  });

  it("are none of a seat that names no visitor", () => {
    const store = kept();
    expect(read(store, nobody)).toEqual([]);
  });

  it("never keep the host's key for a visitor in the graph", () => {
    const store = kept();
    const all = JSON.stringify(store.graph.allNodes());
    expect(all).not.toContain(ONE);
    expect(all).not.toContain(TWO);
  });

  it("shared with everyone, are still never another visitor's, and carry no key", () => {
    const store = kept();
    const opener = (store.graph.nodesOfKind("message" as never) as unknown as { id: string; body: string }[]).find((one) => one.body === "What did the first visitor ask?");
    store.apply({ name: SHARE_CONVERSATION, args: { id: opener!.id, with: "everyone" } }, { author: first });
    for (const who of [second, nobody]) {
      const theirs = read(store, who);
      expect(theirs.every((one) => one.id !== "ai-first")).toBe(true);
      expect(theirs.some((one) => interactionBy(one, who) && one.id === "ai-first")).toBe(false);
      expect(JSON.stringify(store.seenBy(who).graph.allNodes())).not.toContain(ONE);
    }
    // Read as a page handed the whole graph: shared, the entry is read, as the seat every visitor shares and nobody's own.
    const whole = interactionsOf(store.graph as never, { principal: second, policy: store.policy }).find((one) => one.id === "ai-first");
    expect(whole).toBeDefined();
    expect(JSON.stringify(whole)).not.toContain(ONE);
    expect(whole!.by).toMatchObject({ shared: true });
    expect(interactionBy(whole!, second)).toBe(false);
    expect(interactionBy(whole!, nobody)).toBe(false);
  });

  it("are still a form visitor's own", () => {
    const store = open();
    const guest: Principal = { kind: "visitor", id: "guest-1", roles: [] };
    store.apply(interactionTurn(store, entry("ai-guest", { kind: "human", id: "guest-1" } as Principal, "guest"))!, { author: aiFor(guest) });
    const [theirs] = interactionsOf(store.graph as never, { principal: guest, policy: store.policy });
    expect(theirs?.id).toBe("ai-guest");
    expect(theirs!.by).not.toHaveProperty("shared");
  });

  it("are still a member's own as before", () => {
    const store = kept();
    const [mine] = read(store, sam);
    expect(mine!.id).toBe("ai-sam");
    expect(interactionBy(mine!, sam)).toBe(true);
    expect(interactionBy(mine!, first)).toBe(false);
    expect(interactionBy(mine!, aiFor(sam))).toBe(true);
  });
});

describe("the AI's entries a host keeps", () => {
  const hosted: readonly AiInteraction[] = [
    entry("h-first", first, "first"),
    entry("h-second", second, "second"),
    entry("h-sam", sam, "sam"),
    // Kept before a visitor's key was kept with it.
    entry("h-earlier", { kind: "human", id: "anonymous" }, "earlier"),
  ];

  it("are served to a visitor only as they asked them", () => {
    expect(interactionsServed(hosted, first).map((one) => one.id)).toEqual(["h-first"]);
    expect(interactionsServed(hosted, second).map((one) => one.id)).toEqual(["h-second"]);
    expect(interactionsServed(hosted, aiFor(second)).map((one) => one.id)).toEqual(["h-second"]);
    expect(interactionsServed(hosted, first)[0]!.by).toMatchObject({ visitorKey: ONE });
  });

  it("are none of a seat that names no visitor", () => {
    expect(interactionsServed(hosted, nobody)).toEqual([]);
  });

  it("are served to a member and the owner only as they asked them, without any visitor's key", () => {
    const withNora = [...hosted, entry("h-nora", nora, "nora"), entry("h-nora-ai", aiFor(nora), "nora's AI")];
    expect(interactionsServed(withNora, sam).map((one) => one.id)).toEqual(["h-sam"]);
    expect(interactionsServed(withNora, aiFor(sam)).map((one) => one.id)).toEqual(["h-sam"]);
    expect(interactionsServed(withNora, nora).map((one) => one.id)).toEqual(["h-nora", "h-nora-ai"]);
    for (const who of [sam, nora]) {
      const served = interactionsServed(withNora, who);
      expect(JSON.stringify(served)).not.toContain(ONE);
      expect(JSON.stringify(served)).not.toContain(TWO);
    }
    expect(interactionsServed(withNora, sam)[0]).toBe(hosted[2]);
    expect(interactionServed(hosted[0]!, second).by).not.toHaveProperty("visitorKey");
  });

  it("are served to a person on a link who is not a member, and to a bounded seat, only as they asked them", () => {
    const linked: Principal = { kind: "human", id: "user:lee", roles: [], linkVisitor: true };
    expect(interactionsServed([...hosted, entry("h-lee", linked, "lee")], linked).map((one) => one.id)).toEqual(["h-lee"]);
    const bounded: Principal = { ...sam, boundBy: first };
    expect(interactionsServed(hosted, bounded).map((one) => one.id)).toEqual(["h-sam"]);
  });

  it("are asked by no agent that acts for nobody", () => {
    expect(interactionBy(entry("h-ai", aiFor(sam), "ai"), { kind: "agent", id: "ai" })).toBe(false);
  });

  it("are served to the host's own seat with the key", () => {
    expect(interactionsServed(hosted, host)).toBe(hosted);
    expect(interactionServed(hosted[0]!, host).by).toMatchObject({ visitorKey: ONE });
  });

  it("are matched by the visitor, never by the seat's id", () => {
    expect(interactionBy(hosted[0]!, first)).toBe(true);
    expect(interactionBy(hosted[0]!, second)).toBe(false);
    expect(interactionBy(hosted[3]!, first)).toBe(false);
    expect(interactionBy(hosted[3]!, nobody)).toBe(false);
    expect(interactionBy(hosted[2]!, sam)).toBe(true);
  });
});

describe("what people could not do and what they told the app", () => {
  it("is none of the seat every signed-out visitor shares", () => {
    const events = [{ id: "fr-1", at: "2026-12-30T09:00:00.000Z", by: { kind: "human", id: "anonymous" }, type: "search-miss", words: "van" }] as unknown as FrictionEvent[];
    expect(ownFriction(events, first)).toEqual([]);
    expect(ownFriction(events, nobody)).toEqual([]);
    const tellings = [{ id: "t-1", at: "2026-12-30T09:00:00.000Z", by: { kind: "human", id: "anonymous" }, words: "book it", decided: { type: "none" }, target: { on: "app" } }] as unknown as Telling[];
    expect(ownTold(tellings, first)).toEqual([]);
    expect(toldFor(tellings, second)).toEqual([]);
  });
});
