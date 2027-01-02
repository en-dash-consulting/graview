import { describe, expect, it } from "vitest";
import { createSchema, defineNode, Store, z, type AnySchema, type Epoch, type Policy, type Principal } from "../../src/index.js";
import "../../src/serving.js";
import "../../src/rooms.js";
import { bindPerson, hostSeat } from "../../src/binding.js";
import { historyInWords } from "../../src/history.js";
import { search } from "../../src/search.js";
import { logSeenBy } from "../../src/seen.js";
import { pastOf } from "../../src/past.js";
import { archivedSeenBy } from "../../src/archived-seen.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { fillFromCheckpoint } from "../../src/storage/port-fill.js";
import { find, historyPage } from "../../src/storage/port-history.js";
import { encodeKey, prefixRange } from "../../src/storage/key.js";

/*
 * Security and reliability fixes (0.4.20).
 */

const PAT = "user:acct_123abc";
const person = defineNode("person", { people: true, fields: z.object({ label: z.string() }), plural: "People" } as never);
const task = defineNode("task", { fields: z.object({ label: z.string(), note: z.string().optional(), after: z.string().optional() }), plural: "Tasks" } as never);
const schema = createSchema([person, task] as never) as unknown as AnySchema;

const grants = [{ roles: ["owner", "member"], mutations: "*" as const }];
const POLICIES: Record<string, Policy> = {
  "an app that keeps nothing": { roles: ["owner", "member"], grants } as never,
  "an app that keeps its people": { roles: ["owner", "member"], grants, sees: [{ roles: "*", kinds: ["task"] }, { roles: ["owner", "member"], kinds: ["person"] }] } as never,
};

const pat: Principal = { kind: "human", id: PAT, name: "Pat Member", roles: ["member"] };
const olive: Principal = { kind: "human", id: "user:acct_olive9", name: "Olive Owner", roles: ["owner"] };
const VISITORS: Record<string, Principal> = {
  "a link visitor": { kind: "human", id: "user:acct_zed77", name: "Zed", roles: [], linkVisitor: true },
  "the shared signed-out seat": { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "visitor-one" },
  "a link visitor served the past": { kind: "human", id: "user:acct_yan55", name: "Yan", roles: [], linkVisitor: true, seesPast: true },
};

/** The text that quotes the member, as a task's label and note. */
const quoting = (store: Store<AnySchema>, author: Principal) => {
  store.applyPrimitives([{ op: "add-node", node: { id: "task:call", kind: "task", label: "Call acct_123abc", note: `Ask ${PAT} first` } }] as never, { author } as never);
};
const open = (policy: Policy, extra: object = {}) => new Store<AnySchema>({ schema, mutations: [] as never, policy, authorsApartKey: "app-secret", ...extra } as never);
const opsAfter = (store: Store<AnySchema>, seq: number) => store.log.all().filter((op) => op.seq >= seq);

type Made = { readonly store: Store<AnySchema>; readonly checkpoint?: Epoch; readonly tail: readonly unknown[]; readonly known?: readonly string[] };

/** Each way a member is known to the app but has made no change its log holds. */
const WORLDS: Record<string, (policy: Policy) => Made> = {
  "a store opened from a checkpoint whose member never acted after it": (policy) => {
    const first = open(policy);
    first.applyPrimitives([{ op: "add-node", node: { id: "task:plan", kind: "task", label: "Plan" } }] as never, { author: pat } as never);
    first.applyPrimitives([{ op: "patch-node", id: "task:plan", before: { label: "Plan" }, after: { label: "Plan the day" } }] as never, { author: pat } as never);
    quoting(first, olive);
    const checkpoint = (first as unknown as { checkpoint(options: object): Epoch }).checkpoint({ seq: first.log.length, keepOps: 0, keepDays: 0 });
    const store = open(policy, { snapshot: checkpoint.base, epochs: [checkpoint], horizon: checkpoint.seq, log: [] });
    store.applyPrimitives([{ op: "add-node", node: { id: "task:mop", kind: "task", label: "Mop" } }] as never, { author: olive } as never);
    return { store, checkpoint, tail: opsAfter(store, checkpoint.seq) };
  },
  "a member who only wrote a field naming a record, behind a checkpoint": (policy) => {
    const first = open(policy);
    first.applyPrimitives([{ op: "add-node", node: { id: "task:plan", kind: "task", label: "Plan" } }] as never, { author: olive } as never);
    quoting(first, olive);
    first.applyPrimitives([{ op: "patch-node", id: "task:plan", before: {}, after: { after: "task:call" } }] as never, { author: pat } as never);
    const checkpoint = (first as unknown as { checkpoint(options: object): Epoch }).checkpoint({ seq: first.log.length, keepOps: 0, keepDays: 0 });
    expect(checkpoint.writers?.["task:plan"]?.["after"]).toBe(PAT);
    const store = open(policy, { snapshot: checkpoint.base, epochs: [checkpoint], horizon: checkpoint.seq, log: [] });
    return { store, checkpoint, tail: [] };
  },
  "a member bound only through a person record": (policy) => {
    const store = open(policy, { snapshot: { nodes: [{ id: "person:pat", kind: "person", label: "Pat", $seat: PAT }], edges: [] } });
    quoting(store, olive);
    // The port holds the record as the store does: from a checkpoint, with no change that bound it.
    return { store, checkpoint: (store as unknown as { checkpoint(options: object): Epoch }).checkpoint({ seq: store.log.length, keepOps: 0, keepDays: 0 }), tail: [] };
  },
  "a member bound through a person record behind a checkpoint, the binding since ended": (policy) => {
    const first = open(policy, { snapshot: { nodes: [{ id: "person:pat", kind: "person", label: "Pat" }], edges: [] } });
    bindPerson(first, pat, "person:pat", { author: hostSeat() });
    first.applyPrimitives([{ op: "patch-node", id: "person:pat", before: { $seat: PAT }, after: { $seat: { $unset: true } } }] as never, { author: hostSeat() } as never);
    quoting(first, olive);
    const checkpoint = (first as unknown as { checkpoint(options: object): Epoch }).checkpoint({ seq: first.log.length, keepOps: 0, keepDays: 0 });
    const store = open(policy, { snapshot: checkpoint.base, epochs: [checkpoint], horizon: checkpoint.seq, log: [] });
    return { store, checkpoint, tail: [] };
  },
  "a member only in the host's list": (policy) => {
    const store = open(policy, { knownSeats: [PAT] });
    quoting(store, olive);
    return { store, tail: store.log.all(), known: [PAT] };
  },
};

const node = (store: Store<AnySchema>, seat: Principal, id: string) => store.seenBy(seat).graph.getNode(id as never) as unknown as Record<string, unknown> | undefined;

/** The same app through a port: filled from the checkpoint and handed what came after, or handed the whole log. */
function throughPort(made: Made, policy: Policy, earlier = false): PortStore<AnySchema> {
  const port = memoryPort();
  const app = { schema, mutations: [], policy };
  const options = { app, authorsApartKey: "app-secret", ...(made.known ? { knownSeats: made.known } : {}) };
  let store = openPortStore<AnySchema>({ port, ...options } as never);
  if (made.checkpoint) {
    for (let calls = 0; calls < 100 && !fillFromCheckpoint(store, { checkpoint: made.checkpoint }).done; calls++);
    store = openPortStore<AnySchema>({ port, ...options } as never);
    store.commitOps(made.tail as never);
  } else store.commitOps(made.store.log.all() as never);
  if (!earlier) return store;
  // What it keeps of the seats its changes and records name is what an earlier version never wrote.
  port.batch([...[...port.scan({ ...prefixRange(["meta", "named"]), limit: 1000 })].map(([key]) => ({ delete: key })), { delete: encodeKey(["meta", "named-kept"]) }]);
  return openPortStore<AnySchema>({ port, ...options } as never);
}

describe("security and reliability fixes", () => {
  for (const [world, make] of Object.entries(WORLDS))
    for (const [kind, policy] of Object.entries(POLICIES))
      for (const [name, seat] of Object.entries(VISITORS)) {
        it(`with ${world}, in ${kind}, serves ${name} the text with the member said apart on every door`, () => {
          const made = make(policy);
          const { store } = made;
          const served = node(store, seat, "task:call");
          expect(served, "the record").toBeDefined();
          expect(served!["label"]).toMatch(/^Call someone~[0-9a-f]{24}$/);
          const view = store.seenBy(seat);
          const port = throughPort(made, policy);
          const earlier = throughPort(made, policy, true);
          const doors: Record<string, unknown> = {
            snapshot: view.snapshot(),
            log: view.log.all(),
            served: logSeenBy(store, seat),
            words: seat.seesPast ? [] : historyInWords(view, { me: seat }),
            search: search(store, "Call", { principal: seat }).hits,
            "the present as a moment of the past": pastOf(store, store.log.length).seenBy(seat).snapshot(),
            "the archive": archivedSeenBy(store, { ops: store.log.all(), epochs: [...store.log.epochs()] }, seat, { from: store.log.all()[0]?.seq ?? store.log.length, to: store.log.length }),
            "the port's record": port.shownTo(seat, "task:call"),
            "the port's history": historyPage(port, seat, { limit: 100 }).ops,
            "the port's search": find(port, seat, "Call").hits,
            // A port an earlier version filled keeps who wrote a field only inside each record, and is not read whole again at open for it.
            ...(world.includes("wrote a field") ? {} : { "an earlier version's port's record": earlier.shownTo(seat, "task:call") }),
          };
          for (const [door, text] of Object.entries(doors)) expect(JSON.stringify(text), door).not.toMatch(/acct_123abc/);
          expect(port.shownTo(seat, "task:call"), "the port serves what the store serves").toEqual(served);
        });
      }

  it("says a member apart in a moment before they first acted", () => {
    const store = open(POLICIES["an app that keeps nothing"]!);
    quoting(store, olive);
    const before = store.log.length;
    store.applyPrimitives([{ op: "add-node", node: { id: "task:mop", kind: "task", label: "Mop" } }] as never, { author: pat } as never);
    for (const [name, seat] of Object.entries(VISITORS)) expect(JSON.stringify(pastOf(store, before).seenBy(seat).snapshot()), name).not.toMatch(/acct_123abc/);
  });

  it("still serves a member the text as written", () => {
    for (const make of Object.values(WORLDS)) {
      const made = make(POLICIES["an app that keeps its people"]!);
      expect(node(made.store, olive, "task:call")).toMatchObject({ label: "Call acct_123abc", note: `Ask ${PAT} first` });
      expect(throughPort(made, POLICIES["an app that keeps its people"]!).shownTo(olive, "task:call")).toMatchObject({ label: "Call acct_123abc" });
    }
  });

  it("serves the member their own name as written", () => {
    const made = WORLDS["a member only in the host's list"]!(POLICIES["an app that keeps nothing"]!);
    expect(node(made.store, { ...pat, roles: [], linkVisitor: true } as Principal, "task:call")).toMatchObject({ label: "Call acct_123abc" });
  });
});
