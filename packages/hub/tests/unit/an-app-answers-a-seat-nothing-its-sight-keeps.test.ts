import { describe, expect, it } from "vitest";
import { answerInApp } from "../../src/runtime/in-app.js";
import { shapeOf, shapeSeenBy } from "../../src/runtime/shape.js";
import type { AppFound, AppQuestion } from "../../src/runtime/types.js";
import { held } from "../support/universe.js";

/*
 * A RECORD OR FIELD A SIGHT KEEPS FROM THE SEAT IS IN NO ANSWER
 * (Graview HQ feature:f-universe-catalog-and-find; FR-55's rule, held for the
 * universe in the framework, as Graview Cloud asked).
 *
 * A parent sees every player's name but not their phone number or medical
 * note, and no contract at all. Each question the universe can ask an app is
 * answered as the parent in two worlds that differ only in what the parent
 * may not see: another phone number, another medical note, other contracts,
 * more of them, tied to other players. Every answer must be the same in both
 * worlds, and none may carry a word of what is hidden: no id, label, count,
 * sketch, linked row or point.
 */

const roster = {
  format: "graview-document",
  formatVersion: 1,
  name: "Roster",
  kinds: {
    person: { noun: "person", plural: "people", people: true, fields: { name: { type: "string", required: true } } },
    player: {
      noun: "player",
      plural: "players",
      label: "{name}",
      fields: { name: { type: "string", required: true }, phone: { type: "string" }, medical: { type: "text" }, team: { type: "enum", options: ["red", "blue"] } },
      edges: { guardian: { to: ["person"], cardinality: "many" } },
    },
    contract: {
      noun: "contract",
      plural: "contracts",
      label: "{title}",
      fields: { title: { type: "string", required: true }, amount: { type: "number" } },
      edges: { signedBy: { to: ["player"], cardinality: "one" } },
    },
  },
  acts: { "add-player": { title: "Add a player", creates: "player" }, "add-contract": { title: "Add a contract", creates: "contract" } },
  roles: ["coach", "parent"],
  policy: {
    grants: [{ roles: ["coach"], mutations: "*" }, { roles: ["parent"], mutations: ["add-player"] }],
    sees: [
      { roles: ["coach"], kinds: ["player", "person", "contract"] },
      { roles: ["parent"], kinds: ["player"], hide: ["phone", "medical"] },
      { roles: ["parent"], kinds: ["person"] },
    ],
  },
};

const parent = { kind: "human", id: "person:pat", roles: ["parent"] } as const;
const coach = { kind: "human", id: "person:cora", roles: ["coach"] } as const;

/** The world, with what the parent may not see set one way or another. */
function world(secret: { phone: string; medical: string; contracts: readonly { id: string; title: string; amount: number; player: string }[] }) {
  return held("@club/roster", roster, {
    nodes: [
      { id: "person:pat", kind: "person", name: "Pat" },
      { id: "person:cora", kind: "person", name: "Cora" },
      { id: "player:ann", kind: "player", name: "Ann", phone: secret.phone, medical: secret.medical, team: "red" },
      { id: "player:bea", kind: "player", name: "Bea", team: "red" },
      { id: "player:cal", kind: "player", name: "Cal", team: "blue" },
      ...secret.contracts.map((c) => ({ id: c.id, kind: "contract", title: c.title, amount: c.amount })),
    ],
    edges: [{ kind: "guardian", from: "player:bea", to: "person:pat" }, ...secret.contracts.map((c) => ({ kind: "signedBy", from: c.id, to: c.player }))],
  });
}

const one = world({ phone: "555 0101", medical: "asthma", contracts: [{ id: "contract:secret-deal", title: "Secret deal", amount: 9000, player: "player:ann" }] });
const other = world({
  phone: "777 0202",
  medical: "none to say",
  contracts: [
    { id: "contract:quiet-deal", title: "Quiet deal", amount: 120, player: "player:cal" },
    { id: "contract:other-deal", title: "Other deal", amount: 5, player: "player:bea" },
  ],
});
/** The hidden values: in no answer at all. */
const VALUES = /\b(555|0101|777|0202|9000)\b|asthma|none to say|Secret|Quiet|Other deal|deal:|contract:/i;
/** The hidden names: in no answer but may-run's, whose asks name them themselves. */
const NAMES = /contract|amount|signedBy|phone|medical/i;

const budget = { ms: 60_000, records: 10_000 };
/** Every question the universe asks an app, with words and conditions aimed at what is hidden. */
const QUESTIONS: readonly AppQuestion[] = [
  { q: "facts", budget },
  ...["Ann", "555", "asthma", "Secret", "deal", "red"].map((words): AppQuestion => ({ q: "find", words, conditions: [], limit: 25, budget })),
  { q: "find", words: "", conditions: [{ key: "amount", op: ">", value: "100" }], limit: 25, budget },
  { q: "find", words: "", conditions: [{ key: "phone", value: "555" }], limit: 25, budget },
  { q: "find", words: "", conditions: [{ key: "team", value: "red" }], limit: 25, budget },
  { q: "find", words: "deal", conditions: [], kinds: ["contract", "player"], limit: 25, budget },
  { q: "route", said: "change Ann's phone about the secret deal", most: 3, budget },
  { q: "route", said: "add a contract for Cal", most: 3, budget },
  { q: "may-run", asks: [{ act: "add-player" }, { act: "add-contract" }, { act: "edit-player", record: "player:ann", args: { phone: "1" } }], budget },
  { q: "cloud", most: 50, budget },
  { q: "linked", address: "@club/roster", ref: { kind: "player", id: "player:ann" }, budget },
  { q: "linked", address: "@club/roster", ref: { kind: "contract", id: "contract:secret-deal" }, budget },
  { q: "linked", address: "@club/roster", search: { kinds: ["player", "contract"], query: "", limit: 10 }, budget },
  { q: "linked", address: "@club/roster", search: { kinds: ["contract"], query: "deal", limit: 10 }, budget },
];

const answers = (w: ReturnType<typeof world>, question: AppQuestion) => JSON.stringify(answerInApp(w.store, w.app, parent, question, { today: "2026-11-30", now: () => 0 }));

describe("an app answers a seat nothing its sight keeps", () => {
  for (const question of QUESTIONS) {
    it(`${question.q} ${JSON.stringify(question).slice(0, 120)}: the same in both worlds, and no word of what is hidden`, () => {
      const a = answers(one, question);
      expect(a).toBe(answers(other, question));
      const said = a.replace(/"sketch":\[[^\]]*\]/, "");
      expect(said).not.toMatch(VALUES);
      if (question.q !== "may-run") expect(said).not.toMatch(NAMES);
    });
  }

  it("holds a question to the most one may ask, whatever its sender says", () => {
    const many = answerInApp(one.store, one.app, coach, { q: "find", words: "", conditions: [{ key: "team", value: "red" }], limit: 1e9, budget: {} } as AppQuestion) as AppFound;
    expect(many.hits.length).toBeLessThanOrEqual(200);
    expect(() => answerInApp(one.store, one.app, coach, { q: "find", words: "x", conditions: [], kinds: "player", limit: 5, budget: {} } as never)).toThrow(/kinds are names/);
  });

  it("answers the coach, whose sight keeps nothing, with what the parent was not told", () => {
    const found = answerInApp(one.store, one.app, coach, { q: "find", words: "555", conditions: [], limit: 25, budget }, { today: "2026-11-30" });
    expect(found.hits.map((hit) => hit.id)).toEqual(["player:ann"]);
    const facts = answerInApp(one.store, one.app, coach, { q: "facts", budget });
    expect(facts.counts).toMatchObject({ contract: 1, player: 3 });
  });

  it("trims a kept shape to the seat when it is said: no hidden kind, field or act, and none of the policy's table", () => {
    const kept = shapeOf(one.app);
    expect(JSON.stringify(kept)).toMatch(/contract/);
    const seen = shapeSeenBy(kept, parent);
    const said = JSON.stringify(seen);
    expect(said).not.toMatch(/contract|phone|medical|signedBy|"sights"/);
    expect(seen.kinds.map((k) => k.kind).sort()).toEqual(["person", "player"]);
    expect(seen.acts.map((a) => a.name)).toContain("add-player");
    // An agent for the parent sees no more than the parent, whatever its own roles say.
    const agent = { kind: "agent", id: "agent:claude", roles: ["coach"], onBehalfOf: parent } as const;
    expect(JSON.stringify(shapeSeenBy(kept, agent))).not.toMatch(/contract|phone|medical/);
    expect(JSON.stringify(shapeSeenBy(kept, coach))).toMatch(/contract/);
  });
});
