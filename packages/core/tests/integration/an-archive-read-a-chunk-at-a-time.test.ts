import "@graview/core/serving";
import "../../src/publishing.js";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { Graph, PUBLISH, redact, seatLens, Store, type AnySchema, type Epoch, type GraphSnapshot, type GraviewApp, type Operation, type Principal } from "../../src/index.js";
import { connection, type Fetcher } from "../../src/sync/index.js";
import { archivedSeenBy, archiveFrom, archiveWindowSeenBy, type ArchiveWindow } from "../../src/seat.js";
import { keepsBusy, lendBusyMarks } from "../../src/ops/busy-held.js";
import { busyMarksOf } from "../../src/ops/kept-busy.js";
import { visitorsApart } from "../../src/visitors-apart.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { historyPage } from "../../src/storage/history.js";
import { trimLog } from "../../src/storage/trim.js";
import { EVERY_BUSY } from "../../src/storage/busy-kept.js";
import type { StoragePort } from "../../src/storage/port.js";

const meetings = (people = false) => ({
  format: "graview-document",
  formatVersion: 2,
  name: "Meetings",
  kinds: {
    person: { ...(people ? { people: true, label: "{name}" } : {}), fields: { name: { type: "string", required: true }, emails: { type: "list", of: "string" } } },
    meeting: {
      fields: {
        name: { type: "string", required: true },
        starts: { type: "datetime" },
        ends: { type: "datetime" },
        where: { type: "string" },
        notes: { type: "text" },
      },
      edges: { guests: { to: ["person"] } },
    },
  },
  acts: { "add-meeting": { creates: "meeting" }, "add-person": { creates: "person" } },
  connections: {
    team: {
      system: "google-calendar",
      calendar: "team@example.com",
      kind: "meeting",
      fields: { summary: "name", start: "starts", end: "ends", location: "where", description: "notes", guests: { via: "guests", invite: false } },
      direction: "both",
    },
  },
});

type Event = Record<string, unknown> & { id: string; etag: string; seq: number };

function google() {
  const events = new Map<string, Event>();
  let seq = 0;
  let next = 0;
  const touch = (event: Record<string, unknown>) => {
    seq += 1;
    const stamped = { ...event, etag: `"e${seq}"`, seq } as Event;
    events.set(stamped.id, stamped);
    return stamped;
  };
  const bare = ({ seq: _seq, ...event }: Event) => event;
  const answer = (status: number, body?: unknown) => ({ ok: status < 300, status, json: async () => body });
  const fetch: Fetcher = async (url, init) => {
    const at = new URL(url);
    const id = decodeURIComponent(at.pathname.split("/events")[1]?.slice(1) ?? "");
    const method = init?.method ?? "GET";
    if (method === "GET") {
      if (id) return events.get(id) ? answer(200, bare(events.get(id)!)) : answer(404, {});
      const since = Number(at.searchParams.get("syncToken") ?? "0");
      return answer(200, { items: [...events.values()].filter((event) => event.seq > since).map(bare), nextSyncToken: String(seq) });
    }
    const was = events.get(id);
    if (method === "POST") {
      next += 1;
      return answer(200, bare(touch({ id: `evt${next}`, ...(JSON.parse(init!.body!) as object) })));
    }
    if (!was) return answer(404, {});
    return answer(200, bare(touch({ ...was, ...(JSON.parse(init!.body!) as object) })));
  };
  return { fetch, add: (event: Record<string, unknown>) => touch({ id: `g${(next += 1)}`, ...event }), change: (id: string, patch: Record<string, unknown>) => touch({ ...events.get(id)!, ...patch }) };
}

function compiled(people = false) {
  const made = compileDocument(meetings(people));
  if (!made.ok) throw new Error(JSON.stringify(made.findings));
  return made.app as GraviewApp<AnySchema>;
}

const at = (hour: number) => `2026-11-02T${String(hour).padStart(2, "0")}:00:00Z`;
const DETAILS = ["Planning meeting", "offsite budget", "Room 4B", "forecast", "slides"];
const carries = (value: unknown) => DETAILS.filter((word) => JSON.stringify(value).includes(word));
const LATER = ["Quarterly review", "hiring plan", "Annex"];
const carriesLater = (value: unknown) => LATER.filter((word) => JSON.stringify(value).includes(word));
const ORDINARY = ["Team sync", "standup agenda", "Lee"];
const reads = (value: unknown) => ORDINARY.filter((word) => JSON.stringify(value).includes(word));

const owner: Principal = { kind: "human", id: "nick", roles: ["owner"] };
const member: Principal = { kind: "human", id: "mia", roles: ["member"] };

/** An event that arrives from the calendar, is edited here, then is kept as Busy by the calendar; beside it a meeting of the app's own. */
async function keptBusy(padding = 0, people = false) {
  const app = compiled(people);
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: { nodes: [], edges: [] } });
  const remote = google();
  const made = connection({ name: "team", declaration: app.connections!["team"]!, app, store, calendarId: "team@example.com", token: () => "t", fetch: remote.fetch });
  store.apply({ name: "add-person", args: { id: "person:lee", name: "Lee", emails: ["lee@example.com"] } }, { author: owner });
  const one = remote.add({ summary: "Planning meeting: offsite budget", location: "Room 4B", description: "Bring the forecast", attendees: [{ email: "lee@example.com" }], start: { dateTime: at(9) }, end: { dateTime: at(10) } });
  await made.engine.run();
  const id = store.graph.allNodes().find((node) => node.kind === "meeting")!.id;
  store.apply({ name: "add-meeting", args: { id: "meeting:sync", name: "Team sync", notes: "standup agenda" } }, { author: owner });
  store.apply({ name: "edit-meeting", args: { id, notes: "Bring the forecast and the slides" } }, { author: owner });
  const edited = store.log.length - 1;
  for (let i = 0; i < padding; i++) store.apply({ name: "edit-meeting", args: { id: "meeting:sync", notes: `standup agenda ${i}` } }, { author: owner });
  remote.change(one.id, { visibility: "private" });
  await made.engine.run();
  made.unguard?.();
  const keeping = store.log.all().filter(keepsBusy).at(-1)!.seq;
  for (const word of ["room 2", "room 3"]) store.apply({ name: "edit-meeting", args: { id: "meeting:sync", where: word } }, { author: owner });
  /** A second event that arrives from the calendar, is edited here, then is kept as Busy. */
  const later = async () => {
    const two = remote.add({ summary: "Quarterly review: hiring plan", location: "Annex", start: { dateTime: at(11) }, end: { dateTime: at(12) } });
    await made.engine.run();
    const other = store.graph.allNodes().find((node) => node.kind === "meeting" && node.id !== id && node.id !== "meeting:sync")!.id;
    store.apply({ name: "edit-meeting", args: { id: other, notes: "the hiring plan, in full" } }, { author: owner });
    remote.change(two.id, { visibility: "private" });
    await made.engine.run();
    made.unguard?.();
    for (const word of ["room 4", "room 5"]) store.apply({ name: "edit-meeting", args: { id: "meeting:sync", where: word } }, { author: owner });
  };
  return { app, store, id, edited, keeping, later };
}

const openedOn = (app: GraviewApp<AnySchema>, epoch: Epoch) => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], log: [], epochs: [epoch], horizon: epoch.seq });

/** The app compacted, and opened again on its checkpoint as it was written and as a bare one. */
async function compacted(padding = 0) {
  const made = await keptBusy(padding);
  const { app, store } = made;
  const checkpoint = store.checkpoint({ seq: store.log.length })!;
  expect(checkpoint.keptBusy?.length).toBeGreaterThan(0);
  const archive = store.compact(checkpoint);
  const { keptBusy: _marks, ...bare } = checkpoint;
  return { ...made, archive, opened: openedOn(app, bare as Epoch), kept: openedOn(app, checkpoint as Epoch) };
}

/** The app as it stood at `seq`, folded from the archive's ops, as a host folds it back from its checkpoint. */
function baseAt(app: GraviewApp<AnySchema>, ops: readonly Operation[], seq: number): GraphSnapshot {
  const graph = Graph.from(app.schema, { nodes: [], edges: [] }, { validate: false });
  for (const op of ops.slice(0, seq)) {
    try {
      graph.applyPrimitives(op.primitives);
    } catch {
      // As a host's fold passes over an op that lands on nothing.
    }
  }
  return graph.snapshot();
}

/** Each chunk of `size` seqs behind the horizon, as a window reaching the horizon. */
function windows(app: GraviewApp<AnySchema>, ops: readonly Operation[], size: number): { window: ArchiveWindow; to: number }[] {
  const out: { window: ArchiveWindow; to: number }[] = [];
  for (let from = 0; from < ops.length; from += size) out.push({ window: { from, base: baseAt(app, ops, from), ops: ops.slice(from) }, to: Math.min(from + size, ops.length) });
  return out;
}

/** A port holding the app's log, trimmed as near its head as it goes, with no marks of its own. */
function portOf(app: GraviewApp<AnySchema>) {
  const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema: app.schema, mutations: app.mutations as never }, undoHorizon: { keepOps: 0, keepDays: 0 } } as never) as PortStore<AnySchema>;
  const trim = () => {
    const head = port.head;
    let trimmed = trimLog(port, { below: head, archived: head, step: 100, steps: 100 });
    for (let calls = 0; !trimmed.done && calls < 100; calls++) trimmed = trimLog(port, { below: head, archived: head, step: 100, steps: 100 });
    (port as unknown as { port: StoragePort }).port.batch([{ deleteRange: EVERY_BUSY }]);
  };
  return { port, trim };
}

describe("an archive read a chunk at a time", () => {
  it("an archive read whole serves each record as the ops it reads keep it", async () => {
    const { opened, archive } = await compacted();
    const horizon = opened.log.horizon;
    expect(carries(archivedSeenBy(opened, archive, member, { from: 0, to: horizon }))).toEqual([]);
    for (const size of [1, 2, 3, 5]) for (let from = 0; from < horizon; from += size) expect(carries(archivedSeenBy(opened, archive, member, { from, to: Math.min(from + size, horizon) }))).toEqual([]);
  });

  it("a chunk serves each record as the ops it reads keep it, at every chunk size", async () => {
    const { app, opened, archive } = await compacted();
    for (const size of [1, 2, 3, 4, 5, 7, 256])
      for (const { window, to } of windows(app, archive.ops, size)) {
        const seen = archiveWindowSeenBy(opened, window, member, to);
        expect(carries(seen.ops), `size ${size} from ${window.from}`).toEqual([]);
        expect(carries(seen.epochs), `size ${size} from ${window.from}`).toEqual([]);
      }
  });

  it("a chunk that ends before a record is kept as Busy serves it as it reads once kept so", async () => {
    const { app, opened, archive, edited, keeping } = await compacted();
    expect(keeping).toBeGreaterThan(edited);
    const horizon = opened.log.horizon;
    for (const from of [0, edited, edited - 1]) expect(carries(archiveWindowSeenBy(opened, { from, base: baseAt(app, archive.ops, from), ops: archive.ops.slice(from) }, member, keeping))).toEqual([]);
    const short = { from: edited, base: baseAt(app, archive.ops, edited), ops: archive.ops.slice(edited, keeping) };
    expect(carries(archiveWindowSeenBy(opened, { ...short, keptBusyAfter: archive.ops.slice(keeping).filter(keepsBusy), keptBusyThrough: horizon }, member, keeping))).toEqual([]);
    expect(() => archiveWindowSeenBy(opened, short, member, keeping)).toThrow(RangeError);
  });

  it("a chunk serves the app's other records as they were", async () => {
    const { app, opened, archive } = await compacted();
    const all = windows(app, archive.ops, 2).map(({ window, to }) => archiveWindowSeenBy(opened, window, member, to));
    expect(reads(all.map((seen) => seen.ops))).toEqual(ORDINARY);
    expect(reads(all.map((seen) => seen.epochs))).toEqual(ORDINARY);
  });

  it("the owner reads a chunk as the seat's lens serves the owner its changes", async () => {
    const { app, kept, opened, archive } = await compacted();
    for (const store of [kept, opened])
      for (const { window, to } of windows(app, archive.ops, 3)) {
        const seen = archiveWindowSeenBy(store, window, owner, to);
        expect(seen.ops).toEqual(visitorsApart(owner, redact(window.ops.slice(0, to - window.from), seatLens(store, owner))));
      }
    expect(carries(windows(app, archive.ops, 3).map(({ window, to }) => archiveWindowSeenBy(opened, window, owner, to))).length).toBeGreaterThan(0);
  });

  it("a chunk named its later changes up to the horizon reads as one served the whole way there", async () => {
    const { app, kept, opened, archive, keeping } = await compacted();
    const horizon = opened.log.horizon;
    for (const store of [kept, opened])
      for (const from of [0, 2, 4]) {
        const base = baseAt(app, archive.ops, from);
        const to = Math.min(from + 2, keeping);
        const whole = archiveWindowSeenBy(store, { from, base, ops: archive.ops.slice(from) }, member, to);
        const named = archiveWindowSeenBy(store, { from, base, ops: archive.ops.slice(from, to), keptBusyAfter: archive.ops.slice(to).filter(keepsBusy), keptBusyThrough: horizon }, member, to);
        expect(carries(named)).toEqual([]);
        if (store === kept) expect(named).toEqual(whole);
      }
  });

  it("a chunk named its later changes up to an earlier horizon is refused, and served once they are named up to this one", async () => {
    const { app, store, edited, keeping } = await keptBusy();
    // The host walks at an earlier horizon, before the record is kept as Busy.
    const earlier = edited + 1;
    const older = store.compact(store.checkpoint({ seq: earlier })!);
    const named = older.ops.slice(edited + 1).filter(keepsBusy);
    expect(named).toEqual([]);
    const checkpoint = store.checkpoint({ seq: store.log.length })!;
    const newer = store.compact(checkpoint);
    const { keptBusy: _marks, ...bare } = checkpoint;
    const opened = openedOn(app, bare as Epoch);
    const ops = [...older.ops, ...newer.ops];
    const short = { from: edited, base: baseAt(app, ops, edited), ops: ops.slice(edited, edited + 1) };
    expect(keeping).toBeGreaterThan(edited + 1);
    for (const through of [earlier, undefined]) expect(() => archiveWindowSeenBy(opened, { ...short, keptBusyAfter: named, ...(through !== undefined ? { keptBusyThrough: through } : {}) }, member, edited + 1)).toThrow(RangeError);
    const now = archiveWindowSeenBy(opened, { ...short, keptBusyAfter: ops.slice(edited + 1).filter(keepsBusy), keptBusyThrough: opened.log.horizon }, member, edited + 1);
    expect(carries(now)).toEqual([]);
  });

  it("the owner reads a chunk short of the horizon without its later changes named", async () => {
    const { app, opened, archive, edited } = await compacted();
    const seen = archiveWindowSeenBy(opened, { from: edited, base: baseAt(app, archive.ops, edited), ops: archive.ops.slice(edited, edited + 1) }, owner, edited + 1);
    expect(carries(seen).length).toBeGreaterThan(0);
  });

  describe("a seat from whom anything else is kept is sent to the whole archive", () => {
    const app = compiled();
    const visitor: Principal = { kind: "human", id: "m_link", linkVisitor: true, roles: ["guest"] };
    const agent: Principal = { kind: "agent", id: "helper", roles: ["member"], onBehalfOf: member, boundBy: member } as Principal;
    const made = (options: Record<string, unknown>) => {
      const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: { nodes: [], edges: [] }, ...options } as never);
      store.apply({ name: "add-person", args: { id: "person:lee", name: "Lee" } }, { author: owner });
      if (options["publishing"]) store.apply({ name: PUBLISH, args: {} }, { author: owner });
      store.apply({ name: "add-person", args: { id: "person:ada", name: "Ada" } }, { author: owner });
      const archive = store.compact(store.checkpoint({ seq: store.log.length })!);
      return { store, window: { from: 0, base: { nodes: [], edges: [] }, ops: archive.ops } as ArchiveWindow, to: archive.ops.length };
    };
    const cases: [string, Principal, Record<string, unknown>][] = [
      ["a visitor who came by the link", visitor, {}],
      ["an agent acting for a member, judged as the member", agent, {}],
      ["a reader of an app that publishes", member, { publishing: { mode: "on-publish", working: ["owner"], publishers: ["owner"] } }],
      ["a member of an app that declares a sight", member, { policy: { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: "*", kinds: ["person", "meeting"] }] } }],
    ];
    it.each(cases)("%s", (_name, seat, options) => {
      const { store, window, to } = made(options);
      expect(() => archiveWindowSeenBy(store, window, seat, to)).toThrow(/archivedSeenBy/);
    });
  });

  it("an agent acting for a member, from whom nothing else is kept, is served each record as the member is", async () => {
    const { app, opened, archive } = await compacted();
    const agent: Principal = { kind: "agent", id: "helper", roles: ["member"], onBehalfOf: member };
    const all = windows(app, archive.ops, 2).map(({ window, to }) => archiveWindowSeenBy(opened, window, agent, to));
    expect(carries(all)).toEqual([]);
    expect(reads(all)).toEqual(ORDINARY);
  });

  it("an epoch behind where an archive begins is served with what the archive's own ops keep", async () => {
    const { app, store, edited } = await keptBusy();
    const first = store.checkpoint({ seq: edited + 1 })!;
    const older = store.compact(first);
    const last = store.checkpoint({ seq: store.log.length })!;
    const newer = store.compact(last);
    const { keptBusy: _marks, ...bare } = last;
    const opened = openedOn(app, bare as Epoch);
    const behind = { ...first, seq: first.seq - 1, base: baseAt(app, older.ops, first.seq - 1) } as Epoch;
    const archive = { ops: [...older.ops.filter((op) => op.seq >= first.seq), ...newer.ops], epochs: [behind, first, ...(newer.epochs ?? [])] };
    const seen = archivedSeenBy(opened, archive, member, { from: 0, to: opened.log.horizon });
    expect(seen.epochs.some((epoch) => epoch.seq === behind.seq)).toBe(true);
    expect(carries(seen)).toEqual([]);
  });

  /** An archive that begins at an epoch after the record is kept as Busy, with an epoch before both; and the store opened on a bare checkpoint. */
  async function beginsAfterTheKeep() {
    const { app, store, edited, keeping } = await keptBusy();
    const early = store.checkpoint({ seq: edited + 1 })!;
    const checkpoint = store.checkpoint({ seq: store.log.length })!;
    const whole = store.compact(checkpoint);
    const from = archiveFrom(store, whole, keeping + 1);
    const begins = from.epochs[0]!;
    expect(begins.seq).toBeGreaterThan(keeping);
    const { keptBusy: _marks, ...bare } = checkpoint;
    const opened = openedOn(app, bare as Epoch);
    const archive = (epoch: Epoch) => ({ ops: from.ops, epochs: [early, epoch, ...from.epochs.slice(1)] });
    return { opened, begins, archive, early, marks: busyMarksOf(store) };
  }

  it("an epoch behind where an archive begins is served with what the store is lent as kept as Busy", async () => {
    const { opened, begins, archive, early, marks } = await beginsAfterTheKeep();
    lendBusyMarks(opened, marks);
    const seen = archivedSeenBy(opened, archive({ ...begins, keptBusy: [] }), member, { from: 0, to: opened.log.horizon });
    expect(seen.epochs.some((epoch) => epoch.seq === early.seq)).toBe(true);
    expect(carries(seen)).toEqual([]);
  });

  it("behind where an archive begins at an epoch that does not say it holds every record kept as Busy, a member is served no epoch and the owner every one", async () => {
    const { opened, begins, archive, early } = await beginsAfterTheKeep();
    expect(begins.keptBusyWhole).toBe(true);
    const { keptBusyWhole: _whole, ...unsaid } = begins;
    const unknown = archive(unsaid as Epoch);
    const range = { from: 0, to: opened.log.horizon };
    const seen = archivedSeenBy(opened, unknown, member, range);
    expect(seen.epochs.filter((epoch) => epoch.seq < begins.seq)).toEqual([]);
    expect(seen.keptFrom).toBe(begins.seq);
    expect(carries(seen)).toEqual([]);
    expect(archivedSeenBy(opened, unknown, owner, range).epochs.some((epoch) => epoch.seq === early.seq)).toBe(true);
    // Said, as a checkpoint this build writes says it, the member is served the epochs behind it.
    expect(archivedSeenBy(opened, archive(begins), member, range).epochs.some((epoch) => epoch.seq === early.seq)).toBe(true);
  });

  /** An app that never kept a record as Busy, compacted, its archive beginning at an epoch that does not say it holds every record kept so, with an epoch before it. */
  function neverKept() {
    const app = compiled();
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: { nodes: [], edges: [] } });
    store.apply({ name: "add-meeting", args: { id: "meeting:sync", name: "Team sync", notes: "standup agenda" } }, { author: owner });
    const early = store.checkpoint({ seq: store.log.length })!;
    for (const word of ["room 2", "room 3", "room 4"]) store.apply({ name: "edit-meeting", args: { id: "meeting:sync", where: word } }, { author: owner });
    const checkpoint = store.checkpoint({ seq: store.log.length })!;
    const whole = store.compact(checkpoint);
    const from = archiveFrom(store, whole, early.seq + 2);
    const { keptBusyWhole: _whole, ...unsaid } = from.epochs[0]!;
    const opened = openedOn(app, checkpoint as Epoch);
    const archive = { ops: from.ops, epochs: [early, unsaid as Epoch, ...from.epochs.slice(1)] };
    return { opened, archive, early, begins: unsaid as Epoch };
  }

  it("a member of an app its host says never kept a record as Busy is served the epochs behind where its archive begins", () => {
    const { opened, archive, early, begins } = neverKept();
    const seen = archivedSeenBy(opened, archive, member, { from: 0, to: opened.log.horizon }, { keptBusyNever: true });
    expect(seen.keptFrom).toBe(begins.seq);
    expect(seen.epochs.some((epoch) => epoch.seq === early.seq)).toBe(true);
    expect(reads(seen.epochs.find((epoch) => epoch.seq === early.seq))).toEqual(["Team sync", "standup agenda"]);
  });

  it("a member of an app its host says nothing of is served no epoch behind where its archive begins at an epoch that does not say it holds every record kept as Busy", () => {
    const { opened, archive, early } = neverKept();
    const range = { from: 0, to: opened.log.horizon };
    expect(archivedSeenBy(opened, archive, member, range).epochs.some((epoch) => epoch.seq === early.seq)).toBe(false);
    expect(archivedSeenBy(opened, archive, member, range, { keptBusyNever: false }).epochs.some((epoch) => epoch.seq === early.seq)).toBe(false);
  });

  it("a host's word that the app never kept a record as Busy is not taken where its archive holds a change that kept one", async () => {
    const { app, store, edited, later } = await keptBusy();
    const early = store.checkpoint({ seq: edited + 1 })!;
    const p = store.checkpoint({ seq: store.log.length })!;
    await later();
    const checkpoint = store.checkpoint({ seq: store.log.length })!;
    const whole = store.compact(checkpoint);
    const from = archiveFrom(store, whole, p.seq);
    // An epoch from before a checkpoint said anything it kept as Busy, and a change after it that kept one.
    const { keptBusy: _marks, keptBusyWhole: _whole, ...older } = from.epochs[0]!;
    expect(from.ops.some(keepsBusy)).toBe(true);
    const { keptBusy: _kept, keptBusyWhole: _said, ...bare } = checkpoint;
    const opened = openedOn(app, bare as Epoch);
    const seen = archivedSeenBy(opened, { ops: from.ops, epochs: [early, older as Epoch, ...from.epochs.slice(1)] }, member, { from: 0, to: opened.log.horizon }, { keptBusyNever: true });
    expect(seen.epochs.filter((epoch) => epoch.seq < older.seq)).toEqual([]);
    expect(carries(seen)).toEqual([]);
  });

  /** A record kept as Busy, its store compacted at the horizon and opened on its checkpoint bare, and the epochs of its archive. */
  async function keptThenCompacted() {
    const { app, store, edited, keeping } = await keptBusy();
    const early = store.checkpoint({ seq: edited + 1 })!;
    const checkpoint = store.checkpoint({ seq: store.log.length })!;
    const whole = store.compact(checkpoint);
    const from = archiveFrom(store, whole, keeping + 2);
    const bare = (epoch: Epoch) => {
      const { keptBusy: _marks, keptBusyWhole: _whole, ...rest } = epoch;
      return rest as Epoch;
    };
    return { app, early, checkpoint, whole, from, bare, keeping, opened: openedOn(app, bare(checkpoint)) };
  }

  it("a host's word that the app never kept a record as Busy is not taken where an op behind where its archive begins kept one", async () => {
    const { early, whole, from, bare, keeping, opened } = await keptThenCompacted();
    const begins = from.epochs[0]!;
    expect(begins.seq).toBe(keeping + 2);
    // Every op up to the one that kept it, then a gap, then the epoch it begins at saying nothing of what it kept.
    const archive = { ops: [...whole.ops.filter((op) => op.seq <= keeping), ...from.ops], epochs: [early, bare(begins), ...from.epochs.slice(1)] };
    const seen = archivedSeenBy(opened, archive, member, { from: 0, to: opened.log.horizon }, { keptBusyNever: true });
    expect(seen.epochs.filter((epoch) => epoch.seq < begins.seq)).toEqual([]);
    expect(carries(seen)).toEqual([]);
  });

  it("a host's word that the app never kept a record as Busy is not taken where an epoch behind where its archive begins kept one", async () => {
    const { early, from, bare, opened, checkpoint } = await keptThenCompacted();
    const begins = from.epochs[0]!;
    const archive = { ops: from.ops.filter((op) => !keepsBusy(op)), epochs: [{ ...early, keptBusy: checkpoint.keptBusy }, bare(begins), ...from.epochs.slice(1)] };
    const seen = archivedSeenBy(opened, archive, member, { from: 0, to: opened.log.horizon }, { keptBusyNever: true });
    expect(seen.epochs.filter((epoch) => epoch.seq < begins.seq)).toEqual([]);
    expect(carries(seen)).toEqual([]);
  });

  it("a host's word that the app never kept a record as Busy is not taken where the store's own checkpoint kept one", async () => {
    const { app, early, checkpoint, bare } = await keptThenCompacted();
    // The archive begins at the store's horizon, its copy of the checkpoint saying nothing of what it kept.
    const opened = openedOn(app, (({ keptBusyWhole: _whole, ...rest }) => rest)(checkpoint) as Epoch);
    const seen = archivedSeenBy(opened, { ops: [], epochs: [early, bare(checkpoint)] }, member, { from: 0, to: opened.log.horizon }, { keptBusyNever: true });
    expect(seen.epochs.filter((epoch) => epoch.seq < checkpoint.seq)).toEqual([]);
    expect(carries(seen)).toEqual([]);
  });

  it("a checkpoint made again over an archive that holds every op from seq 0 says it holds every record kept as Busy, and a member is served the epochs behind it", async () => {
    const { app, store, edited } = await keptBusy();
    const early = store.checkpoint({ seq: edited + 1 })!;
    const checkpoint = store.checkpoint({ seq: store.log.length })!;
    const whole = store.compact(checkpoint);
    // The store as a build before it opened it: its checkpoint does not say it holds every record kept as Busy.
    const { keptBusyWhole: _whole, ...older } = checkpoint;
    const old = openedOn(app, older as Epoch);
    const range = { from: 0, to: old.log.horizon };
    expect(archivedSeenBy(old, { ops: [], epochs: [early, older as Epoch] }, member, range).epochs.some((epoch) => epoch.seq === early.seq)).toBe(false);
    const mended = archiveFrom(old, whole, old.log.horizon).epochs[0]!;
    expect(mended.seq).toBe(old.log.horizon);
    expect(mended.keptBusyWhole).toBe(true);
    const reopened = openedOn(app, mended);
    const seen = archivedSeenBy(reopened, { ops: [], epochs: [early, mended] }, member, range);
    expect(seen.epochs.some((epoch) => epoch.seq === early.seq)).toBe(true);
    expect(reads(seen)).toEqual(expect.arrayContaining(["Team sync", "standup agenda"]));
    expect(carries(seen)).toEqual([]);
    // Each checkpoint the store opened on it makes says so too.
    reopened.apply({ name: "edit-meeting", args: { id: "meeting:sync", where: "room 9" } }, { author: owner });
    expect(reopened.checkpoint({ seq: reopened.log.length })!.keptBusyWhole).toBe(true);
    old.apply({ name: "edit-meeting", args: { id: "meeting:sync", where: "room 9" } }, { author: owner });
    expect(old.checkpoint({ seq: old.log.length })!.keptBusyWhole).toBeUndefined();
  });

  it("an epoch made over one that does not say it holds every record kept as Busy does not say so either", async () => {
    const { app, store, edited, keeping, later } = await keptBusy();
    const early = store.checkpoint({ seq: edited + 1 })!;
    const p = store.checkpoint({ seq: keeping + 1 })!;
    await later();
    const c = store.log.all().filter(keepsBusy).at(-1)!.seq + 1;
    const all = store.log.all();
    const { keptBusy: _marks, keptBusyWhole: _whole, ...older } = p;
    // An archive that begins at an epoch written before it said so, with an epoch behind it, moved on past a later keep.
    const archive = { ops: all.filter((op) => op.seq >= p.seq), epochs: [early, older as Epoch] };
    const checkpoint = store.checkpoint({ seq: store.log.length })!;
    const opened = openedOn(app, checkpoint as Epoch);
    const from = archiveFrom(opened, archive, c);
    expect(from.epochs[0]!.keptBusyWhole).toBeUndefined();
    const moved = { ops: from.ops, epochs: [early, older as Epoch, ...from.epochs] };
    const seen = archivedSeenBy(opened, moved, member, { from: 0, to: opened.log.horizon });
    expect(seen.epochs.filter((epoch) => epoch.seq < from.epochs[0]!.seq)).toEqual([]);
    expect(carries(seen)).toEqual([]);
  });

  it("a checkpoint between two changes that keep a record as Busy carries what the one behind it keeps", async () => {
    const { store, id } = await keptBusy();
    const seq = store.log.length;
    store.applyPrimitives([], { author: { kind: "system", id: "google-calendar" }, intent: "google-calendar: kept as Busy", keptBusy: { id, fields: ["name"] } });
    const checkpoint = store.checkpoint({ seq })!;
    expect(checkpoint.seq).toBe(seq);
    expect(checkpoint.keptBusy?.find((mark) => mark.id === id)?.fields).toEqual(expect.arrayContaining(["name", "where", "notes"]));
    expect(checkpoint.keptBusyWhole).toBe(true);
  });

  it("a checkpoint of a store lent a mark through it or later does not say it holds every record kept as Busy", () => {
    const app = compiled();
    const made = () => {
      const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: { nodes: [], edges: [] } });
      store.apply({ name: "add-meeting", args: { id: "meeting:one", name: "One" } }, { author: owner });
      store.apply({ name: "add-meeting", args: { id: "meeting:two", name: "Two" } }, { author: owner });
      return store;
    };
    expect(made().checkpoint({ seq: 1 })!.keptBusyWhole).toBe(true);
    const lent = made();
    lendBusyMarks(lent, new Map([["meeting:one", { id: "meeting:one", fields: ["name"], through: 1, values: {} }]]));
    expect(lent.checkpoint({ seq: 1 })!.keptBusyWhole).toBeUndefined();
    const behind = made();
    lendBusyMarks(behind, new Map([["meeting:one", { id: "meeting:one", fields: ["name"], through: 0, values: {} }]]));
    const checkpoint = behind.checkpoint({ seq: 1 })!;
    expect(checkpoint.keptBusyWhole).toBe(true);
    expect(checkpoint.keptBusy?.map((mark) => mark.id)).toEqual(["meeting:one"]);
    // Lent behind it, and kept again by the store's own log after it: carried as lent.
    const again = made();
    lendBusyMarks(again, new Map([["meeting:one", { id: "meeting:one", fields: ["where"], through: 0, values: {} }]]));
    again.applyPrimitives([], { author: { kind: "system", id: "google-calendar" }, intent: "google-calendar: kept as Busy", keptBusy: { id: "meeting:one", fields: ["name"] } });
    const carried = again.checkpoint({ seq: 1 })!;
    expect(carried.keptBusy?.find((mark) => mark.id === "meeting:one")?.fields).toEqual(["where"]);
    expect(carried.keptBusyWhole).toBe(true);
  });

  it.each([["an app without people", false], ["an app with people", true]] as const)("history paged through the port behind the horizon serves each record as the archive's ops keep it, in %s", async (_name, people) => {
    const { app, store } = await keptBusy(0, people);
    const ops = store.log.all();
    const { port, trim } = portOf(app);
    port.commitOps(ops);
    trim();
    expect(port.horizon).toBeGreaterThan(ops.filter(keepsBusy).at(-1)!.seq);
    const head = port.head;
    const archive = { ops: (from: number, to: number) => ops.slice(from, to) };
    for (const limit of [1, 2, 3, 100]) {
      const pages: unknown[] = [];
      for (let before = head; before > 0; before -= limit) pages.push(historyPage(port, member, { before, limit, archive }).ops);
      expect(carries(pages), `pages of ${limit}`).toEqual([]);
      expect(reads(pages)).toEqual(ORDINARY);
    }
    expect(carries(historyPage(port, owner, { before: head, limit: 100, archive }).ops).length).toBeGreaterThan(0);
  });

  it("history paged through the port after its horizon moved reads the archive as far as the new horizon", async () => {
    const { app, store, later } = await keptBusy();
    const { port, trim } = portOf(app);
    port.commitOps(store.log.all());
    trim();
    // One archive for every page, as a host holds one.
    const archive = { ops: (from: number, to: number) => store.log.all().slice(from, to) };
    expect(carries(historyPage(port, member, { before: port.horizon, limit: 100, archive }).ops)).toEqual([]);
    const was = store.log.length;
    await later();
    port.commitOps(store.log.all().slice(was));
    trim();
    expect(port.horizon).toBeGreaterThan(store.log.all().filter(keepsBusy).at(-1)!.seq);
    expect(carriesLater(historyPage(port, member, { before: port.horizon, limit: 100, archive }).ops)).toEqual([]);
    expect(carriesLater(historyPage(port, owner, { before: port.horizon, limit: 100, archive }).ops).length).toBeGreaterThan(0);
  });

  it("a chunk of a large archive reads each op of its window a few times at most", async () => {
    const { app, opened, archive } = await compacted(4_000);
    let got = 0;
    const counted = new Proxy([...archive.ops], {
      get(target, key, receiver) {
        if (typeof key === "string" && /^\d+$/.test(key)) got++;
        return Reflect.get(target, key, receiver);
      },
    });
    const seen = archiveWindowSeenBy(opened, { from: 0, base: baseAt(app, archive.ops, 0), ops: counted }, member, 256);
    expect(carries(seen)).toEqual([]);
    // Its ops are walked about four times: placed, read for what they keep, and the chunk judged.
    expect(got).toBeLessThan(archive.ops.length * 5);
  });
});
