import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { createSchema, defineMutation, defineNode, nodeRef, Store, z, type AnySchema, type Author, type Operation, type Policy, type Principal } from "../../src/index.js";
import { SIGN_IN_TO_VOTE } from "../../src/mutations/vote-suggestion.js";
import type { AppWorkflows } from "../../src/workflows.js";
import { limitsUsage, type AppLimitsTier } from "../../src/limits.js";
import { acceptSuggestion, declineSuggestion, NOT_MADE_BY_VOTES, propose, stopSuggesting, suggest, suggestions, voteSuggestion, withdrawSuggestion } from "../../src/tidying.js";
import { decodeKey, type Key } from "../../src/storage/key.js";
import { layout } from "../../src/storage/layouts.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore, type PortActResult, type PortStore } from "../../src/storage/port-store.js";
import type { StoragePort } from "../../src/storage/port.js";
import { acceptSuggestion as acceptSuggestionThroughPort, declineSuggestion as declineSuggestionThroughPort, propose as proposeThroughPort, voteSuggestion as voteSuggestionThroughPort, withdrawSuggestion as withdrawSuggestionThroughPort } from "../../src/storage/suggestions.js";

/*
 * VOTES AND SUGGESTIONS THROUGH THE PORT ARE JUDGED AS THE MEMORY STORE
 * JUDGES THEM (Graview HQ feature:f-port-votes-and-suggestions). A
 * suggestion lives in the log, which an act on the port does not hold; the
 * port keeps, by the suggestion, the ops its reading needs, and a vote, an
 * accept or a decline reads them by key. The same suggestions are made on a
 * memory store and on a store served through a port, and each is voted on,
 * accepted and declined on both: the port makes the same ops, refuses what
 * the memory store refuses in the same words — a seat votes only on what it
 * may see, a visitor's vote is kept apart — and reads no page of the log.
 */

const vendor = defineNode("vendor", { fields: z.object({ label: z.string().min(1), shared: z.boolean() }), edges: { supplies: { to: ["event"], description: "the events it supplies" } }, plural: "Vendors" });
const event = defineNode("event", { fields: z.object({ label: z.string().min(1), shared: z.boolean(), note: z.string().optional() }), plural: "Events" });
const schema = createSchema([vendor, event]);
const addVendor = defineMutation("add-vendor", {
  title: "Add a vendor",
  creates: ["vendor"],
  input: z.object({ label: z.string().min(1), shared: z.boolean() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "vendor"), kind: "vendor", label: args.label, shared: args.shared } as never);
  },
});
const addEvent = defineMutation("add-event", {
  title: "Add an event",
  creates: ["event"],
  input: z.object({ label: z.string().min(1), shared: z.boolean() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "event"), kind: "event", label: args.label, shared: args.shared } as never);
  },
});
const supply = defineMutation("supply", {
  title: "Say a vendor supplies an event",
  subject: { kinds: ["vendor"], arg: "id" },
  connects: ["supplies"],
  input: z.object({ id: nodeRef(["vendor"]), event: nodeRef(["event"]) }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "supplies", from: args.id, to: args.event });
  },
});
const unsupply = defineMutation("unsupply", {
  title: "Say a vendor no longer supplies an event",
  subject: { kinds: ["vendor"], arg: "id" },
  input: z.object({ id: nodeRef(["vendor"]), event: nodeRef(["event"]) }),
  apply(ctx, args) {
    ctx.removeEdge({ kind: "supplies", from: args.id, to: args.event });
  },
});
const note = defineMutation("note-event", {
  title: "Note an event",
  subject: { kinds: ["event"], arg: "id" },
  writes: ["note"],
  input: z.object({ id: nodeRef(["event"]), note: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { note: args.note } as never);
  },
});
/** An act whose arguments name no text: a decline of it is kept under its act's name alone. */
const addNumbered = defineMutation("add-numbered-event", {
  title: "Add a numbered event",
  creates: ["event"],
  input: z.object({ n: z.number() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(`Event ${args.n}`, "event"), kind: "event", label: `Event ${args.n}`, shared: true } as never);
  },
});
/** A second act that makes the same link, and one that breaks every link a vendor has. */
const book = defineMutation("book", {
  title: "Book a vendor for an event",
  subject: { kinds: ["vendor"], arg: "id" },
  connects: ["supplies"],
  input: z.object({ id: nodeRef(["vendor"]), event: nodeRef(["event"]) }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "supplies", from: args.id, to: args.event });
  },
});
const clearSupplies = defineMutation("clear-supplies", {
  title: "Say a vendor supplies nothing",
  subject: { kinds: ["vendor"], arg: "id" },
  input: z.object({ id: nodeRef(["vendor"]), events: z.array(z.string()) }),
  apply(ctx, args) {
    for (const to of args.events) ctx.removeEdge({ kind: "supplies", from: args.id, to });
  },
});
const mutations = [addVendor, addEvent, supply, unsupply, note, addNumbered, book, clearSupplies];
/** The keeper makes and sees everything; a member and a reader see what is shared, and a reader makes nothing. */
const policy: Policy = {
  roles: ["keeper", "member", "reader", "helper", "maker", "planner"],
  grants: [
    { roles: ["member"], mutations: ["supply", "unsupply", "note-event"] },
    { roles: ["member"], mutations: [], propose: ["add-vendor"] },
    { roles: ["helper"], mutations: "*" },
    { roles: ["maker"], mutations: ["add-event", "note-event"] },
    { roles: ["planner"], mutations: ["note-event"], propose: ["supply"] },
    { roles: ["keeper"], mutations: "*" },
  ],
  sees: [
    { roles: ["member", "reader"], kinds: ["vendor", "event"], where: { field: "shared", is: [true] } },
    { roles: ["keeper", "helper", "planner"], kinds: ["vendor", "event"] },
    { roles: ["maker"], kinds: ["event"], own: true },
  ],
};

const actor: Author = { kind: "system", id: "tidying", name: "Graview, tidying", automated: true, tidying: true };
const kay: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const mo: Principal = { kind: "human", id: "user:mo", name: "Mo", roles: ["member"] };
const ria: Principal = { kind: "human", id: "user:ria", name: "Ria", roles: ["reader"] };
const rob: Principal = { kind: "human", id: "user:rob", name: "Rob", roles: ["reader"] };
const may: Principal = { kind: "human", id: "user:may", name: "May", roles: ["maker"] };
const pat: Principal = { kind: "human", id: "user:pat", name: "Pat", roles: ["planner"] };
const ned: Principal = { kind: "human", id: "user:ned", name: "Ned", roles: ["reader"] };
/** An agent the host runs on its own, which is held to what people declined. */
const helper: Principal = { kind: "agent", id: "agent:helper", name: "Helper", roles: ["helper"], automated: true };
const visitor: Principal = { kind: "human", id: "anonymous", roles: ["reader"], shared: true };
const ann: Principal = { ...visitor, visitorKey: "key-of-ann-7f3a" };
const ben: Principal = { ...visitor, visitorKey: "key-of-ben-91c2" };

const strip = (value: unknown): unknown => JSON.parse(JSON.stringify(value));
const NOW = "2026-12-26T09:00:00.000Z";

/** A port whose scans of the log are counted: a vote reads none. */
function logScans(port: StoragePort): { readonly port: StoragePort; readonly scans: { count: number } } {
  const scans = { count: 0 };
  const isLog = (key: Key | undefined) => key !== undefined && decodeKey(key)[0] === "log";
  return {
    scans,
    port: new Proxy(port, {
      get(target, name, receiver) {
        if (name === "scan") return (range: { from: Key; to: Key }) => (isLog(range.from) && scans.count++, target.scan(range as never));
        const value = Reflect.get(target, name, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }),
  };
}

interface Both {
  readonly memory: Store<AnySchema>;
  readonly port: PortStore<AnySchema>;
  readonly scans: { count: number };
  act(name: string, args: Record<string, unknown>, author: Principal): void;
  /** A suggestion the host's actor makes, kept on both: the memory store makes it, and the port is handed the op. */
  suggest(calls: readonly { name: string; args: Record<string, unknown> }[], expiresAt?: string): Operation;
  /** Ops the host made on the memory store, handed to the port as they were. */
  hand(ops: readonly Operation[]): void;
  /** One answer on both, as each answered it: the ops it made, or the refusal's words. */
  answer(memory: () => { readonly ops: readonly Operation[] }, port: () => PortActResult): { readonly memory: unknown; readonly port: unknown };
}

function both(options: { readonly workflows?: AppWorkflows; readonly autoAcceptAt?: number; readonly advisory?: boolean; readonly undoHorizon?: { readonly keepOps: number; readonly keepDays: number }; readonly actBytes?: number; readonly limits?: AppLimitsTier } = {}): Both {
  const counters = () => {
    const at = { n: 0, batches: 0 };
    return { at, ids: () => `op${++at.n}`, batchIds: (kind: "batch" | "undo") => `${kind}:${++at.batches}` };
  };
  const mine = counters();
  const its = counters();
  const shared = {
    now: () => NOW,
    ...(options.autoAcceptAt !== undefined ? { tidying: { autoAcceptAt: options.autoAcceptAt } } : {}),
    ...(options.advisory ? { votes: { advisory: "visitors" as const } } : {}),
    ...(options.limits ? { limits: options.limits } : {}),
    ...(options.workflows ? { workflows: options.workflows } : {}),
  };
  const memory = new Store<AnySchema>({ schema, mutations: mutations as never, policy, ...shared, ids: mine.ids, batchIds: mine.batchIds });
  const counted = logScans(memoryPort());
  const port = openPortStore<AnySchema>({ port: counted.port, app: { schema, mutations: mutations as never, policy }, ...shared, ...(options.undoHorizon ? { undoHorizon: options.undoHorizon } : {}), ...(options.actBytes !== undefined ? { actBytes: options.actBytes } : {}), ids: its.ids, batchIds: its.batchIds });
  const answer: Both["answer"] = (onMemory, onPort) => {
    let memoryAnswer: unknown;
    try {
      memoryAnswer = { ops: onMemory().ops };
    } catch (error) {
      memoryAnswer = { refused: (error as Error).message };
    }
    const result = onPort();
    return { memory: strip(memoryAnswer), port: strip(result.ok ? { ops: result.ops } : { refused: result.error.message }) };
  };
  const stores: Both = {
    memory,
    port,
    scans: counted.scans,
    act(name, args, author) {
      const made = memory.apply({ name, args } as never, { author });
      const kept = port.apply({ name, args }, { author });
      if (!kept.ok) throw kept.error;
      expect(strip(kept.ops)).toEqual(strip(made.ops));
    },
    hand(made) {
      stores.port.commitOps(made);
      its.at.n = mine.at.n;
      its.at.batches = mine.at.batches;
    },
    suggest(calls, expiresAt) {
      const op = suggest(memory, calls, { author: actor, lineage: { basis: "They worked together last spring", confidence: 0.6 }, ...(expiresAt ? { expiresAt } : {}) })!;
      port.commitOps([op]);
      // The port was handed the op, and drew none of its ids: drawn here, so both draw the same next.
      its.at.n = mine.at.n;
      its.at.batches = mine.at.batches;
      return op;
    },
    answer,
  };
  return stores;
}

/** Two shared records and one kept from members and readers, with a suggestion to link the shared ones. */
function planted(options: Parameters<typeof both>[0] = {}) {
  const stores = both(options);
  stores.act("add-vendor", { label: "Quill", shared: true }, kay);
  stores.act("add-event", { label: "Gala", shared: true }, kay);
  stores.act("add-event", { label: "Board dinner", shared: false }, kay);
  const vendorId = stores.memory.graph.allNodes().find((node) => node.label === "Quill")!.id;
  const gala = stores.memory.graph.allNodes().find((node) => node.label === "Gala")!.id;
  const dinner = stores.memory.graph.allNodes().find((node) => node.label === "Board dinner")!.id;
  const link = stores.suggest([{ name: "supply", args: { id: vendorId, event: gala } }]);
  return { ...stores, vendorId, gala, dinner, link };
}

const vote = (stores: Both, id: string, how: "for" | "against" | null, author: Principal) =>
  stores.answer(
    () => voteSuggestion(stores.memory, id, how, { author }),
    () => voteSuggestionThroughPort(stores.port, id, how, { author }),
  );
const accept = (stores: Both, id: string, author: Principal, items?: readonly number[]) =>
  stores.answer(
    () => acceptSuggestion(stores.memory, id, { author, ...(items ? { items } : {}) }),
    () => acceptSuggestionThroughPort(stores.port, id, { author, ...(items ? { items } : {}) }),
  );
const decline = (stores: Both, id: string, author: Principal) =>
  stores.answer(
    () => declineSuggestion(stores.memory, id, { author }),
    () => declineSuggestionThroughPort(stores.port, id, { author }),
  );
const ops = (answered: { readonly port: unknown }): readonly Operation[] => (answered.port as { ops?: Operation[] }).ops ?? [];

describe("a vote through the port", () => {
  it("is the op the memory store keeps, and a later one replaces it there as here", () => {
    const stores = planted();
    const first = vote(stores, stores.link.id, "for", ria);
    expect(first.port).toEqual(first.memory);
    expect(ops(first)).toHaveLength(1);
    expect(ops(first)[0]).toMatchObject({ vote: { suggestion: stores.link.id, vote: "for" }, primitives: [] });
    for (const [how, who] of [["against", ria], ["for", rob], [null, ria]] as const) {
      const again = vote(stores, stores.link.id, how, who);
      expect(again.port).toEqual(again.memory);
      expect(again.port).toHaveProperty("ops");
    }
    expect(stores.port.head).toBe(stores.memory.log.length);
  });

  it("is the same op asked as the built-in act, as a page's call reaches the port, and in a group with others", () => {
    const stores = planted({ autoAcceptAt: 2 });
    const asked = stores.port.apply({ name: "vote-suggestion", args: { suggestion: stores.link.id, vote: "for" } }, { author: ria });
    const made = voteSuggestion(stores.memory, stores.link.id, "for", { author: ria });
    expect(asked.ok && strip(asked.ops)).toEqual(strip(made.ops));
    // Two seats' votes in one group: the second reads what the first wrote, and the suggestion is made there as on the memory store.
    const memoryOps = [voteSuggestion(stores.memory, stores.link.id, "against", { author: ria }).ops, voteSuggestion(stores.memory, stores.link.id, "for", { author: rob }).ops, voteSuggestion(stores.memory, stores.link.id, "for", { author: ria }).ops];
    const group = stores.port.commit([
      { act: { name: "vote-suggestion", args: { suggestion: stores.link.id, vote: "against" } }, author: ria },
      { act: { name: "vote-suggestion", args: { suggestion: stores.link.id, vote: "for" } }, author: rob },
      { act: { name: "vote-suggestion", args: { suggestion: stores.link.id, vote: "for" } }, author: ria },
    ]);
    expect(strip(group.map((one) => (one.ok ? one.ops : one.error.message)))).toEqual(strip(memoryOps));
    expect(memoryOps[2]!.length).toBeGreaterThan(1);
    expect(stores.port.edges(stores.vendorId, "out")).toHaveLength(1);
  });

  it("reads the suggestion by key, however long ago it was made, and no page of the log", () => {
    const stores = planted();
    for (let at = 0; at < 40; at++) stores.act("add-vendor", { label: `Vendor ${at}`, shared: true }, kay);
    stores.scans.count = 0;
    const answered = vote(stores, stores.link.id, "for", ria);
    expect(answered.port).toEqual(answered.memory);
    expect(answered.port).toHaveProperty("ops");
    expect(stores.scans.count).toBe(0);
  });

  it("reads what the suggestion's votes hold within the bytes one act may read, and is refused past them", () => {
    const stores = planted({ actBytes: 6_000 });
    expect(vote(stores, stores.link.id, "for", ria).port).toHaveProperty("ops");
    let refused: unknown;
    for (let round = 0; round < 60 && refused === undefined; round++) {
      const answered = voteSuggestionThroughPort(stores.port, stores.link.id, round % 2 === 0 ? null : "for", { author: ria });
      if (!answered.ok) refused = answered.error.message;
    }
    expect(refused).toMatch(/reads more of the app than the .* one act may read; it was refused and nothing changed/);
  });

  it("is refused to a seat that may not see what the suggestion names, in the memory store's words", () => {
    const stores = planted();
    const hidden = stores.suggest([{ name: "supply", args: { id: stores.vendorId, event: stores.dinner } }]);
    const answered = vote(stores, hidden.id, "for", ria);
    expect(answered.port).toEqual(answered.memory);
    expect(answered.port).toEqual({ refused: expect.stringContaining("no longer waiting") });
    // The keeper sees it, and votes.
    const kept = vote(stores, hidden.id, "for", kay);
    expect(kept.port).toEqual(kept.memory);
    expect(kept.port).toHaveProperty("ops");
  });

  it("is a seat's who sees what the suggestion names only as its own, and accepted by it, as on the memory store", () => {
    const stores = planted();
    // Made on the memory store and handed to the port, as an import keeps it.
    stores.hand(stores.memory.apply({ name: "add-event", args: { label: "May's picnic", shared: false } } as never, { author: may }).ops);
    const picnic = stores.memory.graph.allNodes().find((node) => node.label === "May's picnic")!.id;
    const chairs = stores.suggest([{ name: "note-event", args: { id: picnic, note: "Bring chairs" } }]);
    const voted = vote(stores, chairs.id, "for", may);
    expect(voted.port).toEqual(voted.memory);
    expect(voted.port).toHaveProperty("ops");
    const taken = accept(stores, chairs.id, may);
    expect(taken.port).toEqual(taken.memory);
    expect(taken.port).toHaveProperty("ops");
    // Another maker sees none of it.
    const other = vote(stores, stores.suggest([{ name: "note-event", args: { id: picnic, note: "Bring rugs" } }]).id, "for", { ...may, id: "user:mo-maker" });
    expect(other.port).toEqual(other.memory);
    expect(other.port).toHaveProperty("refused");
  });

  it("is refused on a suggestion that was never made, or has expired, in the memory store's words", () => {
    const stores = planted();
    const never = vote(stores, "op-nobody-made", "for", ria);
    expect(never.port).toEqual(never.memory);
    expect(never.port).toHaveProperty("refused");
    const lapsed = stores.suggest([{ name: "note-event", args: { id: stores.gala, note: "Bring chairs" } }], "2026-12-01T00:00:00.000Z");
    const late = vote(stores, lapsed.id, "for", ria);
    expect(late.port).toEqual(late.memory);
    expect(late.port).toEqual({ refused: expect.stringContaining("expired") });
  });

  it("keeps the vote and leaves the suggestion waiting where making it would take the app past its limits, as the memory store does", () => {
    // What the app takes as planted, with one more vendor, and with the suggestion's link made: room for either, not both.
    const bytes = (stores: Both) => limitsUsage(stores.memory as never).graphBytes;
    const probe = planted();
    const asPlanted = bytes(probe);
    probe.act("add-vendor", { label: "Zed", shared: true }, kay);
    const vendor = bytes(probe) - asPlanted;
    const linked = planted();
    acceptSuggestion(linked.memory, linked.link.id, { author: kay });
    const link = bytes(linked) - asPlanted;
    const graphBytes = asPlanted + vendor + link - 1;
    const stores = planted({ autoAcceptAt: 2, limits: { graphBytes } });
    stores.act("add-vendor", { label: "Zed", shared: true }, kay);
    expect(vote(stores, stores.link.id, "for", ria).port).toHaveProperty("ops");
    const second = vote(stores, stores.link.id, "for", rob);
    expect(second.port).toEqual(second.memory);
    // Only the vote: nothing was made, and the suggestion still waits.
    expect(ops(second)).toHaveLength(1);
    expect(ops(second)[0]!.vote).toMatchObject({ suggestion: stores.link.id });
    expect(stores.port.limitsUsage().graphBytes).toBeLessThanOrEqual(graphBytes);
    const third = vote(stores, stores.link.id, "for", ned);
    expect(third.port).toEqual(third.memory);
    expect(third.port).toHaveProperty("ops");
  });

  it("makes it at the votes the app says where the app's limits have room for it", () => {
    const graphBytes = limitsUsage(planted().memory as never).graphBytes + 10_000;
    const stores = planted({ autoAcceptAt: 2, limits: { graphBytes } });
    vote(stores, stores.link.id, "for", ria);
    const second = vote(stores, stores.link.id, "for", rob);
    expect(second.port).toEqual(second.memory);
    expect(ops(second).length).toBeGreaterThan(1);
  });

  it("makes the suggestion at the votes the app says, by its own actor, as the memory store does", () => {
    const stores = planted({ autoAcceptAt: 2 });
    const first = vote(stores, stores.link.id, "for", ria);
    expect(first.port).toEqual(first.memory);
    expect(ops(first)).toHaveLength(1);
    const second = vote(stores, stores.link.id, "for", rob);
    expect(second.port).toEqual(second.memory);
    expect(ops(second).length).toBeGreaterThan(1);
    expect(ops(second).at(-1)!.lineage).toMatchObject({ suggestion: stores.link.id });
    // Made: a third vote finds nothing waiting.
    const third = vote(stores, stores.link.id, "for", ned);
    expect(third.port).toEqual(third.memory);
    expect(third.port).toHaveProperty("refused");
  });

  it("declines one at the votes the app says where whoever suggested it may not make it now, as the memory store does", () => {
    // A workflow that runs as a role whoever set it does not hold.
    const stores = planted({ autoAcceptAt: 2, workflows: { keep: { title: "Keep the notes", steps: [], runsAs: "helper", setBy: { id: "user:mo", name: "Mo", roles: ["member"] } } as never } });
    const seat = { kind: "agent", id: "workflow:keep", name: "Keep the notes", roles: ["helper"], automated: true } as Author;
    const op = suggest(stores.memory, [{ name: "note-event", args: { id: stores.gala, note: "Quill prints the menus" } }], { author: seat, lineage: { basis: "They worked together last spring", confidence: 0.6 } })!;
    stores.hand([op]);
    vote(stores, op.id, "for", ria);
    const second = vote(stores, op.id, "for", rob);
    expect(second.port).toEqual(second.memory);
    expect(ops(second).at(-1)).toMatchObject({ undoes: op.id, intent: NOT_MADE_BY_VOTES, primitives: [] });
    expect((stores.memory.graph.getNode(stores.gala) as Record<string, unknown>)["note"]).toBeUndefined();
    expect(suggestions(stores.memory).map((one) => one.id)).not.toContain(op.id);
  });

  it("keeps a visitor's vote apart where the host keeps such votes, and refuses it in the same words where it does not", () => {
    const apart = planted({ advisory: true });
    for (const [how, who] of [["for", ann], ["against", ben], ["for", ria]] as const) {
      const answered = vote(apart, apart.link.id, how, who);
      expect(answered.port).toEqual(answered.memory);
      expect(answered.port).toHaveProperty("ops");
    }
    expect(ops(vote(apart, apart.link.id, "against", ann))[0]!.vote).toEqual({ suggestion: apart.link.id, vote: "against", advisory: true, voter: ann.visitorKey });
    const refused = planted();
    const answered = vote(refused, refused.link.id, "for", ann);
    expect(answered.port).toEqual(answered.memory);
    expect(answered.port).toEqual({ refused: expect.stringContaining(SIGN_IN_TO_VOTE) });
  });
});

describe("a suggestion accepted or declined through the port", () => {
  it("is made as the memory store makes it, and waits no longer", () => {
    const stores = planted();
    const answered = accept(stores, stores.link.id, mo);
    expect(answered.port).toEqual(answered.memory);
    expect(ops(answered)[0]!.lineage).toMatchObject({ suggestion: stores.link.id });
    const after = vote(stores, stores.link.id, "for", ria);
    expect(after.port).toEqual(after.memory);
    expect(after.port).toEqual({ refused: expect.stringContaining("no longer waiting") });
    expect(stores.port.edges(stores.vendorId, "out")).toHaveLength(1);
  });

  it("is a vote from a seat that may not make the change, for on Accept and against on Decline", () => {
    const stores = planted();
    const yes = accept(stores, stores.link.id, ria);
    expect(yes.port).toEqual(yes.memory);
    expect(ops(yes)[0]!.vote).toEqual({ suggestion: stores.link.id, vote: "for" });
    const no = decline(stores, stores.link.id, rob);
    expect(no.port).toEqual(no.memory);
    expect(ops(no)[0]!.vote).toEqual({ suggestion: stores.link.id, vote: "against" });
    expect(stores.port.edges(stores.vendorId, "out")).toHaveLength(0);
  });

  it("takes only the places named of a suggestion of several, and the rest still wait", () => {
    const stores = planted();
    const several = stores.suggest([
      { name: "note-event", args: { id: stores.gala, note: "Bring chairs" } },
      { name: "supply", args: { id: stores.vendorId, event: stores.gala } },
    ]);
    const some = accept(stores, several.id, mo, [0]);
    expect(some.port).toEqual(some.memory);
    expect(ops(some)[0]!.lineage).toMatchObject({ suggestion: several.id, items: [0] });
    const again = accept(stores, several.id, mo, [0]);
    expect(again.port).toEqual(again.memory);
    expect(again.port).toHaveProperty("refused");
    const rest = accept(stores, several.id, mo);
    expect(rest.port).toEqual(rest.memory);
    expect(ops(rest)[0]!.lineage).toMatchObject({ suggestion: several.id, items: [1] });
  });

  it("declines it as the memory store does, and a vote on it after is refused there as here", () => {
    const stores = planted();
    const answered = decline(stores, stores.link.id, mo);
    expect(answered.port).toEqual(answered.memory);
    expect(ops(answered)[0]!.undoes).toBe(stores.link.id);
    const after = vote(stores, stores.link.id, "for", ria);
    expect(after.port).toEqual(after.memory);
    expect(after.port).toHaveProperty("refused");
    // Taken back, the decline lets it wait again, there as here.
    const undone = (() => {
      const batch = ops(answered)[0]!.batch;
      const memory = strip({ ops: stores.memory.undo(batch, { author: mo }).ops });
      const result = stores.port.undo(batch, { author: mo });
      return { memory, port: strip(result.ok ? { ops: result.ops } : { refused: result.error.message }) };
    })();
    expect(undone.port).toEqual(undone.memory);
    const waits = vote(stores, stores.link.id, "for", ria);
    expect(waits.port).toEqual(waits.memory);
    expect(waits.port).toHaveProperty("ops");
    expect(suggestions(stores.memory, ria).map((one) => one.id)).toEqual([stores.link.id]);
  });

  it("is refused to a seat that may not see it, in the memory store's words", () => {
    const stores = planted();
    const hidden = stores.suggest([{ name: "supply", args: { id: stores.vendorId, event: stores.dinner } }]);
    for (const answered of [accept(stores, hidden.id, mo), decline(stores, hidden.id, mo)]) {
      expect(answered.port).toEqual(answered.memory);
      expect(answered.port).toEqual({ refused: expect.stringContaining("no longer waiting") });
    }
  });
});

describe("the app's own actor through the port", () => {
  it("is held to a link a person broke, as on the memory store: the votes stand and the suggestion waits", () => {
    const stores = planted({ autoAcceptAt: 2 });
    stores.act("supply", { id: stores.vendorId, event: stores.gala }, mo);
    stores.act("unsupply", { id: stores.vendorId, event: stores.gala }, mo);
    vote(stores, stores.link.id, "for", ria);
    const second = vote(stores, stores.link.id, "for", rob);
    expect(second.port).toEqual(second.memory);
    expect(ops(second)).toHaveLength(1);
    expect(stores.port.edges(stores.vendorId, "out")).toHaveLength(0);
  });

  it("is held to a change a person declined before, when an agent accepts the same change suggested again", () => {
    const stores = planted();
    stores.act("supply", { id: stores.vendorId, event: stores.gala }, helper);
    const made = stores.memory.log.all().at(-1)!;
    const undone = stores.answer(
      () => stores.memory.undo(made.batch, { author: mo }),
      () => stores.port.undo(made.batch, { author: mo }),
    );
    expect(undone.port).toEqual(undone.memory);
    const answered = accept(stores, stores.link.id, helper);
    expect(answered.port).toEqual(answered.memory);
    expect(answered.port).toEqual({ refused: expect.stringContaining("declined it") });
  });

  it("leaves a suggestion of a kind a person said not to suggest out of what waits, as on the memory store", () => {
    const stores = planted();
    const other = stores.suggest([{ name: "supply", args: { id: stores.vendorId, event: stores.dinner } }]);
    const stop = stopSuggesting(stores.memory, stores.link.id, { author: kay });
    stores.hand(stop.ops);
    const answered = vote(stores, other.id, "for", kay);
    expect(answered.port).toEqual(answered.memory);
    expect(answered.port).toEqual({ refused: expect.stringContaining("no longer waiting") });
  });
});

describe("a suggestion kept in one gesture with other changes", () => {
  it("is declined with the rest of its gesture through the port, as on the memory store", () => {
    const stores = planted();
    const gesture = stores.memory.applyAll(
      [
        { name: "note-event", args: { id: stores.gala, note: "Bring chairs" } },
        { name: "propose-changes", args: { calls: [{ name: "add-vendor", args: { label: "Ink & Co", shared: true } }] } },
      ] as never,
      { author: mo },
    );
    stores.hand(gesture.ops);
    const proposal = gesture.ops.find((op) => op.suggests)!;
    const answered = decline(stores, proposal.id, kay);
    expect(answered.port).toEqual(answered.memory);
    expect(ops(answered).length).toBeGreaterThan(1);
  });

  it("is refused in the undo horizon's words through the port when the rest of its gesture lies behind it, and voted on still", () => {
    // Handed in one call, and as an import may hand it, across two: the proposal first or last.
    for (const handed of ["whole", "note first", "proposal first"] as const) {
      const stores = planted({ undoHorizon: { keepOps: 2, keepDays: 0 } });
      const calls = [
        { name: "note-event", args: { id: stores.gala, note: "Bring chairs" } },
        { name: "propose-changes", args: { calls: [{ name: "add-vendor", args: { label: "Ink & Co", shared: true } }] } },
      ];
      const gesture = stores.memory.applyAll((handed === "proposal first" ? [...calls].reverse() : calls) as never, { author: mo });
      expect(gesture.ops).toHaveLength(2);
      if (handed === "whole") stores.hand(gesture.ops);
      else for (const op of gesture.ops) stores.hand([op]);
      for (let at = 0; at < 4; at++) stores.act("add-vendor", { label: `Vendor ${at}`, shared: true }, kay);
      const proposal = gesture.ops.find((op) => op.suggests)!;
      const refused = declineSuggestionThroughPort(stores.port, proposal.id, { author: kay });
      expect(!refused.ok && refused.error.message, handed).toMatch(/is not after the undo horizon/);
      const voted = vote(stores, proposal.id, "for", ria);
      expect(voted.port).toEqual(voted.memory);
      expect(voted.port).toHaveProperty("ops");
    }
  });

  it("is judged as a decline before the undo horizon is: a reader's is a vote, one answered or kept from the seat is refused in the memory store's words", () => {
    const stores = planted({ undoHorizon: { keepOps: 2, keepDays: 0 } });
    const gesture = (calls: readonly unknown[], author: Principal) => {
      const made = stores.memory.applyAll(calls as never, { author });
      stores.hand(made.ops);
      return made.ops.find((op) => op.suggests)!;
    };
    const open = gesture([{ name: "note-event", args: { id: stores.gala, note: "Bring chairs" } }, { name: "propose-changes", args: { calls: [{ name: "add-vendor", args: { label: "Ink & Co", shared: true } }] } }], mo);
    const taken = gesture([{ name: "note-event", args: { id: stores.gala, note: "Bring rugs" } }, { name: "propose-changes", args: { calls: [{ name: "add-vendor", args: { label: "Paper Mill", shared: true } }] } }], mo);
    const hidden = gesture([{ name: "note-event", args: { id: stores.dinner, note: "Seat the board" } }, { name: "propose-changes", args: { calls: [{ name: "supply", args: { id: stores.vendorId, event: stores.dinner } }] } }], pat);
    accept(stores, taken.id, kay);
    for (let at = 0; at < 4; at++) stores.act("add-vendor", { label: `Vendor ${at}`, shared: true }, kay);
    const reader = decline(stores, open.id, ria);
    expect(reader.port).toEqual(reader.memory);
    expect(ops(reader)[0]!.vote).toEqual({ suggestion: open.id, vote: "against" });
    const answered = decline(stores, taken.id, kay);
    expect(answered.port).toEqual(answered.memory);
    expect(answered.port).toEqual({ refused: expect.stringContaining("no longer waiting") });
    const kept = decline(stores, hidden.id, ria);
    expect(kept.port).toEqual(kept.memory);
    expect(kept.port).toEqual({ refused: expect.stringContaining("not one you can see") });
  });

  it("is declined whole when the gesture holds two, whichever is declined", () => {
    const stores = planted();
    const gesture = stores.memory.applyAll(
      [
        { name: "propose-changes", args: { calls: [{ name: "add-vendor", args: { label: "Ink & Co", shared: true } }] } },
        { name: "propose-changes", args: { calls: [{ name: "add-vendor", args: { label: "Paper Mill", shared: true } }] } },
      ] as never,
      { author: mo },
    );
    stores.hand(gesture.ops);
    const second = gesture.ops.filter((op) => op.suggests)[1]!;
    const answered = decline(stores, second.id, kay);
    expect(answered.port).toEqual(answered.memory);
    const first = gesture.ops.filter((op) => op.suggests)[0]!;
    const after = vote(stores, first.id, "for", ria);
    expect(after.port).toEqual(after.memory);
  });

  it("holds an agent to the rest of a suggestion declined after a person accepted part of it, and not to the part accepted", () => {
    const stores = planted();
    const several = stores.suggest([
      { name: "note-event", args: { id: stores.gala, note: "Bring chairs" } },
      { name: "supply", args: { id: stores.vendorId, event: stores.gala } },
    ]);
    accept(stores, several.id, mo, [0]);
    decline(stores, several.id, mo);
    // The note is changed by hand, and the part a person accepted is suggested again: not declined, so an agent may accept it.
    stores.act("note-event", { id: stores.gala, note: "No chairs" }, mo);
    const chairs = stores.suggest([{ name: "note-event", args: { id: stores.gala, note: "Bring chairs" } }]);
    const taken = accept(stores, chairs.id, helper);
    expect(taken.port).toEqual(taken.memory);
    expect(taken.port).toHaveProperty("ops");
    // The rest, declined, it may not.
    const answered = accept(stores, stores.link.id, helper);
    expect(answered.port).toEqual(answered.memory);
    expect(answered.port).toEqual({ refused: expect.stringContaining("declined it") });
  });
});

describe("a port written before it kept suggestions by key", () => {
  it("refuses a vote in a sentence, rather than saying nothing waits", () => {
    const stores = planted();
    const raw = (stores.port as unknown as { port: StoragePort }).port;
    raw.batch([{ delete: layout.format("S") }, ...layout.S.all().map((range) => ({ deleteRange: range }))], { head: stores.port.head });
    const answered = voteSuggestionThroughPort(stores.port, stores.link.id, "for", { author: ria });
    expect(answered.ok).toBe(false);
    expect(!answered.ok && answered.error.message).toMatch(/Build the port again from the app's log/);
  });
});

/** One act on both stores, as each answered it. */
const actOnBoth = (stores: Both, name: string, args: Record<string, unknown>, author: Principal) =>
  stores.answer(
    () => stores.memory.apply({ name, args } as never, { author }),
    () => stores.port.apply({ name, args }, { author }),
  );

describe("an act an agent makes on its own through the port", () => {
  it("is judged as on the memory store after a person declined the same change", () => {
    const stores = planted();
    stores.act("supply", { id: stores.vendorId, event: stores.gala }, helper);
    const made = stores.memory.log.all().at(-1)!;
    const undone = stores.answer(
      () => stores.memory.undo(made.batch, { author: mo }),
      () => stores.port.undo(made.batch, { author: mo }),
    );
    expect(undone.port).toEqual(undone.memory);
    const again = actOnBoth(stores, "supply", { id: stores.vendorId, event: stores.gala }, helper);
    expect(again.port).toEqual(again.memory);
    expect(again.port).toEqual({ refused: expect.stringContaining("declined it") });
  });

  it("is judged as on the memory store after a person broke the link it would make, and after a person made it again", () => {
    const stores = planted();
    stores.act("supply", { id: stores.vendorId, event: stores.gala }, mo);
    stores.act("unsupply", { id: stores.vendorId, event: stores.gala }, mo);
    const refused = actOnBoth(stores, "supply", { id: stores.vendorId, event: stores.gala }, helper);
    expect(refused.port).toEqual(refused.memory);
    expect(refused.port).toEqual({ refused: expect.stringContaining("declined it") });
    stores.act("supply", { id: stores.vendorId, event: stores.gala }, mo);
    stores.act("unsupply", { id: stores.vendorId, event: stores.gala }, kay);
    stores.act("supply", { id: stores.vendorId, event: stores.gala }, kay);
    const let_ = actOnBoth(stores, "unsupply", { id: stores.vendorId, event: stores.gala }, helper);
    expect(let_.port).toEqual(let_.memory);
    expect(let_.port).toHaveProperty("ops");
  });

  it("is judged as on the memory store after a person declined a suggestion of it, or stopped its kind", () => {
    const stores = planted();
    const declined = decline(stores, stores.link.id, kay);
    expect(declined.port).toEqual(declined.memory);
    const agent = actOnBoth(stores, "supply", { id: stores.vendorId, event: stores.gala }, helper);
    expect(agent.port).toEqual(agent.memory);
    expect(agent.port).toEqual({ refused: expect.stringContaining("declined it") });
    const other = stores.suggest([{ name: "supply", args: { id: stores.vendorId, event: stores.dinner } }]);
    const stop = stopSuggesting(stores.memory, other.id, { author: kay });
    stores.hand(stop.ops);
    const third = actOnBoth(stores, "add-event", { label: "Picnic", shared: true }, kay);
    expect(third.port).toEqual(third.memory);
    const picnic = stores.memory.graph.allNodes().find((node) => node.label === "Picnic")!.id;
    const stopped = actOnBoth(stores, "supply", { id: stores.vendorId, event: picnic }, actor as Principal);
    expect(stopped.port).toEqual(stopped.memory);
    expect(stopped.port).toEqual({ refused: expect.stringContaining("may not suggest this kind of thing") });
  });

  it("reads no page of the log to be judged", () => {
    const stores = planted();
    for (let at = 0; at < 30; at++) stores.act("add-event", { label: `Event ${at}`, shared: true }, kay);
    const before = stores.scans.count;
    const made = actOnBoth(stores, "note-event", { id: stores.gala, note: "Bring chairs" }, helper);
    expect(made.port).toEqual(made.memory);
    expect(stores.scans.count).toBe(before);
  });
});

describe("a proposal made through the port", () => {
  it("is made as on the memory store, and the same change proposed again is answered with the one that waits", () => {
    const stores = planted();
    const calls = [{ name: "add-vendor", args: { label: "Ink & Co", shared: true } }];
    const both = () => {
      const memory = propose(stores.memory, mo, calls);
      const port = proposeThroughPort(stores.port, calls, { author: mo });
      if (!port.ok) throw port.error;
      expect(strip(port.op)).toEqual(strip(memory));
      return port;
    };
    const first = both();
    expect(first.ops).toEqual([first.op]);
    const again = both();
    expect(again.ops).toEqual([]);
    expect(again.op!.id).toBe(first.op!.id);
    expect(stores.port.head).toBe(stores.memory.log.length);
    // Another's proposal of the same change is theirs, and a declined one waits no longer: each made again, as on the memory store.
    const theirs = { ...mo, id: "user:moe", name: "Moe" };
    const other = proposeThroughPort(stores.port, calls, { author: theirs });
    const otherMemory = propose(stores.memory, theirs, calls);
    expect(other.ok && strip(other.op)).toEqual(strip(otherMemory));
    const declined = decline(stores, first.op!.id, kay);
    expect(declined.port).toEqual(declined.memory);
    const anew = both();
    expect(anew.op!.id).not.toBe(first.op!.id);
  });

  it("is refused as on the memory store where the seat may not propose it", () => {
    const stores = planted();
    const calls = [{ name: "add-event", args: { label: "Picnic", shared: true } }];
    const answered = stores.answer(
      () => ({ ops: [propose(stores.memory, mo, calls)!] }),
      () => proposeThroughPort(stores.port, calls, { author: mo }),
    );
    expect(answered.port).toEqual(answered.memory);
    expect(answered.port).toHaveProperty("refused");
  });
});

describe("an answer through the port", () => {
  it("takes the gesture's words, where it came from and the batch it joins, as on the memory store", () => {
    const stores = planted();
    const said = { intent: "Kay settles the vendors", via: "mcp:desk" } as const;
    const taken = stores.answer(
      () => acceptSuggestion(stores.memory, stores.link.id, { author: kay, ...said }),
      () => acceptSuggestionThroughPort(stores.port, stores.link.id, { author: kay, ...said }),
    );
    expect(taken.port).toEqual(taken.memory);
    expect(ops(taken)[0]).toMatchObject({ batchIntent: said.intent, via: said.via });
    const batch = ops(taken)[0]!.batch;
    const other = stores.suggest([{ name: "note-event", args: { id: stores.gala, note: "Bring chairs" } }]);
    const joined = stores.answer(
      () => acceptSuggestion(stores.memory, other.id, { author: kay, batch }),
      () => acceptSuggestionThroughPort(stores.port, other.id, { author: kay, batch }),
    );
    expect(joined.port).toEqual(joined.memory);
    expect(ops(joined)[0]!.batch).toBe(batch);
    const third = stores.suggest([{ name: "supply", args: { id: stores.vendorId, event: stores.dinner } }]);
    const declined = stores.answer(
      () => declineSuggestion(stores.memory, third.id, { author: kay, intent: "Not this one", via: "web" }),
      () => declineSuggestionThroughPort(stores.port, third.id, { author: kay, intent: "Not this one", via: "web" }),
    );
    expect(declined.port).toEqual(declined.memory);
    expect(ops(declined)[0]).toMatchObject({ via: "web" });
    const voted = stores.answer(
      () => voteSuggestion(stores.memory, third.id, "for", { author: ria, via: "web" }),
      () => voteSuggestionThroughPort(stores.port, third.id, "for", { author: ria, via: "web" }),
    );
    expect(voted.port).toEqual(voted.memory);
  });

  it("refuses to join a suggestion's batch in the memory store's words", () => {
    const stores = planted();
    const other = stores.suggest([{ name: "note-event", args: { id: stores.gala, note: "Bring chairs" } }]);
    const joined = stores.answer(
      () => acceptSuggestion(stores.memory, other.id, { author: kay, batch: stores.link.batch }),
      () => acceptSuggestionThroughPort(stores.port, other.id, { author: kay, batch: stores.link.batch }),
    );
    expect(joined.port).toEqual(joined.memory);
    expect(joined.port).toEqual({ refused: expect.stringContaining("suggestion's") });
  });

  it("withdraws a proposal its maker no longer stands by, and refuses anybody else, as on the memory store", () => {
    const stores = planted();
    const made = stores.memory.applyAll([{ name: "propose-changes", args: { calls: [{ name: "add-vendor", args: { label: "Ink & Co", shared: true } }] } }] as never, { author: mo });
    stores.hand(made.ops);
    const proposal = made.ops[0]!;
    const refused = stores.answer(
      () => withdrawSuggestion(stores.memory, proposal.id, { author: kay }),
      () => withdrawSuggestionThroughPort(stores.port, proposal.id, { author: kay }),
    );
    expect(refused.port).toEqual(refused.memory);
    expect(refused.port).toEqual({ refused: expect.stringContaining("Only who made a suggestion withdraws it") });
    const withdrawn = stores.answer(
      () => withdrawSuggestion(stores.memory, proposal.id, { author: mo, intent: "Never mind", via: "web" }),
      () => withdrawSuggestionThroughPort(stores.port, proposal.id, { author: mo, intent: "Never mind", via: "web" }),
    );
    expect(withdrawn.port).toEqual(withdrawn.memory);
    expect(ops(withdrawn)).toHaveLength(1);
    const after = vote(stores, proposal.id, "for", ria);
    expect(after.port).toEqual(after.memory);
  });

  it("from a seat bounded by another's sight changes nothing, in the memory store's words", () => {
    const stores = planted({ undoHorizon: { keepOps: 2, keepDays: 0 } });
    const gesture = stores.memory.applyAll(
      [
        { name: "note-event", args: { id: stores.gala, note: "Bring chairs" } },
        { name: "propose-changes", args: { calls: [{ name: "add-vendor", args: { label: "Ink & Co", shared: true } }] } },
      ] as never,
      { author: mo },
    );
    stores.hand(gesture.ops);
    for (let at = 0; at < 4; at++) stores.act("add-vendor", { label: `Vendor ${at}`, shared: true }, kay);
    const proposal = gesture.ops.find((op) => op.suggests)!;
    const bounded: Principal = { ...kay, boundBy: ria };
    const withdraw = (author: Principal) =>
      stores.answer(
        () => withdrawSuggestion(stores.memory, proposal.id, { author }),
        () => withdrawSuggestionThroughPort(stores.port, proposal.id, { author }),
      );
    for (const answered of [decline(stores, proposal.id, bounded), accept(stores, proposal.id, bounded), decline(stores, stores.link.id, bounded), vote(stores, stores.link.id, "for", bounded), withdraw({ ...mo, boundBy: ria })]) {
      expect(answered.port).toEqual(answered.memory);
      expect(answered.port).toEqual({ refused: expect.stringContaining("while you view the app as somebody else") });
    }
  });
});

describe("a stop through the port", () => {
  it("is let go of when the stop is taken back, and kept again when that is, as the memory store reads it", () => {
    const stores = planted();
    const other = stores.suggest([{ name: "supply", args: { id: stores.vendorId, event: stores.dinner } }]);
    const stop = stopSuggesting(stores.memory, stores.link.id, { author: kay });
    stores.hand(stop.ops);
    const raw = (stores.port as unknown as { port: StoragePort }).port;
    const stops = () => [...raw.scan({ ...layout.S.stops(), limit: 100 } as never)].length;
    expect(stops()).toBe(1);
    const lifted = stores.answer(
      () => stores.memory.undo(stop.ops[0]!.batch, { author: kay }),
      () => stores.port.undo(stop.ops[0]!.batch, { author: kay }),
    );
    expect(lifted.port).toEqual(lifted.memory);
    expect(stops()).toBe(0);
    const waits = vote(stores, other.id, "for", kay);
    expect(waits.port).toEqual(waits.memory);
    const again = stores.answer(
      () => stores.memory.undo(ops(lifted)[0]!.batch, { author: kay }),
      () => stores.port.undo(ops(lifted)[0]!.batch, { author: kay }),
    );
    expect(again.port).toEqual(again.memory);
    expect(stops()).toBe(1);
    const gone = vote(stores, other.id, "against", kay);
    expect(gone.port).toEqual(gone.memory);
    expect(gone.port).toEqual({ refused: expect.stringContaining("no longer waiting") });
  });
});

describe("a port's first op", () => {
  it("may be a proposal, and the port answers as the memory store does after it", () => {
    const stores = both();
    const calls = [{ name: "add-vendor", args: { label: "Ink & Co", shared: true } }];
    const first = proposeThroughPort(stores.port, calls, { author: mo });
    expect(first.ok && strip(first.op)).toEqual(strip(propose(stores.memory, mo, calls)));
    const again = proposeThroughPort(stores.port, calls, { author: mo });
    expect(again.ok && strip(again.op)).toEqual(strip(propose(stores.memory, mo, calls)));
    const made = actOnBoth(stores, "add-event", { label: "Gala", shared: true }, helper);
    expect(made.port).toEqual(made.memory);
  });
});

describe("a proposal an agent makes through the port", () => {
  it("is judged as on the memory store after a person declined a change it holds", () => {
    const stores = planted();
    const gala = stores.gala;
    stores.act("note-event", { id: gala, note: "Bring chairs" }, helper);
    const made = stores.memory.log.all().at(-1)!;
    const undone = stores.answer(
      () => stores.memory.undo(made.batch, { author: mo }),
      () => stores.port.undo(made.batch, { author: mo }),
    );
    expect(undone.port).toEqual(undone.memory);
    const proposed = actOnBoth(stores, "propose-changes", { calls: [{ name: "note-event", args: { id: gala, note: "Bring chairs" } }] }, helper);
    expect(proposed.port).toEqual(proposed.memory);
    expect(proposed.port).toHaveProperty("refused");
    // A change whose arguments name no text, declined, and proposed again.
    stores.act("add-numbered-event", { n: 1 }, helper);
    const numbered = stores.memory.log.all().at(-1)!;
    const taken = stores.answer(
      () => stores.memory.undo(numbered.batch, { author: kay }),
      () => stores.port.undo(numbered.batch, { author: kay }),
    );
    expect(taken.port).toEqual(taken.memory);
    const again = actOnBoth(stores, "propose-changes", { calls: [{ name: "add-numbered-event", args: { n: 1 } }] }, helper);
    expect(again.port).toEqual(again.memory);
    expect(again.port).toEqual({ refused: expect.stringContaining("declined it") });
  });
});

describe("an act an agent makes on its own through the port, long after", () => {
  it("reads only the declines that may be of its own change, however many of the act a person declined", () => {
    const stores = planted({ actBytes: 24_000 });
    for (let at = 0; at < 60; at++) {
      stores.act("add-event", { label: `Event ${at}`, shared: true }, helper);
      const made = stores.memory.log.all().at(-1)!;
      const undone = stores.answer(
        () => stores.memory.undo(made.batch, { author: kay }),
        () => stores.port.undo(made.batch, { author: kay }),
      );
      expect(undone.port).toEqual(undone.memory);
    }
    const fresh = actOnBoth(stores, "add-event", { label: "Picnic", shared: true }, helper);
    expect(fresh.port).toEqual(fresh.memory);
    expect(fresh.port).toHaveProperty("ops");
    const declined = actOnBoth(stores, "add-event", { label: "Event 7", shared: true }, helper);
    expect(declined.port).toEqual(declined.memory);
    expect(declined.port).toEqual({ refused: expect.stringContaining("declined it") });
  });
});

describe("an act an agent makes on its own through the port, after a change that names many records", () => {
  const shows = (stores: Both) =>
    Array.from({ length: 70 }, (_, at) => {
      stores.act("add-event", { label: `Show ${at}`, shared: true }, kay);
      return stores.memory.graph.allNodes().find((node) => node.label === `Show ${at}`)!.id;
    });

  it("is judged as on the memory store after a person broke many links at once", () => {
    const stores = planted();
    const events = shows(stores);
    for (const event of events) stores.act("supply", { id: stores.vendorId, event }, kay);
    stores.act("clear-supplies", { id: stores.vendorId, events }, kay);
    const broken = actOnBoth(stores, "supply", { id: stores.vendorId, event: events.at(-1)! }, helper);
    expect(broken.port).toEqual(broken.memory);
    expect(broken.port).toEqual({ refused: expect.stringContaining("declined it") });
  });

  it("is judged as on the memory store after a person declined a suggestion of many, asked again by another act", () => {
    const stores = planted();
    const events = shows(stores);
    const many = stores.suggest(events.map((event) => ({ name: "supply", args: { id: stores.vendorId, event } })));
    const declined = decline(stores, many.id, kay);
    expect(declined.port).toEqual(declined.memory);
    const other = actOnBoth(stores, "book", { id: stores.vendorId, event: events.at(-1)! }, helper);
    expect(other.port).toEqual(other.memory);
    expect(other.port).toEqual({ refused: expect.stringContaining("declined it") });
  });
});

describe("several acts an agent makes on its own as one gesture through the port", () => {
  const allOnBoth = (stores: Both, acts: readonly { name: string; args: Record<string, unknown> }[], author: Principal) =>
    stores.answer(
      () => stores.memory.applyAll(acts as never, { author }),
      () => stores.port.applyAll(acts, { author }),
    );

  it("holds every act of the gesture to what a person declined, wherever in the gesture it is, as the memory store does", () => {
    const stores = planted();
    const declined = decline(stores, stores.link.id, kay);
    expect(declined.port).toEqual(declined.memory);
    const head = stores.port.head;
    const later = allOnBoth(
      stores,
      [
        { name: "note-event", args: { id: stores.gala, note: "Bring chairs" } },
        { name: "supply", args: { id: stores.vendorId, event: stores.gala } },
      ],
      helper,
    );
    expect(later.port).toEqual(later.memory);
    expect(later.port).toEqual({ refused: expect.stringContaining("declined it") });
    expect(stores.port.head).toBe(head);
    // Beside a vote on another suggestion, the same.
    const other = stores.suggest([{ name: "note-event", args: { id: stores.gala, note: "Bring rugs" } }]);
    const voting = allOnBoth(
      stores,
      [
        { name: "vote-suggestion", args: { suggestion: other.id, vote: "for" } },
        { name: "supply", args: { id: stores.vendorId, event: stores.gala } },
      ],
      helper,
    );
    expect(voting.port).toEqual(voting.memory);
    expect(voting.port).toEqual({ refused: expect.stringContaining("declined it") });
    // The rest of the gesture, alone, is made there as here.
    const rest = allOnBoth(stores, [{ name: "note-event", args: { id: stores.gala, note: "Bring chairs" } }], helper);
    expect(rest.port).toEqual(rest.memory);
    expect(rest.port).toHaveProperty("ops");
  });

  it("holds a proposal's own calls to what a person declined, wherever in the gesture it is, as the memory store does", () => {
    const stores = planted();
    stores.act("note-event", { id: stores.gala, note: "Bring chairs" }, helper);
    const made = stores.memory.log.all().at(-1)!;
    const undone = stores.answer(
      () => stores.memory.undo(made.batch, { author: mo }),
      () => stores.port.undo(made.batch, { author: mo }),
    );
    expect(undone.port).toEqual(undone.memory);
    const proposed = allOnBoth(
      stores,
      [
        { name: "add-event", args: { label: "Picnic", shared: true } },
        { name: "propose-changes", args: { calls: [{ name: "note-event", args: { id: stores.gala, note: "Bring chairs" } }] } },
      ],
      helper,
    );
    expect(proposed.port).toEqual(proposed.memory);
    expect(proposed.port).toHaveProperty("refused");
    // A proposal held in a proposal, the same.
    const held = allOnBoth(stores, [{ name: "propose-changes", args: { calls: [{ name: "propose-changes", args: { calls: [{ name: "note-event", args: { id: stores.gala, note: "Bring chairs" } }] } }] } }], helper);
    expect(held.port).toEqual(held.memory);
    expect(held.port).toHaveProperty("refused");
  });
});
