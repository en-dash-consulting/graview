import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { logSeenBy, Store, type AnySchema, type Epoch, type GraviewApp, type Operation, type Principal } from "../../src/index.js";
import { connection, type Fetcher } from "../../src/sync/index.js";
import { pastOf } from "../../src/past.js";
import { archivedSeenBy } from "../../src/archived-seen.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { historyPage } from "../../src/storage/port-history.js";
import { restoreBatches } from "../../src/history.js";
import { busyMarksKept } from "../../src/storage/busy-kept.js";
import { busyMarksOf } from "../../src/ops/kept-busy.js";
import type { StoragePort } from "../../src/storage/port.js";

const meetings = () => ({
  format: "graview-document",
  formatVersion: 2,
  name: "Meetings",
  kinds: {
    person: { fields: { name: { type: "string", required: true }, emails: { type: "list", of: "string" } } },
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
    prep: { fields: { title: { type: "string" } }, edges: { of: { to: ["meeting"], cardinality: "one" } }, label: "{title}", derives: { from: "meeting", via: "of", set: { title: { expr: "name" } } } },
  },
  acts: { "add-meeting": { creates: "meeting" }, "add-person": { creates: "person" }, "add-prep": { creates: "prep" } },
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

function compiled() {
  const made = compileDocument(meetings());
  if (!made.ok) throw new Error(JSON.stringify(made.findings));
  return made.app as GraviewApp<AnySchema>;
}

const at = (hour: number) => `2026-11-02T${String(hour).padStart(2, "0")}:00:00Z`;
const DETAILS = ["Dentist", "root canal", "Clinic", "referral"];
const carries = (value: unknown) => DETAILS.filter((word) => JSON.stringify(value).includes(word));

const owner: Principal = { kind: "human", id: "nick", roles: ["owner"] };
const member: Principal = { kind: "human", id: "mia", roles: ["member"] };
const visitor: Principal = { kind: "human", id: "m_link", linkVisitor: true, roles: ["guest"] };
const host: Principal = { kind: "system" };

/** An app whose event was read in whole, edited here, then kept as Busy by its calendar. */
async function cleared() {
  const app = compiled();
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: { nodes: [], edges: [] } });
  const remote = google();
  const made = connection({ name: "team", declaration: app.connections!["team"]!, app, store, calendarId: "team@example.com", token: () => "t", fetch: remote.fetch });
  store.apply({ name: "add-person", args: { id: "person:lee", name: "Lee", emails: ["lee@example.com"] } }, { author: owner });
  const one = remote.add({ summary: "Dentist: root canal", location: "Clinic on 5th", description: "Bring the referral", attendees: [{ email: "lee@example.com" }], start: { dateTime: at(9) }, end: { dateTime: at(10) } });
  await made.engine.run();
  const id = store.graph.allNodes().find((node) => node.kind === "meeting")!.id;
  expect(store.graph.outEdges(id).length).toBe(1);
  store.apply({ name: "edit-meeting", args: { id, notes: "Bring the referral and the x-ray" } }, { author: owner });
  store.apply({ name: "add-prep", args: { id: "prep:1", title: "x" } }, { author: owner });
  const connect = store.allMutations().map((one) => one.name).find((name) => name.startsWith("connect-prep"))!;
  store.apply({ name: connect, args: { id: "prep:1", to: id } }, { author: owner });
  const mine = store.apply({ name: "edit-meeting", args: { id, starts: at(8) } }, { author: member });
  const before = store.log.length;
  remote.change(one.id, { visibility: "private" });
  await made.engine.run();
  made.unguard?.();
  return { app, store, id, before, mine: mine.batch };
}

describe("security and reliability fixes", () => {
  it("serves the recent changes as the record reads now, to every seat but the owner", async () => {
    const { store, id } = await cleared();
    expect(store.log.all().some((op) => op.keptBusy)).toBe(true);
    const now = store.graph.getNode(id) as unknown as Record<string, unknown>;
    expect(carries(now)).toEqual([]);
    for (const seat of [member, visitor]) {
      expect(carries(logSeenBy(store, seat))).toEqual([]);
      expect(carries(store.seenBy(seat).log.all())).toEqual([]);
      expect(carries(store.seenBy(seat).log.epochs())).toEqual([]);
      expect(carries(store.seenBy(seat).graph.snapshot())).toEqual([]);
    }
    expect(carries(store.seenBy(owner).log.all()).length).toBeGreaterThan(0);
    expect(carries(store.seenBy(host).log.all()).length).toBeGreaterThan(0);
  });

  it("serves the ops so they still fold to the app each seat is served", async () => {
    const { app, store } = await cleared();
    const ops = logSeenBy(store, member) as Operation[];
    const folded = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], log: ops });
    const strip = (snapshot: { nodes: readonly object[]; edges: readonly object[] }) => JSON.stringify({ nodes: snapshot.nodes.map((node) => Object.fromEntries(Object.entries(node).filter(([key]) => !["createdAt", "createdBy", "updatedAt", "updatedBy"].includes(key)))).sort((a, b) => String((a as { id: string }).id).localeCompare(String((b as { id: string }).id))), edges: snapshot.edges });
    expect(strip(folded.graph.snapshot())).toBe(strip(store.seenBy(member).graph.snapshot()));
  });

  it("tells a page that read the record before what its fields read now", async () => {
    const { app, store, id, before } = await cleared();
    const ops = [...store.log.all().slice(0, before), ...logSeenBy(store, member).slice(before)] as Operation[];
    const folded = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], log: ops });
    const fields = (node: unknown) => Object.fromEntries(["name", "where", "notes"].map((field) => [field, (node as Record<string, unknown>)[field]]));
    expect(fields(folded.graph.getNode(id))).toEqual(fields(store.seenBy(member).graph.getNode(id)));
  });

  it("serves the past as the record reads now, to every seat but the owner", async () => {
    const { store, id, before } = await cleared();
    const was = (seat: Principal) => pastOf(store.seenBy(seat), before).graph.getNode(id);
    expect(carries(was(member))).toEqual([]);
    expect(was(member)).toBeDefined();
    expect(carries(pastOf(store.seenBy(member), before).graph.snapshot())).toEqual([]);
    expect(pastOf(store.seenBy(member), before).graph.outEdges(id)).toEqual([]);
    expect(carries(was(owner)).length).toBeGreaterThan(0);
    expect(() => was(visitor)).toThrow();
  });

  it("keeps the mark through a compaction, and serves the archive and a store opened on the checkpoint as the record reads now", async () => {
    const { app, store, id } = await cleared();
    const checkpoint = store.checkpoint({ seq: store.log.length })!;
    expect(checkpoint.keptBusy?.map((mark) => mark.id)).toContain(id);
    const archive = store.compact(checkpoint);
    expect(store.log.all()).toEqual([]);
    const range = { from: 0, to: store.log.horizon };
    for (const seat of [member, visitor]) {
      expect(carries(archivedSeenBy(store, archive, seat, range))).toEqual([]);
      expect(carries(store.seenBy(seat).log.epochs())).toEqual([]);
    }
    expect(carries(archivedSeenBy(store, archive, owner, range)).length).toBeGreaterThan(0);
    // Opened again on the checkpoint alone, as a host opens a compacted store.
    const opened = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], log: [], epochs: [checkpoint as Epoch], horizon: checkpoint.seq });
    expect(carries(archivedSeenBy(opened, archive, member, range))).toEqual([]);
    expect(carries(archivedSeenBy(opened, archive, owner, range)).length).toBeGreaterThan(0);
  });

  it("reads no mark an author other than the host's system says", async () => {
    const { app, store } = await cleared();
    const ops = store.log.all().map((op) => (op.keptBusy ? { ...op, author: { kind: "human" as const, id: "mia" } } : op));
    const other = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], log: ops });
    expect(carries(logSeenBy(other, member)).length).toBeGreaterThan(0);
    expect(logSeenBy(other, member).some((op) => op.withheld)).toBe(false);
  });

  it("pages the history through the port as the store in memory serves it", async () => {
    const { app, store } = await cleared();
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema: app.schema, mutations: app.mutations as never } } as never);
    port.commitOps(store.log.all());
    for (const seat of [member, visitor, owner]) {
      const page = historyPage(port, seat, { limit: 100 });
      expect(JSON.stringify(page.ops)).toBe(JSON.stringify(logSeenBy(store, seat)));
    }
    expect(carries(historyPage(port, member, { limit: 100 }).ops)).toEqual([]);
    // What each keeps of the record is the same.
    const byId = (marks: Iterable<{ readonly id: string }>) => [...marks].sort((a, b) => a.id.localeCompare(b.id));
    expect(byId(busyMarksKept((port as unknown as { port: StoragePort }).port).values())).toEqual(byId(busyMarksOf(store).values()));
  });

  it("refuses a seat but the owner's taking back, or restoring past, the change that kept a record so, in a sentence that names nothing", async () => {
    const { store, id, before, mine } = await cleared();
    const clearing = store.log.all().filter((op) => op.keptBusy).at(-1)!;
    for (const seat of [member]) {
      const view = store.seenBy(seat);
      const tries = [() => view.undo(clearing.batch, { author: seat } as never), () => view.undo(restoreBatches(view, before) as never, { author: seat } as never), () => view.undo(restoreBatches(view, 1) as never, { author: seat } as never), () => view.undo(mine, { author: seat } as never)];
      for (const one of tries) {
        let said = "";
        try {
          one();
        } catch (error) {
          said = String(error);
        }
        expect(carries(said)).toEqual([]);
        expect(carries(store.graph.getNode(id))).toEqual([]);
      }
      const asked = store.seenBy(seat).mayUndo(clearing.batch);
      expect(asked.ok).toBe(false);
      expect(carries(asked)).toEqual([]);
    }
    store.undo(clearing.batch, { author: owner });
    expect(carries(store.graph.getNode(id)).length).toBeGreaterThan(0);
  });

  it("serves a record that follows one kept so as it read once kept so", async () => {
    const { store } = await cleared();
    for (const seat of [member, visitor]) expect(carries(logSeenBy(store, seat))).toEqual([]);
    for (let seq = 1; seq < store.log.length; seq++) expect(carries(pastOf(store.seenBy(member), seq).graph.getNode("prep:1") ?? null)).toEqual([]);
  });

  it("refuses a seat but the owner's taking back the change that kept a record so, through the port", async () => {
    const { app, store, id } = await cleared();
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema: app.schema, mutations: app.mutations as never } } as never);
    port.commitOps(store.log.all());
    const clearing = store.log.all().filter((op) => op.keptBusy).at(-1)!;
    const asked = port.undo(clearing.batch, { author: member });
    expect(asked.ok).toBe(false);
    expect(carries(String((asked as { error?: unknown }).error))).toEqual([]);
    expect(carries(port.recordOf(id)?.node)).toEqual([]);
    expect(port.undo(clearing.batch, { author: owner }).ok).toBe(true);
  });
});
