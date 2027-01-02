import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { Graph, redact, seatLens, Store, type AnySchema, type Epoch, type GraphSnapshot, type GraviewApp, type Operation, type Principal } from "../../src/index.js";
import { connection, type Fetcher } from "../../src/sync/index.js";
import { archivedSeenBy, archiveWindowSeenBy, type ArchiveWindow } from "../../src/seat.js";
import { keepsBusy } from "../../src/ops/busy-held.js";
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
const DETAILS = ["Dentist", "root canal", "Clinic", "referral", "x-ray"];
const carries = (value: unknown) => DETAILS.filter((word) => JSON.stringify(value).includes(word));
const ORDINARY = ["Team sync", "standup agenda", "Lee"];
const reads = (value: unknown) => ORDINARY.filter((word) => JSON.stringify(value).includes(word));

const owner: Principal = { kind: "human", id: "nick", roles: ["owner"] };
const member: Principal = { kind: "human", id: "mia", roles: ["member"] };

/** An event that arrives open, is stored and edited here, then is kept as Busy by its calendar; beside it a meeting of the app's own. */
async function keptPrivate(padding = 0, people = false) {
  const app = compiled(people);
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: { nodes: [], edges: [] } });
  const remote = google();
  const made = connection({ name: "team", declaration: app.connections!["team"]!, app, store, calendarId: "team@example.com", token: () => "t", fetch: remote.fetch });
  store.apply({ name: "add-person", args: { id: "person:lee", name: "Lee", emails: ["lee@example.com"] } }, { author: owner });
  const one = remote.add({ summary: "Dentist: root canal", location: "Clinic on 5th", description: "Bring the referral", attendees: [{ email: "lee@example.com" }], start: { dateTime: at(9) }, end: { dateTime: at(10) } });
  await made.engine.run();
  const id = store.graph.allNodes().find((node) => node.kind === "meeting")!.id;
  store.apply({ name: "add-meeting", args: { id: "meeting:sync", name: "Team sync", notes: "standup agenda" } }, { author: owner });
  store.apply({ name: "edit-meeting", args: { id, notes: "Bring the referral and the x-ray" } }, { author: owner });
  const edited = store.log.length - 1;
  for (let i = 0; i < padding; i++) store.apply({ name: "edit-meeting", args: { id: "meeting:sync", notes: `standup agenda ${i}` } }, { author: owner });
  remote.change(one.id, { visibility: "private" });
  await made.engine.run();
  made.unguard?.();
  const keeping = store.log.all().filter(keepsBusy).at(-1)!.seq;
  for (const word of ["room 2", "room 3"]) store.apply({ name: "edit-meeting", args: { id: "meeting:sync", where: word } }, { author: owner });
  return { app, store, id, edited, keeping };
}

/** The app compacted, and opened again on its checkpoint as it was written and as a bare one. */
async function compacted(padding = 0) {
  const made = await keptPrivate(padding);
  const { app, store } = made;
  const checkpoint = store.checkpoint({ seq: store.log.length })!;
  expect(checkpoint.keptBusy?.length).toBeGreaterThan(0);
  const archive = store.compact(checkpoint);
  const { keptBusy: _dropped, ...bare } = checkpoint;
  const open = (epoch: Epoch) => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], log: [], epochs: [epoch], horizon: epoch.seq });
  return { ...made, archive, opened: open(bare as Epoch), kept: open(checkpoint as Epoch) };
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

describe("security and reliability fixes", () => {
  it("an archive read whole keeps a record as Busy from the ops it reads", async () => {
    const { opened, archive } = await compacted();
    const horizon = opened.log.horizon;
    expect(carries(archivedSeenBy(opened, archive, member, { from: 0, to: horizon }))).toEqual([]);
    for (const size of [1, 2, 3, 5]) for (let from = 0; from < horizon; from += size) expect(carries(archivedSeenBy(opened, archive, member, { from, to: Math.min(from + size, horizon) }))).toEqual([]);
  });

  it("an archive read a chunk at a time keeps a record as Busy from the ops it reads, at every chunk size", async () => {
    const { app, opened, archive } = await compacted();
    for (const size of [1, 2, 3, 4, 5, 7, 256])
      for (const { window, to } of windows(app, archive.ops, size)) {
        const seen = archiveWindowSeenBy(opened, window, member, to);
        expect(carries(seen.ops), `size ${size} from ${window.from}`).toEqual([]);
        expect(carries(seen.epochs), `size ${size} from ${window.from}`).toEqual([]);
      }
  });

  it("a chunk that ends between the edit and the change that kept the record as Busy serves neither the old details nor the edit", async () => {
    const { app, opened, archive, edited, keeping } = await compacted();
    expect(keeping).toBeGreaterThan(edited);
    for (const from of [0, edited, edited - 1]) {
      const seen = archiveWindowSeenBy(opened, { from, base: baseAt(app, archive.ops, from), ops: archive.ops.slice(from) }, member, keeping);
      expect(carries(seen)).toEqual([]);
    }
    // A window that stops there, with what after it kept a record as Busy named.
    const after = archive.ops.slice(keeping).filter(keepsBusy);
    const named = archiveWindowSeenBy(opened, { from: edited, base: baseAt(app, archive.ops, edited), ops: archive.ops.slice(edited, keeping), keptBusyAfter: after }, member, keeping);
    expect(carries(named)).toEqual([]);
    // And one that says nothing of what came after it is refused.
    expect(() => archiveWindowSeenBy(opened, { from: edited, base: baseAt(app, archive.ops, edited), ops: archive.ops.slice(edited, keeping) }, member, keeping)).toThrow(RangeError);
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

  it("an epoch behind where an archive begins is served with what the archive's own ops keep as Busy", async () => {
    const { app, store, edited } = await keptPrivate();
    // A checkpoint after the edit, before the record was kept as Busy, then one after.
    const first = store.checkpoint({ seq: edited + 1 })!;
    const older = store.compact(first);
    const last = store.checkpoint({ seq: store.log.length })!;
    const newer = store.compact(last);
    const { keptBusy: _dropped, ...bare } = last;
    const opened = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], log: [], epochs: [bare as Epoch], horizon: last.seq });
    // The archive begins at the first checkpoint: its ops behind it are gone, and an epoch before it is kept.
    const behind = { ...first, seq: first.seq - 1, base: baseAt(app, older.ops, first.seq - 1) } as Epoch;
    const archive = { ops: [...older.ops.filter((op) => op.seq >= first.seq), ...newer.ops], epochs: [behind, first, ...(newer.epochs ?? [])] };
    const seen = archivedSeenBy(opened, archive, member, { from: 0, to: opened.log.horizon });
    expect(seen.epochs.some((epoch) => epoch.seq === behind.seq)).toBe(true);
    expect(carries(seen)).toEqual([]);
  });

  it.each([["an app without people", false], ["an app with people", true]] as const)("history paged through the port behind the horizon keeps a record as Busy from the archive's ops, in %s", async (_name, people) => {
    const { app, store } = await keptPrivate(0, people);
    const ops = store.log.all();
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema: app.schema, mutations: app.mutations as never }, undoHorizon: { keepOps: 0, keepDays: 0 } } as never) as PortStore<AnySchema>;
    port.commitOps(ops);
    const head = port.head;
    let trimmed = trimLog(port, { below: head, archived: head, step: 100, steps: 100 });
    for (let calls = 0; !trimmed.done && calls < 100; calls++) trimmed = trimLog(port, { below: head, archived: head, step: 100, steps: 100 });
    expect(port.horizon).toBeGreaterThan(store.log.all().filter(keepsBusy).at(-1)!.seq);
    const raw = (port as unknown as { port: StoragePort }).port;
    raw.batch([{ deleteRange: EVERY_BUSY }]);
    const archive = { ops: (from: number, to: number) => ops.slice(from, to) };
    for (const limit of [1, 2, 3, 100]) {
      const pages: unknown[] = [];
      for (let before = head; before > 0; before -= limit) pages.push(historyPage(port, member, { before, limit, archive }).ops);
      expect(carries(pages), `pages of ${limit}`).toEqual([]);
      expect(reads(pages)).toEqual(ORDINARY);
    }
    expect(carries(historyPage(port, owner, { before: head, limit: 100, archive }).ops).length).toBeGreaterThan(0);
  });

  it("a chunk served with its later changes named reads as one served the whole way to the horizon", async () => {
    const { app, kept, opened, archive, keeping } = await compacted();
    for (const store of [kept, opened])
      for (const from of [0, 2, 4]) {
        const base = baseAt(app, archive.ops, from);
        const to = Math.min(from + 2, keeping);
        const whole = archiveWindowSeenBy(store, { from, base, ops: archive.ops.slice(from) }, member, to);
        const named = archiveWindowSeenBy(store, { from, base, ops: archive.ops.slice(from, to), keptBusyAfter: archive.ops.slice(to).filter(keepsBusy) }, member, to);
        expect(carries(named)).toEqual([]);
        if (store === kept) expect(named).toEqual(whole);
      }
  });

  it("the owner reads a chunk short of the horizon without its later changes named", async () => {
    const { app, opened, archive, edited } = await compacted();
    const seen = archiveWindowSeenBy(opened, { from: edited, base: baseAt(app, archive.ops, edited), ops: archive.ops.slice(edited, edited + 1) }, owner, edited + 1);
    expect(carries(seen).length).toBeGreaterThan(0);
  });

  it("a chunk of a large archive opens in a few milliseconds, well under reading the archive whole", async () => {
    const { app, opened, archive } = await compacted(4_000);
    const window: ArchiveWindow = { from: 0, base: baseAt(app, archive.ops, 0), ops: archive.ops };
    const to = 256;
    const time = (run: () => unknown) => {
      run();
      const began = performance.now();
      for (let i = 0; i < 5; i++) run();
      return (performance.now() - began) / 5;
    };
    const lens = time(() => visitorsApart(member, redact(window.ops.slice(0, to), seatLens(opened, member))));
    const chunk = time(() => archiveWindowSeenBy(opened, window, member, to));
    const whole = time(() => archivedSeenBy(opened, { ops: [...archive.ops], epochs: [...(archive.epochs ?? [])] }, member, { from: 0, to }));
    // What the window keeps as Busy is read in one walk of its ops: milliseconds over the lens alone for four thousand, and less than the whole archive's judgment.
    expect(chunk).toBeLessThan(lens + 250);
    expect(chunk).toBeLessThan(whole);
  });
});
