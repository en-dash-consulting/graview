import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createSchema, defineMutation, defineNode, nodeRef, Store, z, type AnySchema, type Author, type Epoch, type Policy, type Principal } from "../../src/index.js";
import { acceptSuggestion, declineSuggestion, stopSuggesting, suggest } from "../../src/tidying.js";
import { decodeKey, EVERY_KEY } from "../../src/storage/key.js";
import { memoryPort } from "../../src/storage/memory.js";
import type { StoragePort, Write } from "../../src/storage/port.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import type { CheckpointFilled } from "../../src/storage/from-checkpoint.js";
import { comparePortShapes, portShapeOf } from "../../src/storage/port-shape.js";
import { trimLog } from "../../src/storage/trim.js";
import { keepsSnapshotOrder } from "../../src/storage/snapshot-hash.js";
import { checkpointGaps, fillFromCheckpoint } from "../../src/storage/fill.js";
import { portWindows } from "../../src/storage/windows.js";

/*
 * A PORT FILLED FROM A CHECKPOINT AND THE OPS AFTER IT (Graview HQ
 * feature:f-port-opens-from-checkpoint). Over seeded worlds — records made,
 * noted, linked and unlinked, set aside and brought back, taken out;
 * suggestions made, declined and accepted; a maker who sees only her own —
 * a memory store is compacted at a seq drawn from the seed, and a fresh port
 * is filled from that checkpoint and the ops after it. It holds what a port
 * that replayed the whole log and was trimmed at the same seq holds, range by
 * range, and answers every seat, every refusal and every decline as the
 * compacted memory store does. A fill stopped part way goes on to the same
 * bytes. A checkpoint that does not keep everything is refused, or, where
 * the host says so, filled to know no more than it keeps.
 */

const vendor = defineNode("vendor", { fields: z.object({ label: z.string().min(1), shared: z.boolean() }), edges: { supplies: { to: ["event"], description: "the events it supplies" } }, plural: "Vendors" });
const event = defineNode("event", { fields: z.object({ label: z.string().min(1), shared: z.boolean(), note: z.string().optional(), host: z.string().optional() }), plural: "Events" });
const person = defineNode("person", { people: true, fields: z.object({ label: z.string().min(1) }), plural: "People" } as never);
const schema = createSchema([vendor, event, person]);
const make = (name: string, kind: string) =>
  defineMutation(name, {
    title: `Add a ${kind}`,
    creates: [kind],
    input: z.object({ label: z.string().min(1), shared: z.boolean() }),
    apply(ctx, args) {
      ctx.addNode({ id: ctx.freshId(args.label, kind), kind, label: args.label, shared: args.shared } as never);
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
const hostedBy = defineMutation("host-event", {
  title: "Say which vendor hosts an event",
  subject: { kinds: ["event"], arg: "id" },
  writes: ["host"],
  input: z.object({ id: nodeRef(["event"]), host: nodeRef(["vendor"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { host: args.host } as never);
  },
});
const drop = defineMutation("drop-event", {
  title: "Take an event out",
  subject: { kinds: ["event"], arg: "id" },
  input: z.object({ id: nodeRef(["event"]) }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});
const mutations = [make("add-vendor", "vendor"), make("add-event", "event"), supply, unsupply, note, hostedBy, drop];
const policy: Policy = {
  roles: ["keeper", "member", "reader", "helper", "maker"],
  grants: [
    { roles: ["member"], mutations: ["supply", "unsupply", "note-event"] },
    { roles: ["helper"], mutations: "*" },
    { roles: ["maker"], mutations: ["add-event", "note-event", "host-event"] },
    { roles: ["keeper"], mutations: "*" },
  ],
  sees: [
    { roles: ["member", "reader"], kinds: ["vendor", "event"], where: { field: "shared", is: [true] } },
    { roles: ["keeper", "helper"], kinds: ["vendor", "event", "person"] },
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
const KINDS = ["vendor", "event", "person"];

const NOW = "2026-12-26T09:00:00.000Z";
/** No undo horizon of core's own: the trim goes to the seq asked. */
const UNDO_HORIZON = { keepOps: 0, keepDays: 0 };
const strip = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

/** A small generator a seed draws the same from each time. */
function drawer(seed: number) {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!, below: (n: number) => Math.floor(next() * n) };
}

type Counters = { n: number; batches: number };

/** A world drawn from a seed, on a memory store: what each seat did, the suggestions the app's own actor made and what people said to them, and a checkpoint at a seq drawn from the seed. */
function world(seed: number) {
  const draw = drawer(seed);
  const counters: Counters = { n: 0, batches: 0 };
  const memory = new Store<AnySchema>({ schema, mutations: mutations as never, policy, now: () => NOW, ids: () => `op${++counters.n}`, batchIds: (kind) => `${kind}:${++counters.batches}` });
  const act = (name: string, args: Record<string, unknown>, author: Principal) => {
    try {
      return memory.apply({ name, args } as never, { author });
    } catch {
      return undefined;
    }
  };
  // Each seat bound to a person, the maker's and the member's by the system.
  memory.applyPrimitives(
    [
      { op: "add-node", node: { id: "person:kay", kind: "person", label: "Kay", $seat: kay.id } },
      { op: "add-node", node: { id: "person:may", kind: "person", label: "May", $seat: may.id } },
    ] as never,
    { author: { kind: "system" } as never },
  );
  act("add-vendor", { label: "Quill", shared: true }, kay);
  act("add-event", { label: "Gala", shared: true }, kay);
  act("add-event", { label: "May's tea", shared: false }, may);
  const ids = (kind: string) => memory.graph.allNodes().filter((node) => node.kind === kind).map((node) => node.id);
  const declined: { readonly id: string; readonly event: string }[] = [];
  const waiting: string[] = [];
  for (let at = 0; at < 70; at++) {
    const vendors = ids("vendor");
    const events = ids("event");
    const roll = draw.below(16);
    if (roll < 2) act("add-vendor", { label: `Vendor ${at}`, shared: draw.next() < 0.5 }, kay);
    else if (roll < 4) act("add-event", { label: `Event ${at}`, shared: draw.next() < 0.5 }, draw.pick([kay, may]));
    else if (roll < 6 && vendors.length && events.length) act("supply", { id: draw.pick(vendors), event: draw.pick(events) }, draw.pick([kay, mo]));
    else if (roll < 7 && vendors.length && events.length) act("unsupply", { id: draw.pick(vendors), event: draw.pick(events) }, draw.pick([kay, mo]));
    else if (roll < 8 && events.length) act("note-event", { id: draw.pick(events), note: `Note ${at}` }, draw.pick([kay, may, mo]));
    else if (roll < 9 && events.length && vendors.length) act("host-event", { id: draw.pick(events), host: draw.pick(vendors) }, draw.pick([kay, may]));
    else if (roll < 10 && events.length > 2) act("drop-event", { id: draw.pick(events) }, kay);
    else if (roll < 11 && events.length) act("archive-event", { id: draw.pick(events) }, kay);
    else if (roll < 12) {
      const aside = memory.graph.allNodes().filter((node) => node.kind === "event" && (node as Record<string, unknown>)["$archived"] !== undefined);
      if (aside.length) act("unarchive-event", { id: draw.pick(aside).id }, kay);
    } else if (roll < 15 && vendors.length && events.length) {
      const [id, target] = [draw.pick(vendors), draw.pick(events)];
      let made: { readonly id: string } | undefined;
      try {
        made = suggest(memory, [{ name: "supply", args: { id, event: target } }], { author: actor, lineage: { basis: `Seen together ${at}`, confidence: 0.5 } });
      } catch {
        made = undefined;
      }
      if (!made) continue;
      const answer = draw.below(3);
      try {
        if (answer === 0) {
          declineSuggestion(memory, made.id, { author: kay });
          declined.push({ id, event: target });
        } else if (answer === 1) acceptSuggestion(memory, made.id, { author: kay });
        else waiting.push(made.id);
      } catch {
        // A suggestion its records no longer allow is left waiting.
      }
    } else if (vendors.length && events.length) {
      // A person breaking a link declines it.
      const [id, target] = [draw.pick(vendors), draw.pick(events)];
      if (act("supply", { id, event: target }, mo) && act("unsupply", { id, event: target }, mo)) declined.push({ id, event: target });
    }
  }
  const ops = [...memory.log.all()];
  const asked = 4 + draw.below(Math.max(1, ops.length - 10));
  const checkpoint = memory.checkpoint({ seq: asked, keepOps: 0, keepDays: 0 } as never)!;
  return { memory, ops, counters: { ...counters }, checkpoint, declined, waiting };
}

type World = ReturnType<typeof world>;

const PORTS: readonly [string, () => StoragePort][] = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
];

/** A store over a port, drawing its ids after the world's. */
function storeOn(port: StoragePort, made: World): PortStore<AnySchema> {
  let { n, batches } = made.counters;
  return openPortStore<AnySchema>({ port, app: { schema, mutations: mutations as never, policy }, now: () => NOW, undoHorizon: UNDO_HORIZON, ids: () => `op${++n}`, batchIds: (kind) => `${kind}:${++batches}` });
}

/** A port that replayed the whole log, then was trimmed at the checkpoint's seq. */
function replayed(make: () => StoragePort, made: World) {
  const port = make();
  const store = storeOn(port, made);
  store.commitOps(made.ops);
  expect(trimLog(store, { below: made.checkpoint.seq, archived: made.checkpoint.seq, steps: 10_000 })).toMatchObject({ horizon: made.checkpoint.seq, done: true });
  return { port, store };
}

/** A port filled from the checkpoint in steps of `step` rows, then handed the ops after it a few at a time. */
function filled(make: () => StoragePort, made: World, step = 50, checkpoint: Epoch = made.checkpoint, extra: { readonly incomplete?: true } = {}) {
  const port = make();
  let store = storeOn(port, made);
  for (let calls = 0; ; calls++) {
    expect(calls).toBeLessThan(10_000);
    if (fillFromCheckpoint(store, { checkpoint, step, steps: 3, ...extra }).done) break;
  }
  store = storeOn(port, made);
  const tail = made.ops.filter((op) => op.seq >= checkpoint.seq);
  for (let at = 0; at < tail.length; at += 7) store.commitOps(tail.slice(at, at + 7));
  return { port, store };
}

/** Every key and value the port holds, as text. */
const everything = (port: StoragePort): string[] => [...port.scan({ ...EVERY_KEY, limit: Number.MAX_SAFE_INTEGER })].map(([key, value]) => `${Buffer.from(key).toString("hex")}=${Buffer.from(value).toString("hex")}`);

/** A key's parts as text. */
const partText = (part: unknown): unknown => (part instanceof Uint8Array ? `0x${Buffer.from(part).toString("hex")}` : part);

/** What each record and link of a port takes as its rank, read as its place in order: the same records and links in the same order are the same. */
function placesOf(port: StoragePort): { readonly record: (rank: string) => number; readonly link: (rank: string) => number } {
  const rows = [...port.scan({ ...EVERY_KEY, limit: Number.MAX_SAFE_INTEGER })];
  const records = new Set<string>();
  const links = new Set<string>();
  for (const [key, value] of rows) {
    const parts = decodeKey(key);
    if (parts[0] === "records") records.add((JSON.parse(Buffer.from(value).toString()) as { r: string }).r);
    if (parts[0] === "E") links.add(parts[4] as string);
  }
  const place = (set: Set<string>) => {
    const order = new Map([...set].sort().map((rank, at) => [rank, at]));
    return (rank: string) => order.get(rank) ?? -1;
  };
  return { record: place(records), link: place(links) };
}

/**
 * EACH KEY RANGE AS WHAT IT SAYS: a rank read as its place in order, a
 * record without the seq it last changed at and who wrote it (what the
 * archive alone holds of the ops behind the horizon), the app's totals
 * without its log's bytes. The families only the log behind the horizon
 * makes (the log, S, the counters of ranks, who wrote a record taken out,
 * the seq each kind last changed at) are left to the answers.
 */
function ranges(port: StoragePort): Record<string, string[]> {
  const places = placesOf(port);
  const out: Record<string, string[]> = {};
  // The log's moments (H) are the log's own: a port filled from a checkpoint keeps them from the first change after it, and the fingerprint's order whole from its checkpoint (`z-at`), where the replayed port keeps it from 0.
  const LEFT = new Set(["log", "S", "Sk", "Ss", "Sq", "Sd", "Sr", "Sn", "Sp", "H", "Hr", "Hl", "Hn", "Hs", "Hq", "Hx", "Hc", "Hk"]);
  const META_LEFT = new Set(["rank", "link", "wrote", "log-start", "checkpoint", "declined", "declined-id", "declined-lifted", "bound-before", "far", "head", "history-from", "history-at", "z-at"]);
  for (const [key, value] of port.scan({ ...EVERY_KEY, limit: Number.MAX_SAFE_INTEGER })) {
    const parts = decodeKey(key).map(partText) as unknown[];
    const family = parts[0] as string;
    if (LEFT.has(family)) continue;
    if (family === "meta" && META_LEFT.has(parts[1] as string)) continue;
    if (family === "N" && parts[1] === "changed") continue;
    let said: unknown = Buffer.from(value).toString("hex");
    const at = (index: number, place: (rank: string) => number) => (parts[index < 0 ? parts.length + index : index] = `#${place(parts[index < 0 ? parts.length + index : index] as string)}`);
    if (family === "K" || family === "Ka") at(2, places.record);
    else if (family === "C" || family === "Ca") at(3, places.record);
    else if (family === "F" || family === "Fa") at(-2, places.record);
    else if (family === "E") at(4, places.link);
    else if (family === "Ek") at(3, places.record);
    if (family === "records") {
      const { n, r } = JSON.parse(Buffer.from(value).toString()) as { n: unknown; r: string };
      said = { n, r: places.record(r) };
    } else if (family === "El") {
      const [rank, edge] = JSON.parse(Buffer.from(value).toString()) as [string, unknown];
      said = [places.link(rank), edge];
    } else if (family === "N" && parts[1] === "totals") {
      const view = new DataView(value.buffer, value.byteOffset, value.byteLength);
      said = { records: view.getFloat64(0), bytes: view.getFloat64(8) };
    } else if (family === "meta" && parts[1] === "format") said = value.length > 0 ? Buffer.from(value).toString("hex") : "";
    const group = family === "meta" ? `meta/${parts[1] as string}` : family;
    (out[group] ??= []).push(JSON.stringify([parts, said]));
  }
  return out;
}

/** What a seat is served of each kind through a port: its list and count. */
const seen = (store: PortStore<AnySchema>, seat: Principal) => strip(KINDS.map((kind) => ({ list: store.listPage(seat, { kind, limit: 500 }).items, count: store.countSeen(seat, kind).count })));

/** What a seat is served of each kind by the compacted memory store: the ids, in no order, and how many. */
const seenInMemory = (memory: Store<AnySchema>, seat: Principal) => KINDS.map((kind) => (memory.seenBy(seat).graph.nodesOfKind(kind as never) as unknown as { id: string }[]).map((node) => node.id).sort());

const answered = (result: ReturnType<PortStore<AnySchema>["apply"]>) => strip(result.ok ? { ops: result.ops } : { refused: result.error.message });

/** A port that records each batch's writes and refuses the batch `failing` counts to. */
function recorded(port: StoragePort, failing: number): { readonly port: StoragePort; readonly batches: Write[][] } {
  const batches: Write[][] = [];
  return {
    batches,
    port: {
      get: (keys) => port.get(keys),
      scan: (range) => port.scan(range),
      formats: () => port.formats(),
      batch(writes, expect) {
        batches.push([...writes]);
        if (batches.length === failing) throw new Error("The disk is full.");
        port.batch(writes, expect);
      },
    },
  };
}

const SEEDS = [1, 7, 23, 58, 101, 2026];

describe.each(PORTS)("a port filled from a checkpoint, through %s", (_name, make) => {
  it.each(SEEDS)("holds, range by range, what a port that replayed the whole log and was trimmed there holds (seed %i)", (seed) => {
    const made = world(seed);
    const whole = replayed(make, made);
    const fill = filled(make, made);
    expect(fill.store.head).toBe(whole.store.head);
    expect(fill.store.horizon).toBe(whole.store.horizon);
    expect(fill.store.formats()).toEqual(whole.store.formats());
    const [got, want] = [ranges(fill.port), ranges(whole.port)];
    expect(Object.keys(got).sort()).toEqual(Object.keys(want).sort());
    for (const range of Object.keys(want)) expect({ range, rows: got[range] }).toEqual({ range, rows: want[range] });
    // Each keeps the fingerprint's order whole at the head, from wherever it was made whole.
    expect([keepsSnapshotOrder(fill.port), keepsSnapshotOrder(whole.port)]).toEqual([true, true]);
    // The log from the horizon on is the same bytes.
    const log = (store: PortStore<AnySchema>) => strip(store.logPage({ reason: "test", from: 0, limit: 10_000 }));
    expect(log(fill.store)).toEqual(log(whole.store));
  });

  it.each(SEEDS)("answers every seat, every refusal and every decline as the compacted memory store does (seed %i)", (seed) => {
    const made = world(seed);
    const whole = replayed(make, made).store;
    const fill = filled(make, made).store;
    made.memory.compact(made.checkpoint);
    expect(made.memory.log.horizon).toBe(fill.horizon);
    expect(fill.limitsUsage().tailOps).toBe(made.memory.log.length - made.memory.log.horizon);
    for (const seat of SEATS) {
      expect(seen(fill, seat)).toEqual(seen(whole, seat));
      const listed = (seen(fill, seat) as { list: { id: string }[]; count: number }[]).map((one) => one.list.map((node) => node.id).sort());
      expect(listed).toEqual(seenInMemory(made.memory, seat));
      // Each record as the seat is served it, its own words and who made it included.
      const served = (store: PortStore<AnySchema>) => strip(made.memory.graph.allNodes().map((node) => (store.node(node.id) ? (store.served(seat, store.node(node.id)!, store.recordOf(node.id)?.wrote) ?? null) : null)));
      expect(served(fill)).toEqual(served(whole));
    }
    for (const node of made.memory.graph.allNodes()) expect(fill.makerOf(node.id)).toBe(whole.makerOf(node.id));
    // What a person declined, behind the horizon or after it, still holds the app's own actor and an agent.
    let declines = 0;
    for (const { id, event } of made.declined) {
      for (const author of [actor as Principal, helper]) {
        const was = answered(whole.apply({ name: "supply", args: { id, event } }, { author }));
        expect(answered(fill.apply({ name: "supply", args: { id, event } }, { author }))).toEqual(was);
        let inMemory: unknown;
        try {
          made.memory.rehearsal().apply({ name: "supply", args: { id, event } } as never, { author });
          inMemory = "made";
        } catch (error) {
          inMemory = (error as Error).message;
        }
        // A refusal the port makes for what it does not hold in memory is the port's own; a decline is the memory store's too.
        const refused = (was as { refused?: string }).refused;
        if (refused === undefined) expect(inMemory).toBe("made");
        else if (!/does not hold in memory/.test(refused)) {
          expect(inMemory).toBe(refused);
          if (/declined it/.test(refused)) declines++;
        }
      }
    }
    if (made.declined.length > 0) expect(declines).toBeGreaterThan(0);
    // An undo behind the horizon is refused in the compacted store's words, by a store whose undo reaches as far back as the memory store's.
    const undoing = (port: StoragePort) => openPortStore<AnySchema>({ port, app: { schema, mutations: mutations as never, policy }, now: () => NOW });
    const behind = made.ops.find((op) => op.seq < made.checkpoint.seq && op.author.kind === "human" && op.author.id === kay.id);
    if (behind) {
      let inMemory: unknown;
      try {
        made.memory.undo(behind.batch, { author: kay });
        inMemory = "undone";
      } catch (error) {
        inMemory = (error as Error).message;
      }
      const port = answered(undoing(fill.port).undo(behind.batch, { author: kay }));
      expect(port).toEqual(answered(undoing(whole.port).undo(behind.batch, { author: kay })));
      expect(port).toEqual({ refused: inMemory });
    }
    // A catch-up from before the horizon serves every record held again.
    const ask = { kind: "event", limit: 100 };
    const held = fill.listPage(mo, ask).items.map((node) => node.id);
    expect(portWindows(fill).catchUp(mo, ask, { from: 0, held }).changed.map((node) => node.id).sort()).toEqual([...held].sort());
  });

  it("goes on from where a failed step stopped, to the same bytes", () => {
    const made = world(23);
    const once = filled(make, made, 40);
    // How many batches a fill takes, one step a call.
    const counted = recorded(make(), 0);
    const counting = storeOn(counted.port, made);
    while (!fillFromCheckpoint(counting, { checkpoint: made.checkpoint, step: 40, steps: 1 }).done);
    const batches = counted.batches.length;
    expect(batches).toBeGreaterThan(4);
    for (const failing of [1, 2, Math.floor(batches / 2), batches]) {
      const stepped = recorded(make(), failing);
      const store = storeOn(stepped.port, made);
      let failed = 0;
      for (let calls = 0; calls < 10_000; calls++) {
        try {
          if (fillFromCheckpoint(store, { checkpoint: made.checkpoint, step: 40, steps: 1 }).done) break;
        } catch (error) {
          expect((error as Error).message).toMatch(/disk is full/);
          failed++;
        }
      }
      expect(failed).toBe(1);
      for (const writes of stepped.batches) expect(writes.length).toBeLessThan(40 + 60);
      const after = storeOn(stepped.port, made);
      const tail = made.ops.filter((op) => op.seq >= made.checkpoint.seq);
      for (let at = 0; at < tail.length; at += 7) after.commitOps(tail.slice(at, at + 7));
      expect(everything(stepped.port)).toEqual(everything(once.port));
    }
  });

  it("lifts a stop said behind the checkpoint as the compacted store lifts it, and takes back the lift as it does", () => {
    const counters: Counters = { n: 0, batches: 0 };
    const memory = new Store<AnySchema>({ schema, mutations: mutations as never, policy, now: () => NOW, ids: () => `op${++counters.n}`, batchIds: (kind) => `${kind}:${++counters.batches}` });
    for (const label of ["Quill"]) memory.apply({ name: "add-vendor", args: { label, shared: true } } as never, { author: kay });
    for (const label of ["Gala", "Picnic", "Fair"]) memory.apply({ name: "add-event", args: { label, shared: true } } as never, { author: kay });
    const [quill] = memory.graph.allNodes().filter((node) => node.kind === "vendor").map((node) => node.id);
    const [gala, picnic, fair] = memory.graph.allNodes().filter((node) => node.kind === "event").map((node) => node.id);
    const said = suggest(memory, [{ name: "supply", args: { id: quill, event: gala } }], { author: actor, lineage: { basis: "Seen together", confidence: 0.5 } })!;
    const stop = stopSuggesting(memory, said.id, { author: kay }).ops[0]!.batch;
    memory.apply({ name: "add-event", args: { label: "Ball", shared: true } } as never, { author: kay });
    const ops = [...memory.log.all()];
    const checkpoint = memory.checkpoint({ seq: ops.length - 1, keepOps: 0, keepDays: 0 } as never)!;
    expect(Object.keys(checkpoint.declines ?? {}).length).toBeGreaterThan(0);
    memory.compact(checkpoint);
    const made = { ops, counters: { ...counters }, checkpoint } as unknown as World;
    const fill = filled(make, made).store;
    const ask = (event: string) => {
      const port = answered(storeOn(fill.port, made).apply({ name: "supply", args: { id: quill, event } }, { author: actor as Principal }));
      let inMemory: unknown;
      try {
        memory.rehearsal().apply({ name: "supply", args: { id: quill, event } } as never, { author: actor });
        inMemory = "made";
      } catch (error) {
        inMemory = (error as Error).message;
      }
      return { port: "ops" in (port as object) ? "made" : (port as { refused: string }).refused, inMemory };
    };
    const before = ask(picnic!);
    expect(before.port).toMatch(/said not to/);
    expect(before.port).toBe(before.inMemory);
    // Lifted on both: the actor may again.
    memory.undo(stop, { author: kay });
    const lift = storeOn(fill.port, made).undo(stop, { author: kay });
    expect(lift.ok).toBe(true);
    expect(ask(picnic!)).toEqual({ port: "made", inMemory: "made" });
    // Taking the lift back is answered alike, and the stop stands after as it does in memory.
    const liftBatch = (lift as unknown as { ops: { batch: string }[] }).ops[0]!.batch;
    let inMemory: unknown;
    try {
      memory.undo(liftBatch, { author: kay });
      inMemory = "undone";
    } catch (error) {
      inMemory = (error as Error).message;
    }
    let { n, batches } = made.counters;
    const undoing = openPortStore<AnySchema>({ port: fill.port, app: { schema, mutations: mutations as never, policy }, now: () => NOW, ids: () => `op${++n}`, batchIds: (kind) => `${kind}:${++batches}` });
    const undone = answered(undoing.undo(liftBatch, { author: kay }));
    expect("ops" in (undone as object) ? "undone" : (undone as { refused: string }).refused).toBe(inMemory);
    const after = ask(fair!);
    expect(after.port).toBe(after.inMemory);
  });

  it("says who made a record as the person the seat was bound to, where that binding ended before the checkpoint", () => {
    let n = 0;
    const old: Principal = { kind: "human", id: "user:old", name: "Old", roles: ["keeper"] };
    const memory = new Store<AnySchema>({ schema, mutations: mutations as never, policy, now: () => NOW, ids: () => `op${++n}` });
    memory.applyPrimitives([{ op: "add-node", node: { id: "person:olive", kind: "person", label: "Olive", $seat: old.id } }] as never, { author: { kind: "system" } as never });
    memory.apply({ name: "add-event", args: { label: "Gala", shared: true } } as never, { author: old });
    memory.applyPrimitives([{ op: "remove-node", node: memory.graph.getNode("person:olive") }] as never, { author: { kind: "system" } as never });
    memory.apply({ name: "add-event", args: { label: "Fair", shared: true } } as never, { author: kay });
    const checkpoint = memory.checkpoint({ seq: memory.log.length, keepOps: 0, keepDays: 0 } as never)!;
    expect(checkpoint.bound).toEqual({ [old.id!]: "person:olive" });
    const makers = (nodes: readonly unknown[]) => (nodes as Record<string, unknown>[]).map((node) => [node["id"], node["createdBy"], node["updatedBy"]]).sort();
    const asMemory = () => makers(memory.seenBy(kay).graph.nodesOfKind("event" as never) as never);
    const ops = [...memory.log.all()];
    // Bound again after the checkpoint, to another person: that one is who the seat is.
    const rebound = memory.applyPrimitives([{ op: "add-node", node: { id: "person:otto", kind: "person", label: "Otto", $seat: old.id } }] as never, { author: { kind: "system" } as never }).ops;
    const before = { ops, counters: { n, batches: 0 }, checkpoint } as unknown as World;
    const after = { ops: [...ops, ...rebound], counters: { n, batches: 0 }, checkpoint } as unknown as World;
    memory.compact(checkpoint);
    const reboundSaid = asMemory();
    const fillAfter = filled(make, after).store;
    expect(makers(fillAfter.listPage(kay, { kind: "event", limit: 10 }).items)).toEqual(reboundSaid);
    expect(JSON.stringify(reboundSaid)).toContain("person:otto");
    // And before it was bound again, as the person it was bound to before the checkpoint.
    const olive = new Store<AnySchema>({ schema, mutations: mutations as never, policy, now: () => NOW, epochs: [checkpoint], log: ops.filter((op) => op.seq >= checkpoint.seq) } as never);
    const fill = filled(make, before).store;
    expect(makers(fill.listPage(kay, { kind: "event", limit: 10 }).items)).toEqual(makers(olive.seenBy(kay).graph.nodesOfKind("event" as never) as never));
    expect(JSON.stringify(fill.listPage(kay, { kind: "event", limit: 10 }).items)).toContain("person:olive");
  });

  it("serves nothing while it is filled, to a store opened before or during it, and refuses another checkpoint part way", () => {
    const made = world(7);
    const port = make();
    const early = storeOn(port, made);
    const store = storeOn(port, made);
    expect(fillFromCheckpoint(store, { checkpoint: made.checkpoint, step: 10, steps: 1 }).done).toBe(false);
    expect(() => storeOn(port, made).listPage(kay, { kind: "event", limit: 5 })).toThrow(/being filled from a checkpoint/);
    expect(() => storeOn(port, made).commitOps(made.ops.slice(made.checkpoint.seq, made.checkpoint.seq + 1))).toThrow(/being filled from a checkpoint/);
    expect(() => early.listPage(kay, { kind: "event", limit: 5 })).toThrow(/being filled from a checkpoint/);
    expect(() => early.commitOps(made.ops.slice(0, 1))).toThrow(/being filled from a checkpoint/);
    expect(() => storeOn(port, made).node(made.checkpoint.base.nodes[0]!.id)).toThrow(/being filled from a checkpoint/);
    const other = world(58).checkpoint;
    expect(() => fillFromCheckpoint(store, { checkpoint: other })).toThrow(/another checkpoint/);
    // The same checkpoint with its keys in another order (a host's JSON column) is the same one.
    const reordered = JSON.parse(JSON.stringify(made.checkpoint, (_, value) => (value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).reverse()) : value))) as Epoch;
    expect(() => fillFromCheckpoint(store, { checkpoint: reordered, step: 10, steps: 1 })).not.toThrow();
    // The same graph with one field changed is another checkpoint too.
    const forged: Epoch = { ...made.checkpoint, base: { ...made.checkpoint.base, nodes: made.checkpoint.base.nodes.map((node, at) => (at === 1 ? { ...node, label: "Forged" } : node)) } };
    expect(() => fillFromCheckpoint(store, { checkpoint: forged })).toThrow(/another checkpoint/);
  });

  it("is served only by a store opened after it was filled: one that opened on the empty port, and the one that filled it, say to open it afresh", () => {
    const made = world(23);
    const port = make();
    const early = storeOn(port, made);
    // What it read of the empty port is not the port once filled.
    for (const seat of SEATS) for (const kind of KINDS) early.listPage(seat, { kind, limit: 5 });
    const filler = storeOn(port, made);
    filler.listPage(kay, { kind: "event", limit: 5 });
    while (!fillFromCheckpoint(filler, { checkpoint: made.checkpoint }).done);
    for (const store of [early, filler]) {
      expect(() => store.listPage(kay, { kind: "event", limit: 100 })).toThrow(/open the port afresh/);
      expect(() => store.commitOps(made.ops.filter((op) => op.seq >= made.checkpoint.seq))).toThrow(/open the port afresh/);
    }
    expect(storeOn(port, made).head).toBe(made.checkpoint.seq);
  });

  it("refuses a port that holds anything, and a checkpoint of kinds or links this app does not declare, writing nothing", () => {
    const made = world(1);
    const { port } = replayed(make, made);
    expect(() => fillFromCheckpoint(storeOn(port, made), { checkpoint: made.checkpoint })).toThrow(/holds an app already/);
    const empty = make();
    const odd: Epoch = { ...made.checkpoint, base: { ...made.checkpoint.base, nodes: [...made.checkpoint.base.nodes, { id: "boat:1", kind: "boat" } as never] } };
    expect(() => fillFromCheckpoint(storeOn(empty, made), { checkpoint: odd })).toThrow(/“boat”, which this app does not declare/);
    const oddLink: Epoch = { ...made.checkpoint, base: { ...made.checkpoint.base, edges: [...made.checkpoint.base.edges, { kind: "sails", from: "a", to: "b" }] } };
    expect(() => fillFromCheckpoint(storeOn(empty, made), { checkpoint: oddLink })).toThrow(/“sails”, which no kind/);
    expect(everything(empty)).toEqual([]);
  });

  it("is told apart from a checkpoint written in part: store.checkpoint says it is whole", () => {
    const made = world(1);
    expect(made.checkpoint.whole).toBe(true);
    const { whole: _whole, ...unmarked } = made.checkpoint;
    // Unmarked, a part it kept nothing of is read as one it may never have kept.
    const absent = (["creators", "removed", "writers", "bound", "declines", "far", "published"] as const).filter((part) => unmarked[part] === undefined);
    expect(absent.length).toBeGreaterThan(0);
    expect(() => fillFromCheckpoint(storeOn(make(), made), { checkpoint: unmarked })).toThrow(new RegExp(`does not keep ${absent.join(", ")}`));
  });

  it.each([
    ["far", { far: { "far:a-key": { batch: [] } } }, /the changes from other apps before it/],
    ["published", { published: [{ seq: 0, base: { nodes: [], edges: [] } }] }, /what readers were served before it/],
  ] as const)("names %s among its gaps where a whole checkpoint keeps any, which a port does not carry: refused without incomplete, said with it", (part, kept, words) => {
    const made = world(5);
    expect(made.checkpoint.whole).toBe(true);
    const checkpoint = { ...made.checkpoint, ...kept } as unknown as Epoch;
    const refusedPort = make();
    expect(() => fillFromCheckpoint(storeOn(refusedPort, made), { checkpoint })).toThrow(new RegExp(`keeps ${part}, which a port does not carry yet`));
    expect(everything(refusedPort)).toEqual([]);
    const port = make();
    const store = storeOn(port, made);
    let last: CheckpointFilled | undefined;
    for (let calls = 0; calls < 10_000 && !last?.done; calls++) last = fillFromCheckpoint(store, { checkpoint, incomplete: true });
    expect(last?.gaps).toEqual([part]);
    expect(last?.said).toMatch(words);
    expect(checkpointGaps(storeOn(port, made))).toMatch(words);
    // Empty, it is no gap: a whole checkpoint that kept none fills without incomplete.
    const none = { ...made.checkpoint, [part]: part === "far" ? {} : [] } as unknown as Epoch;
    const quiet = storeOn(make(), made);
    let filled: CheckpointFilled | undefined;
    for (let calls = 0; calls < 10_000 && !filled?.done; calls++) filled = fillFromCheckpoint(quiet, { checkpoint: none });
    expect(filled?.gaps).toEqual([]);
  });

  it("opened under a declaration of another shape, is refused naming what differs, as comparePortShapes says it, and how a port filled from a checkpoint opens again", () => {
    const made = world(3);
    // The same app, its events' notes required now: a required field the kept indexes read.
    const noted = defineNode("event", { fields: z.object({ label: z.string().min(1), shared: z.boolean(), note: z.string().min(1), host: z.string().optional() }), plural: "Events" });
    const other = createSchema([vendor, noted, person]);
    const under = (port: StoragePort) => openPortStore<AnySchema>({ port, app: { schema: other, mutations: mutations as never, policy }, now: () => NOW });
    expect(comparePortShapes(portShapeOf({ schema, policy } as never), portShapeOf({ schema: other, policy } as never)).changes).toEqual(["required fields"]);
    const { port: fromCheckpoint } = filled(make, made);
    expect(() => under(fromCheckpoint)).toThrow(/whose required fields differ from this one's: .*filled from a checkpoint, so its log begins there: fill a fresh port from a checkpoint made under this declaration/);
    const { port: fromLog } = replayed(make, made);
    expect(() => under(fromLog)).toThrow(/whose required fields differ from this one's: .* Build the port again from the app's log\.$/);
    // Under its own declaration, each opens as it did.
    expect(storeOn(fromCheckpoint, made).head).toBe(storeOn(fromLog, made).head);
  });

  describe("from a checkpoint that does not keep everything", () => {
    const PARTS = ["writers", "removed", "declines", "bound", "far", "published", "creators"] as const;
    /** The checkpoint as a host that kept only its seq, time, makers and graph handed it. */
    const partial = (checkpoint: Epoch, without: readonly (typeof PARTS)[number][] = PARTS): Epoch => {
      const out: Record<string, unknown> = { ...checkpoint };
      delete out["whole"];
      for (const part of without) delete out[part];
      return out as unknown as Epoch;
    };

    it.each(PARTS)("refuses one without %s, naming it, and writes nothing", (part) => {
      const made = world(23);
      const port = make();
      expect(() => fillFromCheckpoint(storeOn(port, made), { checkpoint: partial({ ...made.checkpoint, writers: {}, declines: {}, bound: {}, far: {}, published: [], creators: {}, removed: {} } as Epoch, [part]) })).toThrow(new RegExp(`does not keep ${part},`));
      expect(everything(port)).toEqual([]);
    });

    it.each(SEEDS)("filled with incomplete, serves each seat no more than the whole log's store, and says what it does not carry (seed %i)", (seed) => {
      const made = world(seed);
      const kept = { seq: made.checkpoint.seq, at: made.checkpoint.at, creators: made.checkpoint.creators, base: made.checkpoint.base, horizon: true } as Epoch;
      const port = make();
      let said: string | undefined;
      const store = storeOn(port, made);
      for (let calls = 0; calls < 10_000; calls++) {
        const step = fillFromCheckpoint(store, { checkpoint: kept, incomplete: true, step: 50 });
        if (step.done) {
          said = step.said;
          expect(step.gaps).toEqual(["removed", "writers", "bound", "declines", "far", "published"]);
          break;
        }
      }
      expect(said).toMatch(/does not know .*what people declined before it/);
      const fill = storeOn(port, made);
      expect(checkpointGaps(fill)).toBe(said);
      const tail = made.ops.filter((op) => op.seq >= kept.seq);
      for (let at = 0; at < tail.length; at += 7) fill.commitOps(tail.slice(at, at + 7));
      // The store that holds the whole log, uncompacted.
      const whole = new Store<AnySchema>({ schema, mutations: mutations as never, policy, now: () => NOW, log: made.ops } as never);
      for (const seat of SEATS) {
        const got = (seen(fill, seat) as { list: Record<string, unknown>[]; count: number }[]).map((one) => one.list);
        const want = KINDS.map((kind) => new Map((whole.seenBy(seat).graph.nodesOfKind(kind as never) as unknown as Record<string, unknown>[]).map((node) => [node["id"] as string, node])));
        got.forEach((list, at) => {
          for (const node of list) {
            const there = want[at]!.get(node["id"] as string);
            // No record the whole log's store keeps from the seat, and no field of one it withholds.
            expect(there).toBeDefined();
            for (const [field, value] of Object.entries(node)) if (value !== undefined) expect([field, there![field]]).toEqual([field, value]);
          }
        });
      }
      // What a person declined before the checkpoint is not carried, and the port says so: what it holds of declines after it still holds.
      expect(checkpointGaps(fill)).toMatch(/declined/);
    });
  });
});
