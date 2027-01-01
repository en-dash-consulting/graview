import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { logSeenBy, Store, type AnySchema, type GraviewApp, type Operation, type Principal } from "../../src/index.js";
import { busyGuard, connection, type Fetcher } from "../../src/sync/index.js";
import { pastOf } from "../../src/past.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { historyPage } from "../../src/storage/port-history.js";

/*
 * Security and reliability fixes.
 */

const owner: Principal = { kind: "human", id: "nick", roles: ["owner"] };
const member: Principal = { kind: "human", id: "mia", roles: ["member"] };
const visitor: Principal = { kind: "human", id: "m_link", linkVisitor: true, roles: ["guest"] };

const WORDS = ["Dentist", "Clinic", "referral"];
const carries = (value: unknown) => WORDS.filter((word) => JSON.stringify(value ?? null).includes(word));

function app(document: Record<string, unknown>) {
  const made = compileDocument(document);
  if (!made.ok) throw new Error(JSON.stringify(made.findings));
  return made.app as GraviewApp<AnySchema>;
}

const strip = (snapshot: { nodes: readonly object[]; edges: readonly object[] }) =>
  JSON.stringify({
    nodes: snapshot.nodes.map((node) => Object.fromEntries(Object.entries(node).filter(([key]) => !["createdAt", "createdBy", "updatedAt", "updatedBy"].includes(key)).sort(([a], [b]) => a.localeCompare(b)))).sort((a, b) => String((a as { id: string }).id).localeCompare(String((b as { id: string }).id))),
    edges: snapshot.edges,
  });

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

/** Meetings from a calendar, and preparations that follow them; `brief` worked out in a way that fails once the notes are gone. */
const followed = () =>
  app({
    format: "graview-document",
    formatVersion: 2,
    name: "Meetings",
    kinds: {
      meeting: { fields: { name: { type: "string", required: true }, starts: { type: "datetime" }, ends: { type: "datetime" }, where: { type: "string" }, notes: { type: "text" } } },
      prep: {
        fields: { title: { type: "string" }, notes: { type: "text" }, brief: { type: "text" } },
        edges: { of: { to: ["meeting"], cardinality: "one" } },
        label: "{title}",
        derives: { from: "meeting", via: "of", set: { notes: { expr: "notes" }, brief: { expr: "if(notes != null, notes, not 3)" } } },
      },
    },
    acts: { "add-meeting": { creates: "meeting" }, "add-prep": { creates: "prep" } },
    connections: {
      team: { system: "google-calendar", calendar: "team@example.com", kind: "meeting", fields: { summary: "name", start: "starts", end: "ends", location: "where", description: "notes" }, direction: "both" },
    },
  });

/** A meeting from the calendar with its details, and a preparation linked to it that took them. */
async function started() {
  const made = followed();
  const store = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], snapshot: { nodes: [], edges: [] } });
  const remote = google();
  const linked = connection({ name: "team", declaration: made.connections!["team"]!, app: made, store, calendarId: "team@example.com", token: () => "t", fetch: remote.fetch });
  const one = remote.add({ summary: "Dentist", location: "Clinic", description: "Bring the referral", start: { dateTime: "2026-11-02T09:00:00Z" }, end: { dateTime: "2026-11-02T10:00:00Z" } });
  await linked.engine.run();
  const id = store.graph.allNodes().find((node) => node.kind === "meeting")!.id;
  const act = (prefix: string) => store.allMutations().map((mutation) => mutation.name).find((name) => name.startsWith(prefix))!;
  store.apply({ name: "add-prep", args: { id: "prep:1", title: "Prep" } }, { author: owner });
  store.apply({ name: act("connect-prep"), args: { id: "prep:1", to: id } }, { author: owner });
  expect((store.graph.getNode("prep:1") as unknown as Record<string, unknown>)["notes"]).toBe("Bring the referral");
  expect((store.graph.getNode("prep:1") as unknown as Record<string, unknown>)["brief"]).toBe("Bring the referral");
  await linked.engine.run();
  return { made, store, remote, linked, one, id, act };
}

/** What a seat that is not the owner's is served, on every path a member or a link's visitor reads. */
function servedClean(made: GraviewApp<AnySchema>, store: Store<AnySchema>, ids: readonly string[]) {
  for (const seat of [member, visitor]) {
    expect(carries(logSeenBy(store, seat))).toEqual([]);
    expect(carries(store.seenBy(seat).graph.snapshot())).toEqual([]);
  }
  for (let seq = 1; seq < store.log.length; seq++) for (const id of ids) expect(carries(pastOf(store.seenBy(member), seq).graph.getNode(id) ?? null)).toEqual([]);
  // The owner keeps all of it.
  expect(carries(logSeenBy(store, owner)).length).toBeGreaterThan(0);
  const folded = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], log: logSeenBy(store, member) as Operation[] });
  expect(strip(folded.graph.snapshot())).toBe(strip(store.seenBy(member).graph.snapshot()));
  // Through the port, as the store in memory.
  const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema: made.schema, mutations: made.mutations as never } } as never);
  port.commitOps(store.log.all());
  expect(carries(historyPage(port, member, { limit: 1000 }).ops)).toEqual([]);
}

/** A log as a version before wrote it: its changes keeping a record as Busy say nothing of what follows it, nor write anything there. */
const olderLog = (store: Store<AnySchema>): Operation[] =>
  store.log.all().map((op) => {
    if (!op.keptBusy) return op;
    const { followers: _followers, ...kept } = op.keptBusy;
    return { ...op, keptBusy: kept, primitives: op.primitives.filter((primitive) => !(primitive.op === "patch-node" && primitive.id !== kept.id)) };
  }) as Operation[];

describe("security and reliability fixes", () => {
  it("serves none of the old details of a record that followed the one kept and no longer does", async () => {
    const { made, store, remote, linked, one, act } = await started();
    store.apply({ name: act("disconnect-prep"), args: { id: "prep:1", to: store.graph.allNodes().find((node) => node.kind === "meeting")!.id } }, { author: owner });
    store.apply({ name: "edit-prep", args: { id: "prep:1", notes: "My own notes", brief: "Mine" } }, { author: owner });
    remote.change(one.id, { visibility: "private" });
    await linked.engine.run();
    linked.unguard?.();
    servedClean(made, store, ["prep:1"]);
    // Nothing is taken from the record.
    expect((store.graph.getNode("prep:1") as unknown as Record<string, unknown>)["notes"]).toBe("My own notes");
  });

  it("serves none of the old details of a record that followed the one kept and was taken out", async () => {
    const { made, store, remote, linked, one, act } = await started();
    store.apply({ name: act("remove-prep"), args: { id: "prep:1" } }, { author: owner });
    expect(store.graph.getNode("prep:1")).toBeUndefined();
    remote.change(one.id, { visibility: "private" });
    await linked.engine.run();
    linked.unguard?.();
    servedClean(made, store, ["prep:1"]);
  });

  it("serves none of the old details a following record worked out in a way that no longer works out", async () => {
    const { made, store, remote, linked, one } = await started();
    remote.change(one.id, { visibility: "private" });
    expect((await linked.engine.run()).refused ?? []).toEqual([]);
    linked.unguard?.();
    const keeping = store.log.all().filter((op) => op.keptBusy).at(-1)!;
    expect(keeping.keptBusy!.followers?.find((follower) => follower.id === "prep:1")?.fields).toContain("brief");
    servedClean(made, store, ["prep:1"]);
  });

  it("takes a change of the calendar's that leaves a field of the record followed empty, and serves none of the old details", async () => {
    const made = app({
      format: "graview-document",
      formatVersion: 2,
      name: "Meetings",
      kinds: {
        meeting: { fields: { name: { type: "string", required: true }, starts: { type: "datetime" }, ends: { type: "datetime" }, where: { type: "string" }, notes: { type: "text" } } },
        prep: { fields: { title: { type: "string" }, notes: { type: "text" } }, edges: { of: { to: ["meeting"], cardinality: "one" } }, label: "{title}", derives: { from: "meeting", via: "of", set: { notes: { expr: "notes" } } } },
      },
      acts: { "add-meeting": { creates: "meeting" }, "add-prep": { creates: "prep" } },
      connections: { team: { system: "google-calendar", calendar: "team@example.com", kind: "meeting", fields: { summary: "name", start: "starts", end: "ends", location: "where", description: "notes" }, direction: "both" } },
    });
    const store = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], snapshot: { nodes: [], edges: [] } });
    const remote = google();
    const linked = connection({ name: "team", declaration: made.connections!["team"]!, app: made, store, calendarId: "team@example.com", token: () => "t", fetch: remote.fetch });
    const one = remote.add({ summary: "Dentist", location: "Clinic", description: "Bring the referral", start: { dateTime: "2026-11-02T09:00:00Z" }, end: { dateTime: "2026-11-02T10:00:00Z" } });
    await linked.engine.run();
    const id = store.graph.allNodes().find((node) => node.kind === "meeting")!.id;
    store.apply({ name: "add-prep", args: { id: "prep:1", title: "Prep" } }, { author: owner });
    store.apply({ name: store.allMutations().map((act) => act.name).find((name) => name.startsWith("connect-prep"))!, args: { id: "prep:1", to: id } }, { author: owner });
    remote.change(one.id, { visibility: "private" });
    expect((await linked.engine.run()).refused ?? []).toEqual([]);
    linked.unguard?.();
    expect(carries(store.graph.getNode(id))).toEqual([]);
    expect(carries(store.graph.getNode("prep:1"))).toEqual([]);
    servedClean(made, store, [id, "prep:1"]);
  });

  it("serves none of the old details from a log kept before what follows was said, once a pass has run, and keeps it so once", async () => {
    const { made, store, remote, linked, one, id } = await started();
    // What follows took the details, and holds them no longer when the event is kept so.
    store.apply({ name: "edit-meeting", args: { id, notes: null } }, { author: owner });
    await linked.engine.run();
    remote.change(one.id, { visibility: "private" });
    await linked.engine.run();
    linked.unguard?.();
    // The log as a version that did not say what follows, nor clear there what it could not work out, wrote it.
    const older = olderLog(store);
    const opened = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], log: older });
    expect(carries(logSeenBy(opened, member)).length).toBeGreaterThan(0);
    const again = connection({ name: "team", declaration: made.connections!["team"]!, app: made, store: opened, calendarId: "team@example.com", token: () => "t", fetch: remote.fetch, state: linked.engine.snapshot });
    await again.engine.run();
    // What follows is said whole, what no longer works out among it.
    expect(opened.log.all().filter((op) => op.keptBusy).at(-1)!.keptBusy!.followers?.find((follower) => follower.id === "prep:1")?.fields).toEqual(expect.arrayContaining(["notes", "brief"]));
    servedClean(made, opened, ["prep:1"]);
    // Served withheld, and saying nothing of what it keeps, to a seat it is kept from.
    const rekept = opened.log.all().filter((op) => op.keptBusy).at(-1)!;
    const served = logSeenBy(opened, member).find((op) => op.id === rekept.id)!;
    expect(served.withheld).toBe(true);
    expect(served.keptBusy).toBeUndefined();
    const length = opened.log.length;
    await again.engine.run();
    again.unguard?.();
    const third = connection({ name: "team", declaration: made.connections!["team"]!, app: made, store: opened, calendarId: "team@example.com", token: () => "t", fetch: remote.fetch, state: again.engine.snapshot });
    await third.engine.run();
    third.unguard?.();
    expect(opened.log.length).toBe(length);
  });

  it("serves none of the old details from a log kept before what follows was said where no pass runs", async () => {
    const { made, store, remote, linked, one, id } = await started();
    store.apply({ name: "edit-meeting", args: { id, notes: null } }, { author: owner });
    await linked.engine.run();
    remote.change(one.id, { visibility: "private" });
    await linked.engine.run();
    linked.unguard?.();
    const older = olderLog(store);
    const opened = new Store<AnySchema>({ schema: made.schema, mutations: made.mutations ?? [], log: older });
    expect(carries(logSeenBy(opened, member)).length).toBeGreaterThan(0);
    const release = busyGuard({ name: "team", declaration: made.connections!["team"]!, app: made, store: opened, state: linked.engine.snapshot });
    release?.();
    servedClean(made, opened, ["prep:1"]);
  });
});
