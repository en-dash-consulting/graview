import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { logSeenBy, Store, type AnySchema, type GraviewApp, type Operation, type Principal } from "../../src/index.js";
import { acceptSuggestion, declineSuggestion, propose, suggestions, voteSuggestion } from "../../src/tidying.js";

/*
 * Security and reliability fixes.
 */
const OWNER: Principal = { kind: "human", id: "u:owner", name: "Olive", roles: ["owner"] };
const VI: Principal = { kind: "human", id: "user:vi", name: "Zephyrine", roles: ["proposer"] };
const RHEA: Principal = { kind: "human", id: "u:rhea", name: "Rhea", roles: ["reader"] };
const RORY: Principal = { kind: "human", id: "u:rory", name: "Rory", roles: ["reader"] };
const MEMBER: Principal = { kind: "human", id: "u:mo", name: "Mo", roles: ["reader"] };
const VISITORS: Record<string, Principal> = {
  "a link visitor": { kind: "human", id: "u:lee", name: "Lee", roles: ["reader"], linkVisitor: true },
  "the signed-out seat": { kind: "human", id: "anonymous", shared: true, visitorKey: "cookie-1", roles: [] },
  "a member served only the present": { kind: "human", id: "u:pia", name: "Pia", roles: ["reader"], seesPast: false },
};
const NAMES = [VI.id!, VI.name!, RHEA.id!, RORY.id!];

const app = (() => {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Desk",
    kinds: { note: { label: "{name}", fields: { name: { type: "string", required: true }, target: { type: "string" } } } },
    acts: { "add-note": { title: "Add a note", creates: "note" } },
    roles: ["owner", "reader", "proposer"],
    policy: {
      grants: [
        { roles: ["owner"], mutations: "*" },
        { roles: ["proposer"], mutations: [], propose: "*" },
      ],
      sees: [{ roles: "*", kinds: ["note"] }],
    },
  } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
})();

function waiting(by: Principal = VI) {
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, tidying: { autoAcceptAt: 2 } });
  store.apply({ name: "add-note", args: { name: "Look at it" } }, { author: OWNER });
  const note = (store.graph.nodesOfKind("note" as never)[0] as unknown as { id: string }).id;
  const asked = propose(store, by, [{ name: "edit-note", args: { id: note, target: "the house" } }])!;
  return { store, asked };
}

function landed(by: "votes" | "the owner") {
  const { store, asked } = waiting();
  if (by === "votes") for (const voter of [RHEA, RORY]) voteSuggestion(store, asked.id, "for", { author: voter });
  else acceptSuggestion(store, asked.id, { author: OWNER });
  const made = store.log.all().find((op) => op.lineage?.suggestion === asked.id)!;
  expect(made.lineage?.proposedBy).toBe(VI.id);
  if (by === "votes") expect(made.lineage?.voters).toEqual([RHEA.id, RORY.id]);
  return { store, made };
}

const servedTo = (store: Store<AnySchema>, seat: Principal): Record<string, readonly Operation[]> => ({ "its view's log": store.seenBy(seat).log.all(), logSeenBy: logSeenBy(store as never, seat) });

const holds = (served: Record<string, unknown>) => {
  for (const [where, payload] of Object.entries(served)) {
    const text = JSON.stringify(payload);
    for (const name of NAMES) expect(text, `${where} names ${name}`).not.toContain(name);
  }
};

describe("security and reliability fixes", () => {
  for (const [who, visitor] of Object.entries(VISITORS)) {
    it(`holds case 1 for ${who}`, () => {
      const { store, asked } = waiting();
      holds(servedTo(store, visitor));
      const served = logSeenBy(store as never, visitor).find((op) => op.id === asked.id)!;
      expect(served.lineage?.proposedBy).toMatch(/^someone~/);
      expect(served.lineage?.proposedBy).toBe(served.author.id);
      expect(served.lineage?.basis).toBe("Proposed");
    });
    it(`holds case 6 for ${who}`, () => {
      const helper: Principal = { kind: "agent", id: "agent:helper", name: "Helper", roles: ["proposer"], onBehalfOf: VI };
      const { store, asked } = waiting(helper);
      expect(asked.lineage?.proposedBy).toBe(VI.id);
      holds(servedTo(store, visitor));
      const served = logSeenBy(store as never, visitor).find((op) => op.id === asked.id)!;
      expect(JSON.stringify(served)).not.toContain(helper.id);
      expect(served.lineage?.proposedBy).toBe(served.author.id);
    });
    it(`holds case 7 for ${who}`, () => {
      const { store, asked } = waiting();
      const vote = voteSuggestion(store, asked.id, "for", { author: RHEA }) as unknown as { ops?: readonly Operation[] };
      const kept = store.log.all().filter((op) => op.id === asked.id || op.vote?.suggestion === asked.id);
      expect(kept).toHaveLength(2);
      expect(vote).toBeDefined();
      const served = { ...servedTo(store, visitor), suggestions: suggestions(store.seenBy(visitor)) };
      for (const [where, payload] of Object.entries(served)) {
        const text = JSON.stringify(payload);
        for (const op of kept) expect(text, `${where} holds ${op.batch}`).not.toContain(`"${op.batch}"`);
      }
      for (const op of logSeenBy(store as never, visitor).filter((one) => kept.some((was) => was.id === one.id))) expect(op.batch).toMatch(/^withheld:[0-9a-f]{16}$/);
      // The same batch is said alike each time.
      expect(logSeenBy(store as never, visitor).find((op) => op.id === asked.id)!.batch).toBe(store.seenBy(visitor).log.all().find((op) => op.id === asked.id)!.batch);
    });
    for (const by of ["votes", "the owner"] as const) {
      it(`holds case 2 for ${who}, by ${by}`, () => {
        const { store } = landed(by);
        holds(servedTo(store, visitor));
      });
    }
  }

  for (const by of ["votes", "the owner"] as const) {
    it(`holds case 3, by ${by}`, () => {
      const { store, made } = landed(by);
      for (const seat of [OWNER, MEMBER]) {
        for (const served of Object.values(servedTo(store, seat))) {
          const op = served.find((one) => one.id === made.id)!;
          expect(op.lineage?.proposedBy).toBe(VI.id);
          if (by === "votes") expect(op.lineage?.voters).toEqual([RHEA.id, RORY.id]);
        }
      }
    });
  }

  it("holds case 4", () => {
    const pia = { ...VISITORS["a member served only the present"]!, roles: ["proposer"] };
    const { store, asked } = waiting(pia);
    for (const served of Object.values(servedTo(store, pia))) {
      const op = served.find((one) => one.id === asked.id)!;
      expect(op.lineage).toEqual(asked.lineage);
      expect(op.lineage?.proposedBy).toBe(pia.id);
      expect(op.batch).toBe(asked.batch);
    }
    expect(suggestions(store.seenBy(pia)).map((one) => one.id)).toEqual([asked.id]);
  });

  it("holds case 5", () => {
    const keeper: Principal = { ...OWNER, seesPast: false };
    for (const answer of [acceptSuggestion, declineSuggestion]) {
      const { store } = waiting();
      const shown = suggestions(store.seenBy(keeper));
      expect(shown).toHaveLength(1);
      expect(JSON.stringify(shown)).not.toContain(VI.id);
      answer(store, shown[0]!.id, { author: keeper });
      holds(servedTo(store, keeper));
      const mine = logSeenBy(store as never, keeper).at(-1)!;
      expect(mine.lineage?.proposedBy ?? mine.undoneLineage?.proposedBy).toMatch(/^someone~/);
    }
  });
});
