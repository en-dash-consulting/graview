import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { logSeenBy, Store, type AnySchema, type Epoch, type GraviewApp, type Operation, type Principal } from "../../src/index.js";
import { connection, type Fetcher } from "../../src/sync/index.js";
import { pastOf } from "../../src/past.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { historyPage } from "../../src/storage/port-history.js";
import { busyMarksKept } from "../../src/storage/busy-kept.js";
import { fillFromCheckpoint } from "../../src/storage/fill.js";
import { busyMarksOf, lendBusyMarks } from "../../src/ops/kept-busy.js";
import type { StoragePort } from "../../src/storage/port.js";

/*
 * Security and reliability fixes.
 */

const owner: Principal = { kind: "human", id: "nick", roles: ["owner"] };
const member: Principal = { kind: "human", id: "mia", roles: ["member"] };
const visitor: Principal = { kind: "human", id: "m_link", linkVisitor: true, roles: ["guest"] };
const system = { kind: "system" as const, id: "google-calendar" };
const UNSET = "\u0000graview:unset";

const WORDS = ["Dentist", "Clinic", "referral"];
const carries = (value: unknown) => WORDS.filter((word) => JSON.stringify(value ?? null).includes(word));

function app(document: Record<string, unknown>) {
  const made = compileDocument(document);
  if (!made.ok) throw new Error(JSON.stringify(made.findings));
  return made.app as GraviewApp<AnySchema>;
}

const plain = () =>
  app({
    format: "graview-document",
    formatVersion: 2,
    name: "Meetings",
    kinds: { meeting: { fields: { name: { type: "string", required: true }, where: { type: "string" }, notes: { type: "text" } } } },
    acts: { "add-meeting": { creates: "meeting" } },
  });

const strip = (snapshot: { nodes: readonly object[]; edges: readonly object[] }) =>
  JSON.stringify({
    nodes: snapshot.nodes.map((node) => Object.fromEntries(Object.entries(node).filter(([key]) => !["createdAt", "createdBy", "updatedAt", "updatedBy"].includes(key)).sort(([a], [b]) => a.localeCompare(b)))).sort((a, b) => String((a as { id: string }).id).localeCompare(String((b as { id: string }).id))),
    edges: snapshot.edges,
  });

/** Two changes from the calendar, each keeping different fields; the record edited between. */
function twice(made: GraviewApp<AnySchema>) {
  const store = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], snapshot: { nodes: [], edges: [] } });
  store.apply({ name: "add-meeting", args: { id: "meeting:one", name: "Dentist", where: "Clinic", notes: "Bring the referral" } }, { author: owner });
  store.applyPrimitives([{ op: "patch-node", id: "meeting:one", before: { name: "Dentist" }, after: { name: "Busy" } }] as never, { author: system } as never);
  store.apply({ name: "edit-meeting", args: { id: "meeting:one", where: "Clinic annex" } }, { author: owner });
  store.apply({ name: "edit-meeting", args: { id: "meeting:one", name: "Checkup" } }, { author: owner });
  store.applyPrimitives([{ op: "patch-node", id: "meeting:one", before: { where: "Clinic annex", notes: "Bring the referral" }, after: { where: UNSET, notes: UNSET } }] as never, { author: system } as never);
  const keeps: Record<number, { fields: string[] }> = { 1: { fields: ["name"] }, 4: { fields: ["where", "notes"] } };
  const log = store.log.all().map((op) => (keeps[op.seq] ? { ...op, keptBusy: { id: "meeting:one", ...keeps[op.seq]! } } : op));
  return new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], log });
}


type Event = Record<string, unknown> & { id: string; etag: string; seq: number };

/** A calendar in memory: list with sync tokens, read one, insert, patch. */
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

const followed = () =>
  app({
    format: "graview-document",
    formatVersion: 2,
    name: "Meetings",
    kinds: {
      meeting: { fields: { name: { type: "string", required: true }, starts: { type: "datetime" }, ends: { type: "datetime" }, where: { type: "string" }, notes: { type: "text" } } },
      prep: { fields: { title: { type: "string" }, notes: { type: "text" } }, edges: { of: { to: ["meeting"], cardinality: "one" } }, label: "{title}", derives: { from: "meeting", via: "of", set: { notes: { expr: "notes" } } } },
    },
    acts: { "add-meeting": { creates: "meeting" }, "add-prep": { creates: "prep" } },
    connections: {
      team: { system: "google-calendar", calendar: "team@example.com", kind: "meeting", fields: { summary: "name", start: "starts", end: "ends", location: "where", description: "notes" }, direction: "both" },
    },
  });

describe("security and reliability fixes", () => {
  it("serves none of the old details after two changes that keep different fields, on every path", () => {
    const made = plain();
    const store = twice(made);
    for (const seat of [member, visitor]) {
      expect(carries(logSeenBy(store, seat))).toEqual([]);
      expect(carries(store.seenBy(seat).graph.snapshot())).toEqual([]);
    }
    for (let seq = 1; seq <= store.log.length; seq++) expect(carries(pastOf(store.seenBy(member), seq).graph.snapshot())).toEqual([]);
    const folded = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], log: logSeenBy(store, member) as Operation[] });
    expect(strip(folded.graph.snapshot())).toBe(strip(store.seenBy(member).graph.snapshot()));
    // Through the port, as the store in memory.
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema: made.schema, mutations: made.mutations as never } } as never);
    port.commitOps(store.log.all());
    expect(carries(historyPage(port, member, { limit: 100 }).ops)).toEqual([]);
    expect(JSON.stringify(historyPage(port, member, { limit: 100 }).ops)).toBe(JSON.stringify(logSeenBy(store, member)));
    expect([...busyMarksKept((port as unknown as { port: StoragePort }).port).values()]).toEqual([...busyMarksOf(store).values()]);
  });

  it("serves none of the old details where a checkpoint between the two carries the first", () => {
    const made = plain();
    const whole = twice(made);
    for (let at = 2; at < whole.log.length; at++) {
      const store = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], log: whole.log.all().slice(0, at) as Operation[] });
      const checkpoint = store.checkpoint({ seq: at })!;
      const opened = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], log: whole.log.all().slice(at) as Operation[], epochs: [checkpoint as Epoch], horizon: checkpoint.seq });
      expect(carries(logSeenBy(opened, member))).toEqual([]);
      expect(carries(opened.seenBy(member).log.epochs())).toEqual([]);
      expect(carries(opened.seenBy(member).graph.snapshot())).toEqual([]);
      expect(strip(opened.seenBy(member).graph.snapshot())).toBe(strip(whole.seenBy(member).graph.snapshot()));
    }
  });

  it("serves from a port filled from a checkpoint between the two as the store in memory serves it", () => {
    const made = plain();
    const whole = twice(made);
    for (let at = 2; at < whole.log.length; at++) {
      const store = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], log: whole.log.all().slice(0, at) as Operation[] });
      const checkpoint = store.checkpoint({ seq: at })!;
      const raw = memoryPort();
      const open = () => openPortStore<AnySchema>({ port: raw, app: { schema: made.schema, mutations: made.mutations as never } } as never);
      const filling = open();
      while (!fillFromCheckpoint(filling, { checkpoint, step: 40, steps: 1 }).done);
      const port = open();
      port.commitOps(whole.log.all().slice(at));
      const opened = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], log: whole.log.all().slice(at) as Operation[], epochs: [checkpoint as Epoch], horizon: checkpoint.seq });
      expect(carries(historyPage(port, member, { limit: 100 }).ops)).toEqual([]);
      expect(JSON.stringify(historyPage(port, member, { limit: 100 }).ops)).toBe(JSON.stringify(logSeenBy(opened, member)));
      expect([...busyMarksKept((port as unknown as { port: StoragePort }).port).values()]).toEqual([...busyMarksOf(opened).values()]);
    }
  });

  it("serves a record lent what was kept of it before as its own log serves it, the fold and the graph alike", () => {
    const made = plain();
    const whole = twice(made);
    // Lent the first change's reading alone, and holding the rest itself.
    const first = busyMarksOf(new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], log: whole.log.all().slice(0, 2) as Operation[] }));
    const log = whole.log.all().map((op) => (op.seq === 1 ? (({ keptBusy: _kept, ...rest }) => rest)(op) : op)) as Operation[];
    const store = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], log });
    lendBusyMarks(store, first);
    expect(carries(logSeenBy(store, member))).toEqual([]);
    const folded = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], log: logSeenBy(store, member) as Operation[] });
    expect(strip(folded.graph.snapshot())).toBe(strip(store.seenBy(member).graph.snapshot()));
  });
  it("serves a record that took the old details in a change of its own as it read once the record it follows was kept so", async () => {
    const made = followed();
    const store = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], snapshot: { nodes: [], edges: [] } });
    const remote = google();
    const linked = connection({ name: "team", declaration: made.connections!["team"]!, app: made, store, calendarId: "team@example.com", token: () => "t", fetch: remote.fetch });
    const one = remote.add({ summary: "Dentist", location: "Clinic", description: "Bring the referral", start: { dateTime: "2026-11-02T09:00:00Z" }, end: { dateTime: "2026-11-02T10:00:00Z" } });
    await linked.engine.run();
    const id = store.graph.allNodes().find((node) => node.kind === "meeting")!.id;
    store.apply({ name: "add-prep", args: { id: "prep:1", title: "Prep" } }, { author: owner });
    const connect = store.allMutations().map((act) => act.name).find((name) => name.startsWith("connect-prep"))!;
    store.apply({ name: connect, args: { id: "prep:1", to: id } }, { author: owner });
    expect((store.graph.getNode("prep:1") as unknown as Record<string, unknown>)["notes"]).toBe("Bring the referral");
    await linked.engine.run();
    store.apply({ name: "edit-meeting", args: { id, notes: "" } }, { author: owner });
    await linked.engine.run();
    remote.change(one.id, { visibility: "private" });
    await linked.engine.run();
    linked.unguard?.();
    expect(store.log.all().some((op) => op.keptBusy)).toBe(true);
    for (const seat of [member, visitor]) expect(carries(logSeenBy(store, seat))).toEqual([]);
    for (let seq = 1; seq < store.log.length; seq++) expect(carries(pastOf(store.seenBy(member), seq).graph.getNode("prep:1") ?? null)).toEqual([]);
    expect(carries(logSeenBy(store, owner)).length).toBeGreaterThan(0);
    const folded = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], log: logSeenBy(store, member) as Operation[] });
    expect(strip(folded.graph.snapshot())).toBe(strip(store.seenBy(member).graph.snapshot()));
  });
  it("serves a seat from whom records are kept the same log when a change keeps a record so after it was served", () => {
    const made = app({
      format: "graview-document",
      formatVersion: 2,
      name: "Meetings",
      roles: ["owner", "member"],
      kinds: { meeting: { fields: { name: { type: "string", required: true }, where: { type: "string" }, notes: { type: "text" } } }, memo: { fields: { name: { type: "string", required: true } } } },
      acts: { "add-meeting": { creates: "meeting" }, "add-memo": { creates: "memo" } },
      policy: { grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: ["owner"], kinds: ["meeting", "memo"] }, { roles: ["member"], kinds: ["meeting"] }] },
    });
    const keep = (log: readonly Operation[], seqs: Record<number, string[]>) => log.map((op) => (seqs[op.seq] ? { ...op, keptBusy: { id: "meeting:one", fields: seqs[op.seq]! } } : op)) as Operation[];
    const store = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], policy: made.policy! });
    store.apply({ name: "add-meeting", args: { id: "meeting:one", name: "Dentist", where: "Clinic", notes: "Bring the referral" } }, { author: owner });
    store.apply({ name: "add-memo", args: { id: "memo:one", name: "Hidden" } }, { author: owner });
    const served = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], policy: made.policy!, log: store.log.all() as Operation[] });
    expect(carries(logSeenBy(served, member)).length).toBeGreaterThan(0);
    const grow = (primitives: unknown, fields?: string[]) => {
      const at = store.log.length;
      store.applyPrimitives(primitives as never, { author: system } as never);
      for (const op of keep(store.log.all().slice(at), fields ? Object.fromEntries(store.log.all().slice(at).map((one) => [one.seq, fields])) : {})) (served.log as unknown as { append(op: Operation): void }).append(op);
    };
    grow([{ op: "patch-node", id: "meeting:one", before: { name: "Dentist" }, after: { name: "Busy" } }], ["name"]);
    const fresh = () => logSeenBy(new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], policy: made.policy!, log: served.log.all() as Operation[] }), member);
    expect(JSON.stringify(logSeenBy(served, member))).toBe(JSON.stringify(fresh()));
    grow([{ op: "patch-node", id: "memo:one", before: { name: "Hidden" }, after: { name: "Still hidden" } }]);
    expect(JSON.stringify(logSeenBy(served, member))).toBe(JSON.stringify(fresh()));
    grow([{ op: "patch-node", id: "meeting:one", before: { where: "Clinic", notes: "Bring the referral" }, after: { where: UNSET, notes: UNSET } }], ["where", "notes"]);
    expect(JSON.stringify(logSeenBy(served, member))).toBe(JSON.stringify(fresh()));
    expect(carries(logSeenBy(served, member))).toEqual([]);
    expect(JSON.stringify(logSeenBy(served, member))).not.toContain("Hidden");
  });
});
