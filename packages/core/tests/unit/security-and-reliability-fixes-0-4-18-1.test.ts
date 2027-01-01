import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineApp, defineNode, nodeRef, personaKind, Store, z, type AnySchema, type Operation, type Policy, type Principal } from "../../src/index.js";
import "../../src/serving.js";
import "../../src/rooms.js";
import { bindPerson, hostSeat } from "../../src/binding.js";
import { declineSuggestion, propose, suggestions, voteSuggestion } from "../../src/tidying.js";
import { historyInWords, ticksOf } from "../../src/history.js";
import { logSeenBy } from "../../src/seen.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { historyPage } from "../../src/storage/port-history.js";

/*
 * Security and reliability fixes (0.4.18).
 */

const person = defineNode("person", { people: true, fields: z.object({ label: z.string() }), plural: "People" } as never);
const task = defineNode("task", { fields: z.object({ label: z.string(), archived: z.boolean().optional() }), plural: "Tasks" });
const helper = personaKind({ people: "person" as never });
const schema = createSchema([person, task, helper] as never) as ReturnType<typeof createSchema>;
const { defineMutation } = bindSchema(schema);
const edit = defineMutation("edit", {
  title: "Edit a task",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), label: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
  },
});
const archive = defineMutation("archive-task", {
  title: "Archive a task",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { archived: true } as never);
  },
});

const ACCOUNT = "acct-pat-7731";
const TAG = "pattag01";
const AGENT = "agent:pats-helper";
const pat: Principal = { kind: "human", id: ACCOUNT, name: "Pat Member", roles: ["member"] };
const patsAgent: Principal = { kind: "agent", id: AGENT, name: "Helper", roles: ["member"], onBehalfOf: pat };
const olive: Principal = { kind: "human", id: "acct-olive-1", name: "Olive Owner", roles: ["owner"] };
const mia: Principal = { kind: "human", id: "acct-mia-2", name: "Mia", roles: ["member"] };
const link: Principal = { kind: "human", id: "acct-zed", name: "Zed", roles: [], linkVisitor: true };
const shared: Principal = { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" };
const noPast: Principal = { kind: "human", id: "acct-nopast", name: "Nell", roles: ["member"], seesPast: false };
const SEATS: readonly (readonly [string, Principal])[] = [
  ["a link visitor", link],
  ["the shared signed-out seat", shared],
  ["a member served the app as it is now", noPast],
];

const MEMBER = ["edit", "post-message", "propose-changes", "vote-suggestion", "graview:act-as", "graview:stop-acting-as"];
const grants = [
  { roles: ["owner"], mutations: "*" as const },
  { roles: ["member"], mutations: MEMBER, propose: ["archive-task"] },
  { roles: "*" as const, visitors: true, mutations: ["post-message"] },
];

function opened(policy: Policy, options: object = {}) {
  const app = defineApp({ name: "sweep", schema, mutations: [edit, archive] as never, policy, version: 1, rooms: { household: { title: "Household" } } } as never);
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    snapshot: {
      nodes: [
        { id: "person:pat", kind: "person", label: "Patricia" },
        { id: "t1", kind: "task", label: "One" },
        { id: "t2", kind: "task", label: "Two" },
        { id: "persona:helper", kind: "persona", name: "The Helper" },
      ],
      edges: [{ id: "own-helper", kind: "owner", from: "persona:helper", to: "person:pat" }],
    } as never,
    authorsApartKey: "sweep-secret",
    ...options,
  } as never);
  bindPerson(store, pat, "person:pat", { author: hostSeat() });
  return store;
}

const seenPolicy: Policy = { roles: ["owner", "member"], grants };
const peopleTo = (roles: readonly string[]): Policy => ({ roles: ["owner", "member"], grants, sees: [{ roles: "*", kinds: ["task", "persona"] }, { roles, kinds: ["person"] }] }) as Policy;
/** The people seen by members alone, and by the owner alone. */
const hiddenPolicy = peopleTo(["owner", "member"]);
const ownersPolicy = peopleTo(["owner"]);

describe("security and reliability fixes", () => {
  describe("the batches a seat served the app as it is now is told", () => {
    for (const [name, seat] of SEATS) {
      it(`says each batch ${name} did not make under one name of its own, and keeps its own`, () => {
        const store = opened(seenPolicy);
        store.applyAll(
          [
            { name: "edit", args: { id: "t1", label: "One, by Pat" } },
            { name: "edit", args: { id: "t2", label: "Two, by Pat" } },
          ],
          { author: pat, batch: `batch:${TAG}:5` },
        );
        store.apply({ name: "edit", args: { id: "t1", label: "One, by Olive" } }, { author: olive, batch: "batch:olivetag:1" });
        store.apply({ name: "post-message", args: { room: "household", body: "Mine" } } as never, { author: seat, batch: "batch:mytag:1" });
        const log = store.seenBy(seat).log.all();
        const text = JSON.stringify({ log, ticks: ticksOf(store.seenBy(seat), { me: seat }), words: historyInWords(store.seenBy(seat), { me: seat }) });
        expect(text).not.toContain(TAG);
        expect(text).not.toContain("olivetag");
        const at = (seq: number) => log.find((op) => op.seq === seq)!;
        const kept = store.log.all();
        const patsOps = kept.filter((op) => op.batch === `batch:${TAG}:5`).map((op) => at(op.seq));
        expect(patsOps).toHaveLength(2);
        expect(patsOps[0]!.batch).toMatch(/^withheld:[0-9a-f]{16}$/);
        expect(patsOps[1]!.batch).toBe(patsOps[0]!.batch);
        const olives = at(kept.find((op) => op.batch === "batch:olivetag:1")!.seq);
        expect(olives.batch).toMatch(/^withheld:/);
        expect(olives.batch).not.toBe(patsOps[0]!.batch);
        // Its own change keeps the batch it made, and it may take it back by that batch.
        expect(log.filter((op) => op.batch === "batch:mytag:1")).toHaveLength(1);
        expect(store.seenBy(seat).canUndo("batch:mytag:1").ok).toBe(true);
        // A batch said apart takes nothing back.
        expect(() => store.undo(patsOps[0]!.batch, { author: seat })).toThrow();
        expect(store.graph.getNode("t2")).toMatchObject({ label: "Two, by Pat" });
      });
    }

    it("keeps a vote's batch the seat's own, with what the app did on it", () => {
      const store = opened(seenPolicy, { tidying: { autoAcceptAt: 1 } });
      const op = propose(store, pat, [{ name: "archive-task", args: { id: "t1" } }])!;
      voteSuggestion(store, op.id, "for", { author: noPast, batch: "batch:votetag:1" });
      const kept = store.log.opsInBatch("batch:votetag:1");
      expect(kept.length).toBeGreaterThan(1);
      const served = store.seenBy(noPast).log.all().filter((one) => kept.some((was) => was.id === one.id));
      expect(served.map((one) => one.batch)).toEqual(kept.map(() => "batch:votetag:1"));
    });

    it("serves a member who is served the past its log as before", () => {
      const store = opened(hiddenPolicy);
      store.apply({ name: "edit", args: { id: "t1", label: "One, by Pat" } }, { author: pat, batch: `batch:${TAG}:5` });
      const log = store.seenBy(mia).log.all();
      expect(log.map((op) => op.batch)).toEqual(store.log.all().map((op) => op.batch));
    });

    it("serves a change kept as Busy under no session but the seat's own", () => {
      const store = opened(seenPolicy);
      store.apply({ name: "edit", args: { id: "t1", label: "One, by Pat" } }, { author: pat, batch: `batch:${TAG}:5` });
      store.apply({ name: "edit", args: { id: "t1", label: "Busy" } }, { author: { kind: "system", id: "calendar" } as Principal, keptBusy: { id: "t1", fields: ["label"] } } as never);
      const pats = store.log.all().find((op) => op.batch === `batch:${TAG}:5`)!;
      for (const seat of [link, shared, noPast]) {
        const served = store.seenBy(seat).log.all().find((op) => op.seq === pats.seq)!;
        expect(served.withheld).toBe(true);
        expect(served.batch).toMatch(/^withheld:/);
        expect(JSON.stringify(store.seenBy(seat).log.all())).not.toContain(TAG);
      }
      // A member served the past is served it as before: withheld, under the batch it was made in.
      const toMia = store.seenBy(mia).log.all().find((op) => op.seq === pats.seq)!;
      expect(toMia.withheld).toBe(true);
      expect(toMia.batch).toBe(`batch:${TAG}:5`);
      expect(store.seenBy(pat).log.all().find((op) => op.seq === pats.seq)!.batch).toBe(`batch:${TAG}:5`);
      expect(store.seenBy(olive).log.all().find((op) => op.seq === pats.seq)!.batch).toBe(`batch:${TAG}:5`);
    });
  });

  describe("who acts as a persona", () => {
    for (const policy of [seenPolicy, hiddenPolicy]) {
      for (const [name, seat] of SEATS) {
        it(`is said to ${name} by no seat's id${policy.sees ? ", where people are kept" : ""}`, () => {
          const store = opened(policy);
          store.apply({ name: "graview:act-as", args: { id: "persona:helper", minutes: 30 } } as never, { author: patsAgent });
          expect(store.graph.getNode("persona:helper")).toMatchObject({ heldBy: AGENT, heldByName: "Helper" });
          const view = store.seenBy(seat);
          const held = view.graph.getNode("persona:helper") as unknown as Record<string, unknown>;
          expect(held["heldBy"]).toMatch(/^someone~/);
          expect(held["heldByName"]).toBe(seat === noPast ? "Helper" : "Someone");
          expect(JSON.stringify({ snapshot: view.snapshot(), log: view.log.all() })).not.toContain(AGENT);
        });
      }
    }

    it("is said by no seat's id where the seat that acts as it gave no name", () => {
      const store = opened(hiddenPolicy);
      store.apply({ name: "graview:act-as", args: { id: "persona:helper", minutes: 30 } } as never, { author: { kind: "agent", id: AGENT, roles: ["member"], onBehalfOf: pat } });
      for (const [, seat] of SEATS) expect(JSON.stringify({ snapshot: store.seenBy(seat).snapshot(), log: store.seenBy(seat).log.all() })).not.toContain(AGENT);
    });

    it("is said as it is to a member served the past, and to the seat that acts as it", () => {
      const store = opened(seenPolicy);
      store.apply({ name: "graview:act-as", args: { id: "persona:helper", minutes: 30 } } as never, { author: patsAgent });
      expect(store.seenBy(mia).graph.getNode("persona:helper")).toMatchObject({ heldBy: AGENT });
      expect(store.seenBy({ ...patsAgent, seesPast: false }).graph.getNode("persona:helper")).toMatchObject({ heldBy: AGENT });
    });
  });

  describe("through the storage port", () => {
    it("pages the history under the batches, and serves who acts as a persona, as the store in memory does", () => {
      const store = opened(seenPolicy);
      store.applyAll(
        [
          { name: "edit", args: { id: "t1", label: "One, by Pat" } },
          { name: "edit", args: { id: "t2", label: "Two, by Pat" } },
        ],
        { author: pat, batch: `batch:${TAG}:5` },
      );
      store.apply({ name: "graview:act-as", args: { id: "persona:helper", minutes: 30 } } as never, { author: patsAgent });
      store.apply({ name: "edit", args: { id: "t1", label: "Busy" } }, { author: { kind: "system", id: "calendar" } as Principal, keptBusy: { id: "t1", fields: ["label"] } } as never);
      const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema: store.schema, mutations: (store as unknown as { mutations: unknown }).mutations, policy: store.policy }, authorsApartKey: "sweep-secret" } as never);
      port.commitOps(store.log.all());
      for (const seat of [link, shared, noPast, mia]) {
        const page = historyPage(port, seat, { limit: 100 }).ops;
        // Each change under the batch the store in memory says it under.
        expect(page.map((op) => op.batch)).toEqual(logSeenBy(store, seat).map((op) => op.batch));
        if (seat === mia) continue;
        expect(JSON.stringify(page)).not.toContain(TAG);
        expect(JSON.stringify(page)).not.toContain(AGENT);
      }
      for (const seat of [link, shared, noPast]) {
        const held = port.served(seat, store.graph.getNode("persona:helper") as never) as unknown as Record<string, unknown>;
        expect(held["heldBy"]).toBe((store.seenBy(seat).graph.getNode("persona:helper") as unknown as Record<string, unknown>)["heldBy"]);
        expect(held["heldBy"]).toMatch(/^someone~/);
      }
    });
  });

  describe("a declined proposal", () => {
    const proposed = (policy: Policy) => {
      const store = opened(policy);
      const op = propose(store, pat, [{ name: "archive-task", args: { id: "t1" } }])!;
      return { store, op };
    };
    const saidOf = (store: Store<AnySchema>, me?: Principal) => historyInWords(me ? store.seenBy(me) : store, me ? { me } : {}).map((one) => one.sentence).join("\n");

    it("is kept in words that name nobody, whoever declines it", () => {
      const { store, op } = proposed(seenPolicy);
      const answer = declineSuggestion(store, op.id, { author: { ...olive, seesPast: false } });
      expect(answer.ops[0]!.batchIntent).toMatch(/^Declined a proposal: /);
      expect(JSON.stringify(answer.ops)).not.toContain("Someone's");
      expect(suggestions(store)).toEqual([]);
    });

    it("names the proposer to each reader as their sight allows", () => {
      const { store, op } = proposed(seenPolicy);
      declineSuggestion(store, op.id, { author: { ...olive, seesPast: false } });
      expect(saidOf(store)).toContain("Declined Pat Member's proposal: ");
      // Bound to a person, the proposer is said as that record.
      expect(saidOf(store, olive)).toContain("Declined Patricia's proposal: ");
      expect(saidOf(store, mia)).toContain("Declined Patricia's proposal: ");
      const ownWords = saidOf(store, { ...olive, seesPast: false });
      expect(ownWords).toContain("Declined a proposal: ");
      expect(ownWords).not.toContain("Pat");
    });

    it("reads a decline kept with nobody's name as the reader is told the proposer", () => {
      const { store, op } = proposed(seenPolicy);
      declineSuggestion(store, op.id, { author: olive, intent: "Declined Someone's proposal: archive-task" });
      expect(saidOf(store, olive)).toContain("Declined Patricia's proposal: archive-task");
      expect(saidOf(store, { ...olive, seesPast: false })).toContain("Declined a proposal: archive-task");
    });

    it("reads a decline kept with a name as each reader is told the proposer", () => {
      const { store, op } = proposed(ownersPolicy);
      declineSuggestion(store, op.id, { author: olive, intent: "Declined Pat Member's proposal: archive-task" });
      expect(saidOf(store, olive)).toContain("Declined Patricia's proposal: archive-task");
      expect(saidOf(store, mia)).toContain("Declined a proposal: archive-task");
      expect(saidOf(store, mia)).not.toContain("Pat Member");
    });

    it("says who proposed it in what the decline took back only as the reader may be told them", () => {
      // Mia may not see the people: nor who proposed it, by record or by account.
      const { store, op } = proposed(ownersPolicy);
      declineSuggestion(store, op.id, { author: olive });
      const decline = (seat: Principal): Operation => store.seenBy(seat).log.all().find((one) => one.undoes === op.id)!;
      expect(decline(olive).undoneLineage?.proposedBy).toBe("person:pat");
      expect(decline(mia).undoneLineage?.proposedBy).not.toBe(ACCOUNT);
      expect(JSON.stringify(store.seenBy(mia).log.all())).not.toContain(ACCOUNT);
    });
  });
});
