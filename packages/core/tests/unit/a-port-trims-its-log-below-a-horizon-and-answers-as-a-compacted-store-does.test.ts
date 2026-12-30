import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createSchema, defineMutation, defineNode, nodeRef, Store, z, type AnySchema, type Author, type Policy, type Principal } from "../../src/index.js";
import { declineSuggestion, suggest } from "../../src/tidying.js";
import { decodeKey, encodeNumber, EVERY_KEY, type Key } from "../../src/storage/key.js";
import { layout } from "../../src/storage/layouts.js";
import { memoryPort } from "../../src/storage/memory.js";
import { formatKey, type StoragePort, type Write } from "../../src/storage/port.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import { trimLog } from "../../src/storage/trim.js";
import { acceptSuggestion } from "../../src/storage/suggestions.js";
import { portWindows } from "../../src/storage/windows.js";

/*
 * THE PORT'S LOG TRIMMED BELOW A HORIZON (Graview HQ
 * feature:f-port-log-horizon). One history is handed to two ports, and one
 * of them trimmed: the trimmed one begins its log where a memory store
 * compacted at the same seq begins its own, says so with each page, refuses
 * an undo behind it in the same words, and answers every seat, every act and
 * every suggestion above it as the untrimmed one does — what a person
 * declined behind the horizon included. Through the memory port and the
 * SQLite port alike, in steps that can stop and go on.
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
const mutations = [addVendor, addEvent, supply, unsupply, note];
const policy: Policy = {
  roles: ["keeper", "member", "reader", "helper", "maker"],
  grants: [
    { roles: ["member"], mutations: ["supply", "unsupply", "note-event"] },
    { roles: ["helper"], mutations: "*" },
    { roles: ["maker"], mutations: ["add-event", "note-event"] },
    { roles: ["keeper"], mutations: "*" },
  ],
  sees: [
    { roles: ["member", "reader"], kinds: ["vendor", "event"], where: { field: "shared", is: [true] } },
    { roles: ["keeper", "helper"], kinds: ["vendor", "event"] },
    { roles: ["maker"], kinds: ["event"], own: true },
  ],
};

const actor: Author = { kind: "system", id: "tidying", name: "Graview, tidying", automated: true, tidying: true };
const kay: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const mo: Principal = { kind: "human", id: "user:mo", name: "Mo", roles: ["member"] };
const ria: Principal = { kind: "human", id: "user:ria", name: "Ria", roles: ["reader"] };
const may: Principal = { kind: "human", id: "user:may", name: "May", roles: ["maker"] };
const helper: Principal = { kind: "agent", id: "agent:helper", name: "Helper", roles: ["helper"], automated: true };
const SEATS = [kay, mo, ria, may, helper];

const NOW = "2026-12-26T09:00:00.000Z";
/** Core's undo horizon three ops back from the head, by none of its days: the trim may go no further. */
const UNDO_HORIZON = { keepOps: 3, keepDays: 0 };
const strip = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

/** A history on a memory store: a suggestion a person declined, a link a person broke, a suggestion still waiting, a seat's own records, and filler, then a few changes after. */
function history() {
  let n = 0;
  let batches = 0;
  const counters = { ids: () => `op${++n}`, batchIds: (kind: "batch" | "undo") => `${kind}:${++batches}` };
  const memory = new Store<AnySchema>({ schema, mutations: mutations as never, policy, now: () => NOW, ...counters });
  const act = (name: string, args: Record<string, unknown>, author: Principal) => memory.apply({ name, args } as never, { author });
  act("add-vendor", { label: "Quill", shared: true }, kay);
  act("add-event", { label: "Gala", shared: true }, kay);
  act("add-event", { label: "Picnic", shared: true }, kay);
  act("add-event", { label: "Board dinner", shared: false }, kay);
  act("add-event", { label: "May's tea", shared: false }, may);
  const id = (label: string) => memory.graph.allNodes().find((node) => node.label === label)!.id;
  const [quill, gala, picnic, dinner, tea] = ["Quill", "Gala", "Picnic", "Board dinner", "May's tea"].map(id) as [string, string, string, string, string];
  // Declined by a person: the app's own actor may not make it again.
  const declined = suggest(memory, [{ name: "supply", args: { id: quill, event: gala } }], { author: actor, lineage: { basis: "They worked together last spring", confidence: 0.6 } })!;
  declineSuggestion(memory, declined.id, { author: kay });
  // A link a person made and broke: an agent may not make it again.
  act("supply", { id: quill, event: picnic }, mo);
  act("unsupply", { id: quill, event: picnic }, mo);
  // Still waiting.
  const waiting = suggest(memory, [{ name: "supply", args: { id: quill, event: dinner } }], { author: actor, lineage: { basis: "Same caterer", confidence: 0.5 } })!;
  const early = act("note-event", { id: tea, note: "Darjeeling" }, may).batch;
  for (let at = 0; at < 10; at++) act("add-event", { label: `Event ${at}`, shared: at % 2 === 0 }, kay);
  // One gesture of three ops.
  const gesture = memory.applyAll([0, 1, 2].map((at) => ({ name: "add-event", args: { label: `Tent ${at}`, shared: true } })) as never, { author: kay }).batch;
  for (let at = 10; at < 30; at++) act("add-event", { label: `Event ${at}`, shared: at % 2 === 0 }, kay);
  const before = memory.log.length;
  act("note-event", { id: gala, note: "Bring chairs" }, kay);
  act("note-event", { id: tea, note: "Assam" }, may);
  const last = act("note-event", { id: picnic, note: "Rain plan" }, mo).batch;
  return { memory, ops: memory.log.all(), counters: { n, batches }, quill, gala, picnic, dinner, tea, declined, waiting, early, last, before, gesture };
}

type Made = ReturnType<typeof history>;

/** A port handed the history as it was, drawing its ids after the memory store's. */
function portOf(make: () => StoragePort, made: Made, wrap: (port: StoragePort) => StoragePort = (port) => port): { readonly store: PortStore<AnySchema>; readonly port: StoragePort } {
  const port = make();
  let n = made.counters.n;
  let batches = made.counters.batches;
  const store = openPortStore<AnySchema>({ port: wrap(port), app: { schema, mutations: mutations as never, policy }, now: () => NOW, undoHorizon: UNDO_HORIZON, ids: () => `op${++n}`, batchIds: (kind) => `${kind}:${++batches}` });
  store.commitOps(made.ops);
  return { store, port };
}

/** Every key and value the port holds, as text. */
const everything = (port: StoragePort): string[] => [...port.scan({ ...EVERY_KEY, limit: Number.MAX_SAFE_INTEGER })].map(([key, value]) => `${Buffer.from(key).toString("hex")}=${Buffer.from(value).toString("hex")}`);

/** What a seat is served of the app: each kind's list and count. */
const seen = (store: PortStore<AnySchema>, seat: Principal) =>
  strip(["vendor", "event"].map((kind) => ({ list: store.listPage(seat, { kind, limit: 100 }).items, count: store.countSeen(seat, kind).count })));

const answered = (result: ReturnType<PortStore<AnySchema>["apply"]>) => strip(result.ok ? { ops: result.ops } : { refused: result.error.message });

/** A port that records each batch's writes, and refuses the batches `failing` names by their count. */
function recorded(port: StoragePort, failing: ReadonlySet<number> = new Set()): { readonly port: StoragePort; readonly batches: Write[][] } {
  const batches: Write[][] = [];
  return {
    batches,
    port: {
      get: (keys) => port.get(keys),
      scan: (range) => port.scan(range),
      formats: () => port.formats(),
      batch(writes, expect) {
        batches.push([...writes]);
        if (failing.has(batches.length)) throw new Error("The disk is full.");
        port.batch(writes, expect);
      },
    },
  };
}

/** How many ops of the log a batch's writes take out. */
const logDeleted = (writes: readonly Write[]): number =>
  writes.reduce((sum, write) => {
    if (!("deleteRange" in write)) return sum;
    // Only the log's: a range of another index may end past every key it writes (the moments a trim takes with the log).
    const from = decodeKey(write.deleteRange.from);
    if (from[0] !== "log") return sum;
    return sum + ((decodeKey(write.deleteRange.to)[1] as number) - (from[1] as number));
  }, 0);

const PORTS: readonly [string, () => StoragePort][] = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
];

describe.each(PORTS)("a log trimmed below a horizon, through %s", (_name, make) => {
  it("begins where a memory store compacted at the same seq begins, and says it with each page", () => {
    const made = history();
    const { store } = portOf(make, made);
    expect(store.horizon).toBe(0);
    expect(store.logPage({ reason: "test", from: 0, limit: 5 }).horizon).toBe(0);
    const trimmed = trimLog(store, { below: made.before, archived: made.before });
    expect(trimmed).toMatchObject({ horizon: made.before, to: made.before, heldBy: "asked", done: true });
    expect(store.horizon).toBe(made.before);
    made.memory.compact(made.memory.checkpoint({ seq: made.before })!);
    expect(made.memory.log.horizon).toBe(made.before);
    const page = store.logPage({ reason: "test", from: 0, limit: 100 });
    expect(page.horizon).toBe(made.before);
    expect(strip(page.items)).toEqual(strip(made.memory.log.opsFrom(0)));
    expect(store.limitsUsage().tailOps).toBe(made.memory.log.length - made.memory.log.horizon);
  });

  it("goes no further than the archive, a pin or core's undo horizon, nor into a gesture, and says what held it", () => {
    const made = history();
    const head = made.ops.length;
    expect(trimLog(portOf(make, made).store, { below: head, archived: 12 })).toMatchObject({ horizon: 12, heldBy: "archived" });
    expect(trimLog(portOf(make, made).store, { below: head, archived: head, pins: [20, 9] })).toMatchObject({ horizon: 9, heldBy: "pin" });
    expect(trimLog(portOf(make, made).store, { below: head, archived: head })).toMatchObject({ horizon: head - UNDO_HORIZON.keepOps, heldBy: "undo" });
    // A suggestion's decline is one gesture of two ops: a trim between them stops before both.
    const decline = made.ops.filter((op) => op.batch === made.ops.find((one) => one.undoes === made.declined.id)!.batch);
    if (decline.length > 1) expect(trimLog(portOf(make, made).store, { below: decline[1]!.seq, archived: head }).horizon).toBe(decline[0]!.seq);
    expect(() => trimLog(portOf(make, made).store, { below: -1, archived: head })).toThrow(/whole number/);
  });

  it("refuses an undo behind the horizon in the words a compacted store uses, and takes back one after it alike", () => {
    const made = history();
    const trimmed = portOf(make, made).store;
    const whole = portOf(make, made).store;
    const before = answered(whole.undo(made.early, { author: may }));
    trimLog(trimmed, { below: made.before, archived: made.before });
    expect(answered(trimmed.undo(made.early, { author: may }))).toEqual(before);
    expect(JSON.stringify(before)).toContain(`undo horizon at op ${made.ops.length - UNDO_HORIZON.keepOps}`);
    made.memory.compact(made.memory.checkpoint({ seq: made.ops.length - UNDO_HORIZON.keepOps })!);
    let memory: unknown;
    try {
      memory = made.memory.undo(made.early, { author: may });
    } catch (error) {
      memory = { refused: (error as Error).message };
    }
    expect(before).toEqual(strip(memory));
    const after = answered(trimmed.undo(made.last, { author: mo }));
    expect(after).toEqual(answered(whole.undo(made.last, { author: mo })));
    expect(after).toHaveProperty("ops");
  });

  it("keeps in place every op a suggestion or a decline is read by, and judges them as the untrimmed port does", () => {
    const made = history();
    const trimmed = portOf(make, made);
    const whole = portOf(make, made).store;
    const result = trimLog(trimmed.store, { below: made.before, archived: made.before });
    expect(result.kept).toBeGreaterThan(0);
    // What the app's own actor and an agent are held to: the suggestion a person declined, and the link a person broke, both behind the horizon.
    for (const [name, args, author] of [
      ["supply", { id: made.quill, event: made.gala }, actor as Principal],
      ["supply", { id: made.quill, event: made.gala }, helper],
      ["supply", { id: made.quill, event: made.picnic }, helper],
    ] as const) {
      const was = answered(whole.apply({ name, args }, { author }));
      expect(was).toEqual({ refused: expect.stringContaining("declined it") });
      expect(answered(trimmed.store.apply({ name, args }, { author }))).toEqual(was);
    }
    // The suggestion still waiting, made behind the horizon, is accepted alike.
    const accepted = answered(acceptSuggestion(trimmed.store, made.waiting.id, { author: kay }));
    expect(accepted).toEqual(answered(acceptSuggestion(whole, made.waiting.id, { author: kay })));
    expect(accepted).toHaveProperty("ops");
    // Nothing of what S names was let go; the rest behind the horizon was.
    const left = [...trimmed.port.scan({ ...layout.log.between(0, made.before), limit: Number.MAX_SAFE_INTEGER })].map(([key]) => decodeKey(key)[1] as number);
    const pinned = [...trimmed.port.scan({ ...layout.S.pinnedBetween(0, made.before), limit: Number.MAX_SAFE_INTEGER })].map(([key]) => decodeKey(key)[1] as number);
    expect(left).toEqual(pinned);
    expect(left.length).toBeLessThan(made.before / 2);
  });

  it("serves each seat, a restricted one included, what it was served before for everything after the horizon", () => {
    const made = history();
    const { store } = portOf(make, made);
    const was = SEATS.map((seat) => seen(store, seat));
    const nodes = made.memory.graph.allNodes().map((node) => node.id);
    const served = (seat: Principal) => strip(nodes.map((id) => (store.node(id) ? store.served(seat, store.node(id)!, store.recordOf(id)?.wrote) ?? null : null)));
    const wasServed = SEATS.map(served);
    const wasMade = nodes.map((id) => store.makerOf(id));
    trimLog(store, { below: made.before, archived: made.before });
    expect(SEATS.map((seat) => seen(store, seat))).toEqual(was);
    expect(SEATS.map(served)).toEqual(wasServed);
    expect(nodes.map((id) => store.makerOf(id))).toEqual(wasMade);
    // The maker still sees only her own events, by who made them; the member none that are not shared.
    const mine = (seen(store, may) as { list: { label: string }[] }[])[1]!.list.map((node) => node.label);
    expect(mine).toEqual(["May's tea"]);
    expect(JSON.stringify(seen(store, mo))).not.toContain("Board dinner");
  });

  it("serves a catch-up from behind the horizon every record it held again, and one from after it as before", () => {
    const made = history();
    const trimmed = portOf(make, made).store;
    const whole = portOf(make, made).store;
    trimLog(trimmed, { below: made.before, archived: made.before });
    const ask = { kind: "event", limit: 100 };
    const held = whole.listPage(mo, ask).items.map((node) => node.id);
    const from = (store: PortStore<AnySchema>, seq: number) => strip(portWindows(store).catchUp(mo, ask, { from: seq, held }));
    expect(from(trimmed, made.before)).toEqual(from(whole, made.before));
    const behind = portWindows(trimmed).catchUp(mo, ask, { from: 2, held });
    expect(behind.changed.map((node) => node.id).sort()).toEqual([...held].sort());
    expect(behind.left).toEqual([]);
  });

  it("deletes in steps of the size asked, each its own batch, and goes on from where a call stopped", () => {
    const made = history();
    const once = portOf(make, made);
    trimLog(once.store, { below: made.before, archived: made.before });
    const stepped = recorded(make(), new Set([4]));
    const store = portOf(() => stepped.port, made).store;
    const first = trimLog(store, { below: made.before, archived: made.before, step: 4, steps: 2 });
    expect(first.done).toBe(false);
    expect(first.horizon).toBeLessThanOrEqual(8);
    expect(() => trimLog(store, { below: made.before, archived: made.before, step: 4 })).toThrow(/disk is full/);
    const last = trimLog(store, { below: made.before, archived: made.before, step: 4 });
    expect(last).toMatchObject({ horizon: made.before, done: true });
    const trims = stepped.batches.filter((writes) => logDeleted(writes) > 0);
    expect(trims.length).toBeGreaterThan(made.before / 8);
    for (const writes of trims) expect(logDeleted(writes)).toBeLessThanOrEqual(4);
    expect(everything(stepped.port)).toEqual(everything(once.port));
  });

  it("starts no step past its wall-time budget, and the next call goes on from the seq kept in the port's meta", () => {
    const made = history();
    const { store, port } = portOf(make, made);
    const first = trimLog(store, { below: made.before, archived: made.before, step: 5, budgetMs: 0 });
    expect(first.done).toBe(false);
    expect(first.horizon).toBeLessThanOrEqual(5);
    // Where the log begins is the port's to say, read by a store opened on it afresh.
    expect(openPortStore<AnySchema>({ port, app: { schema, mutations: mutations as never, policy } }).horizon).toBe(first.horizon);
    expect(trimLog(store, { below: made.before, archived: made.before, step: 5, steps: 100 })).toMatchObject({ horizon: made.before, done: true });
  });

  it("pins what a port written before S kept its seqs apart names, in steps, before it trims", () => {
    const made = history();
    const once = portOf(make, made);
    trimLog(once.store, { below: made.before, archived: made.before });
    const old = portOf(make, made);
    // As a port written before S's format 2: no seq kept apart, and S in format 1.
    const pins: Key[] = [...old.port.scan({ ...layout.S.pinnedBetween(0, Number.MAX_SAFE_INTEGER), limit: Number.MAX_SAFE_INTEGER })].map(([key]) => key);
    expect(pins.length).toBeGreaterThan(0);
    old.port.batch([...pins.map((key) => ({ delete: key })), { put: formatKey("S"), value: encodeNumber(1) }]);
    const reopened = openPortStore<AnySchema>({ port: old.port, app: { schema, mutations: mutations as never, policy }, now: () => NOW, undoHorizon: UNDO_HORIZON });
    expect(trimLog(reopened, { below: made.before, archived: made.before, step: 2, steps: 1_000 })).toMatchObject({ horizon: made.before, done: true });
    expect(reopened.formats().S).toBe(2);
    expect(everything(old.port)).toEqual(everything(once.port));
  });

  it("refuses a port that keeps no suggestions by key, and deletes nothing of it", () => {
    const made = history();
    const { store, port } = portOf(make, made);
    port.batch([{ delete: formatKey("S") }]);
    const was = everything(port);
    expect(() => trimLog(store, { below: made.before, archived: made.before })).toThrow(/kept no suggestions by key/);
    expect(everything(port)).toEqual(was);
  });

  it("is said to every store open on the port, which pages and undoes from where the log now begins", () => {
    const made = history();
    const { store, port } = portOf(make, made);
    const other = openPortStore<AnySchema>({ port, app: { schema, mutations: mutations as never, policy }, now: () => NOW, undoHorizon: UNDO_HORIZON });
    const before = answered(other.undo(made.early, { author: may }));
    trimLog(store, { below: made.before, archived: made.before });
    expect(other.horizon).toBe(made.before);
    expect(other.logPage({ reason: "test", from: 0, limit: 100 }).items[0]!.seq).toBe(made.before);
    expect(answered(other.undo(made.early, { author: may }))).toEqual(before);
  });

  it("ends each step where a gesture begins, so the log never begins inside one while the trim goes on", () => {
    const made = history();
    const { store } = portOf(make, made);
    const gesture = made.ops.filter((op) => op.batch === made.gesture);
    expect(gesture).toHaveLength(3);
    // Pinned, and the first op gone, so the next step begins at seq 1.
    expect(trimLog(store, { below: 1, archived: 1, steps: 100 }).horizon).toBe(1);
    // A step that would stop inside the gesture stops before it, and the next takes the gesture whole.
    const step = gesture[1]!.seq - 1;
    expect(trimLog(store, { below: made.before, archived: made.before, step, steps: 1 }).horizon).toBe(gesture[0]!.seq);
    expect(trimLog(store, { below: made.before, archived: made.before, step, steps: 1 }).horizon).toBeGreaterThan(gesture[2]!.seq);
  });

  it("takes a gesture longer than a step whole in its step, so the log never begins inside one", () => {
    const made = history();
    const { store } = portOf(make, made);
    const gesture = made.ops.filter((op) => op.batch === made.gesture);
    expect(trimLog(store, { below: gesture[0]!.seq, archived: gesture[0]!.seq, steps: 100 }).horizon).toBe(gesture[0]!.seq);
    expect(trimLog(store, { below: made.before, archived: made.before, step: 1, steps: 1 }).horizon).toBe(gesture[2]!.seq + 1);
  });

  it("takes nothing of a gesture longer than a step where an op of it is kept for its days, as a checkpoint keeps it", () => {
    let n = 0;
    let batches = 0;
    const clock = { at: Date.parse("2026-12-20T09:00:00.000Z") };
    const now = () => new Date(clock.at).toISOString();
    const memory = new Store<AnySchema>({ schema, mutations: mutations as never, policy, now, ids: () => `op${++n}`, batchIds: (kind) => `${kind}:${++batches}` });
    for (let at = 0; at < 3; at++) memory.apply({ name: "add-event", args: { label: `Old ${at}`, shared: true } } as never, { author: kay });
    const gesture = memory.applyAll(Array.from({ length: 7 }, (_, at) => ({ name: "add-event", args: { label: `Tent ${at}`, shared: true } })) as never, { author: kay }).batch;
    for (let at = 0; at < 5; at++) memory.apply({ name: "add-event", args: { label: `New ${at}`, shared: true } } as never, { author: kay });
    // The first three ops and the first three of the gesture were made a hundred days back; the rest of the gesture since.
    const old = new Date(clock.at - 100 * 86_400_000).toISOString();
    const ops = memory.log.all().map((op) => (op.seq < 6 ? { ...op, at: old } : op));
    const keep = { keepOps: 0, keepDays: 10 };
    const seq = new Store<AnySchema>({ schema, mutations: mutations as never, policy, now, log: ops } as never).checkpoint({ ...keep, now: now() })!.seq;
    expect(seq).toBe(3);
    const drawn = () => {
      let [m, b] = [n, batches];
      return { ids: () => `op${++m}`, batchIds: (kind: "batch" | "undo") => `${kind}:${++b}` };
    };
    const portWith = () => {
      const store = openPortStore<AnySchema>({ port: make(), app: { schema, mutations: mutations as never, policy }, now, undoHorizon: keep, ...drawn() });
      store.commitOps(ops);
      return store;
    };
    const before = answered(portWith().undo(gesture, { author: kay }));
    expect(before).toHaveProperty("ops");
    const trimmed = portWith();
    expect(trimLog(trimmed, { below: 15, archived: 15, step: 2, steps: 100 })).toMatchObject({ horizon: seq, heldBy: "undo", done: true });
    expect(answered(trimmed.undo(gesture, { author: kay }))).toEqual(before);
  });

  it("keeps an op S names behind the horizon as a store holding it there is handed it, and takes the rest of its bytes off the log's", () => {
    const made = history();
    const trimmed = portOf(make, made);
    const was = trimmed.store.limitsUsage().tailBytes;
    trimLog(trimmed.store, { below: made.before, archived: made.before, steps: 100 });
    const left = [...trimmed.port.scan({ ...layout.log.between(0, made.before), limit: Number.MAX_SAFE_INTEGER })].map(([, value]) => JSON.parse(Buffer.from(value).toString()) as { inverse?: unknown; suggests?: unknown; primitives: { op: string }[] }).filter((op) => op.suggests === undefined);
    expect(left.length).toBeGreaterThan(0);
    for (const op of left) {
      expect(op.inverse).toBeUndefined();
      expect(op.primitives.every((primitive) => primitive.op === "add-edge" || primitive.op === "remove-edge")).toBe(true);
    }
    const bytes = [...trimmed.port.scan({ ...layout.log.all(), limit: Number.MAX_SAFE_INTEGER })].reduce((sum, [, value]) => sum + value.length, 0);
    expect(trimmed.store.limitsUsage().tailBytes).toBe(bytes);
    expect(bytes).toBeLessThan(was);
  });

  it("goes no further for undo than a memory store's checkpoint by its days and its ops, read without paging the log back", () => {
    let n = 0;
    let batches = 0;
    const clock = { at: Date.parse("2026-11-01T09:00:00.000Z") };
    const now = () => new Date(clock.at).toISOString();
    const memory = new Store<AnySchema>({ schema, mutations: mutations as never, policy, now, ids: () => `op${++n}`, batchIds: (kind) => `${kind}:${++batches}` });
    for (let at = 0; at < 40; at++) {
      memory.apply({ name: "add-event", args: { label: `Day ${at}`, shared: true } } as never, { author: kay });
      clock.at += 86_400_000;
    }
    const keep = { keepOps: 5, keepDays: 10 };
    const seq = memory.checkpoint(keep)!.seq;
    const port = make();
    const store = openPortStore<AnySchema>({ port, app: { schema, mutations: mutations as never, policy }, now, undoHorizon: keep });
    store.commitOps(memory.log.all());
    let pages = 0;
    const counted = openPortStore<AnySchema>({ port: { ...port, get: (keys) => port.get(keys), formats: () => port.formats(), batch: (writes, expect) => port.batch(writes, expect), scan: (range) => (decodeKey(range.from)[0] === "log" && range.reverse && pages++, port.scan(range)) }, app: { schema, mutations: mutations as never, policy }, now, undoHorizon: keep });
    expect(trimLog(counted, { below: 40, archived: 40, steps: 100 })).toMatchObject({ horizon: seq, heldBy: "undo" });
    expect(pages).toBe(0);
  });

  it("never passes what an undo reaches, nor the horizon a memory store's checkpoint finds, where the times of the log go back", () => {
    let n = 0;
    let batches = 0;
    const clock = { at: Date.parse("2026-12-20T09:00:00.000Z") };
    const now = () => new Date(clock.at).toISOString();
    const memory = new Store<AnySchema>({ schema, mutations: mutations as never, policy, now, ids: () => `op${++n}`, batchIds: (kind) => `${kind}:${++batches}` });
    for (let at = 0; at < 20; at++) memory.apply({ name: "add-event", args: { label: `Day ${at}`, shared: true } } as never, { author: kay });
    // Four ops made under a clock that stood a hundred days back: the first three, and one among the rest.
    const old = new Date(clock.at - 100 * 86_400_000).toISOString();
    const ops = memory.log.all().map((op) => ([0, 1, 2, 11].includes(op.seq) ? { ...op, at: old } : op));
    const keep = { keepOps: 0, keepDays: 10 };
    const drawn = () => {
      let [m, b] = [n, batches];
      return { ids: () => `op${++m}`, batchIds: (kind: "batch" | "undo") => `${kind}:${++b}` };
    };
    const store = openPortStore<AnySchema>({ port: make(), app: { schema, mutations: mutations as never, policy }, now, undoHorizon: keep, ...drawn() });
    store.commitOps(ops);
    const whole = new Store<AnySchema>({ schema, mutations: mutations as never, policy, now, log: ops } as never);
    const seq = whole.checkpoint({ ...keep, now: now() })!.seq;
    expect(seq).toBe(3);
    const batch = ops[5]!.batch;
    const before = answered(store.undo(batch, { author: kay }));
    expect(before).toHaveProperty("ops");
    // A port with the same history, trimmed, takes the same undo.
    const other = openPortStore<AnySchema>({ port: make(), app: { schema, mutations: mutations as never, policy }, now, undoHorizon: keep, ...drawn() });
    other.commitOps(ops);
    expect(trimLog(other, { below: 20, archived: 20, steps: 100 })).toMatchObject({ horizon: seq, heldBy: "undo", done: true });
    expect(trimLog(other, { below: 20, archived: 20, steps: 100 })).toMatchObject({ horizon: seq, done: true, deleted: 0 });
    expect(answered(other.undo(batch, { author: kay }))).toEqual(before);
  });

  it("does nothing where the log already begins at the horizon asked, or is empty", () => {
    const made = history();
    const { store } = portOf(make, made);
    trimLog(store, { below: 10, archived: 10 });
    expect(trimLog(store, { below: 6, archived: 10 })).toMatchObject({ horizon: 10, done: true, deleted: 0 });
    const empty = openPortStore<AnySchema>({ port: make(), app: { schema, mutations: mutations as never, policy } });
    expect(trimLog(empty, { below: 5, archived: 5 })).toMatchObject({ horizon: 0, done: true, deleted: 0 });
  });
});
