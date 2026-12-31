import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { Store, type AnySchema, type GraviewApp } from "../../src/index.js";
import { busyGuard, connection, type Fetcher } from "../../src/sync/index.js";

/**
 * AN EVENT KEPT AS BUSY, HELD ON EVERY PATH: a connection that does not
 * run still holds what it kept as Busy, from the state it saved; a part of
 * a long text typed in, or a record brought back by an undo, is held as an
 * edit is; and a record removed here is gone from this app only, said so
 * once, with nothing deleted in Google.
 */

const meetings = (team: Record<string, unknown>, notes: Record<string, unknown> = { type: "text" }) => ({
  format: "graview-document",
  formatVersion: 2,
  name: "Meetings",
  kinds: {
    meeting: {
      fields: {
        name: { type: "string", required: true },
        starts: { type: "datetime" },
        ends: { type: "datetime" },
        where: { type: "string" },
        notes,
        guests: { type: "list", of: "string" },
      },
    },
  },
  acts: { "add-meeting": { creates: "meeting" } },
  connections: { team },
});

const calendar = (extra: Record<string, unknown> = {}) => ({
  system: "google-calendar",
  calendar: "team@example.com",
  kind: "meeting",
  fields: { summary: "name", start: "starts", end: "ends", location: "where", description: "notes", guests: "guests" },
  direction: "both",
  ...extra,
});

type Event = Record<string, unknown> & { id: string; etag: string; seq: number };
type Sent = { method: string; id: string; body?: Record<string, unknown> };

/** A Google calendar in memory: list with sync tokens, read one, insert, patch, delete — and every write it was sent. */
function google() {
  const events = new Map<string, Event>();
  const sent: Sent[] = [];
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
    sent.push({ method, id, ...(init?.body ? { body: JSON.parse(init.body) as Record<string, unknown> } : {}) });
    if (method === "POST") {
      next += 1;
      return answer(200, bare(touch({ id: `evt${next}`, ...(JSON.parse(init!.body!) as object) })));
    }
    const was = events.get(id);
    if (!was) return answer(404, {});
    if (method === "DELETE") {
      touch({ ...was, status: "cancelled" });
      return answer(204);
    }
    return answer(200, bare(touch({ ...was, ...(JSON.parse(init!.body!) as object) })));
  };
  return {
    fetch,
    events,
    sent,
    add: (event: Record<string, unknown>) => touch({ id: `g${(next += 1)}`, ...event }),
    change: (id: string, patch: Record<string, unknown>) => touch({ ...events.get(id)!, ...patch }),
  };
}

function compiled(raw: unknown) {
  const made = compileDocument(raw);
  if (!made.ok) throw new Error(JSON.stringify(made.findings));
  return made.app as GraviewApp<AnySchema>;
}

function opened(raw: unknown, remote = google()) {
  const app = compiled(raw);
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: { nodes: [], edges: [] } });
  const made = connection({ name: "team", declaration: app.connections!["team"]!, app, store, calendarId: "team@example.com", token: () => "t", fetch: remote.fetch });
  const nodes = () => store.graph.allNodes().filter((node) => node.kind === "meeting") as unknown as Record<string, unknown>[];
  const as = { author: { kind: "human" as const, id: "nick" }, intent: "by hand" };
  return { app, store, remote, made, engine: made.engine, nodes, as };
}

const at = (hour: number) => `2026-11-02T${String(hour).padStart(2, "0")}:00:00Z`;

const dentist = (extra: Record<string, unknown> = {}) => ({
  summary: "Dentist: root canal",
  location: "Clinic on 5th",
  description: "Bring the referral",
  attendees: [{ email: "dr.lee@example.com" }],
  start: { dateTime: at(9) },
  end: { dateTime: at(10) },
  ...extra,
});

const DETAILS = ["Dentist", "root canal", "Clinic", "referral", "dr.lee"];
const carries = (value: unknown) => DETAILS.filter((word) => JSON.stringify(value).includes(word));

describe("a Google connection that does not run", () => {
  it("still holds what it kept as Busy, from the state it saved, and nothing else", async () => {
    const running = opened(meetings(calendar()));
    const one = running.remote.add(dentist());
    await running.engine.run();
    running.remote.change(one.id, { visibility: "private" });
    await running.engine.run();
    const saved = running.engine.snapshot;
    const id = running.nodes()[0]!["id"] as string;
    const clearing = running.store.log.all().filter((op) => op.author.kind === "system").at(-1)!;
    // The running connection lets go, as a process that stops does; the store is opened again with the connection paused.
    running.made.unguard?.();

    const app = compiled(meetings(calendar({ paused: true })));
    const unguard = busyGuard({ name: "team", declaration: app.connections!["team"]!, app, store: running.store, state: saved });
    expect(unguard).toBeTypeOf("function");
    expect(() => running.store.apply({ name: "edit-meeting", args: { id, name: "Dentist" } }, running.as)).toThrow(/kept as Busy/);
    expect(running.store.permits({ name: "edit-meeting", args: { id, where: "Home" } }, running.as.author).ok).toBe(false);
    // Taking back the pass that cleared it, or restoring to before it, is refused while it does not run too.
    expect(() => running.store.undo(clearing.batch, running.as)).toThrow(/kept as Busy/);
    expect(carries(running.nodes())).toEqual([]);
    // Its times are still the app's to change; a record it never kept as Busy is anybody's.
    running.store.apply({ name: "edit-meeting", args: { id, starts: at(11), ends: at(12) } }, running.as);
    running.store.apply({ name: "add-meeting", args: { id: "meeting:mine", name: "Lunch" } }, running.as);
    running.store.apply({ name: "edit-meeting", args: { id: "meeting:mine", where: "Cafe" } }, running.as);
    expect(running.remote.sent).toEqual([]);
    unguard!();
    running.store.apply({ name: "edit-meeting", args: { id, where: "Home" } }, running.as);
  });

  it("holds nothing when it kept nothing as Busy, or the connection asks for every detail", async () => {
    const { app, store, engine, remote } = opened(meetings(calendar()));
    remote.add(dentist({ visibility: "private" }));
    expect(busyGuard({ name: "team", declaration: app.connections!["team"]!, app, store, state: { links: {}, outbox: [] } })).toBeUndefined();
    await engine.run();
    const details = compiled(meetings(calendar({ privateEvents: "details" })));
    expect(busyGuard({ name: "team", declaration: details.connections!["team"]!, app: details, store, state: engine.snapshot })).toBeUndefined();
  });
});

describe("every way a change reaches a record kept as Busy here", () => {
  it("refuses a part of a long text typed in, as it refuses the text written whole", async () => {
    // A kind that must keep its notes: they stay when the event comes in as Busy, and are long enough to be written in parts.
    const long = `Bring the referral. ${"x".repeat(1200)}`;
    const { remote, engine, nodes, store, as } = opened(meetings(calendar(), { type: "text", required: true }));
    const one = remote.add(dentist({ description: long }));
    await engine.run();
    remote.change(one.id, { visibility: "private" });
    await engine.run();
    const id = nodes()[0]!["id"] as string;
    expect(nodes()[0]!["notes"]).toBe(long);
    expect(() => store.apply({ name: "edit-meeting", args: { id, notes: `${long} and the x-ray` } }, as)).toThrow(/kept as Busy/);
    expect(nodes()[0]!["notes"]).toBe(long);
    expect(remote.sent).toEqual([]);
  });

  it("refuses an undo that would bring a record back with more than it now shows", async () => {
    const { remote, engine, nodes, store, as } = opened(meetings(calendar()));
    const one = remote.add(dentist());
    await engine.run();
    const id = nodes()[0]!["id"] as string;
    // Removed here, and marked private there before the pass that would send the removal.
    const removal = store.apply({ name: "remove-meeting", args: { id } }, as);
    remote.change(one.id, { visibility: "private" });
    await engine.run();
    expect(remote.sent).toEqual([]);
    expect(() => store.undo(removal.batch, as)).toThrow(/kept as Busy/);
    expect(nodes()).toEqual([]);
  });

  it("says the change that keeps a record as Busy, naming the record and what of it is kept so", async () => {
    const { remote, engine, nodes, store } = opened(meetings(calendar()));
    const one = remote.add(dentist());
    await engine.run();
    expect(store.log.all().some((op) => op.keptBusy)).toBe(false);
    remote.change(one.id, { visibility: "private" });
    await engine.run();
    const id = nodes()[0]!["id"] as string;
    const kept = store.log.all().filter((op) => op.keptBusy).map((op) => op.keptBusy);
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((one) => one!.id === id)).toBe(true);
    expect(kept[0]!.fields).toEqual(["name", "where", "notes", "guests"]);
    // A change a person makes says nothing of the sort, even when it asks to.
    store.apply({ name: "edit-meeting", args: { id, starts: at(11) } }, { author: { kind: "human", id: "nick" } });
    expect(store.log.all().at(-1)!.keptBusy).toBeUndefined();
    store.apply({ name: "add-meeting", args: { id: "meeting:mine", name: "Lunch" } }, { author: { kind: "human", id: "nick" }, keptBusy: { id: "meeting:mine", fields: ["name"] } });
    expect(store.log.all().at(-1)!.keptBusy).toBeUndefined();
  });
});

describe("a record kept as Busy, removed here", () => {
  it("is gone from this app only: nothing is deleted in Google, the history says so once, and an undo brings back the same record", async () => {
    const { remote, engine, nodes, store, as } = opened(meetings(calendar()));
    const one = remote.add(dentist({ visibility: "private" }));
    await engine.run();
    const id = nodes()[0]!["id"] as string;
    expect(store.permits({ name: "remove-meeting", args: { id } }, as.author).ok).toBe(true);
    const removal = store.apply({ name: "remove-meeting", args: { id } }, as);

    const removed = await engine.run();
    expect(removed.refused).toEqual([]);
    expect(removed.said).toEqual(["Removed Busy from this app only: it stays in Google Calendar"]);
    expect(store.log.all().at(-1)!.intent).toBe("Removed Busy from this app only: it stays in Google Calendar");
    expect(remote.sent).toEqual([]);
    expect(remote.events.get(one.id)!["status"]).toBeUndefined();

    // Said once; a change there does not bring it back as new.
    remote.change(one.id, { start: { dateTime: at(13) }, end: { dateTime: at(14) } });
    const later = await engine.run();
    expect([later.said, later.refused, later.applied]).toEqual([undefined, [], []]);
    expect(nodes()).toEqual([]);

    // Brought back by an undo, it is the same record, linked to the same event, and nothing is made in Google.
    store.undo(removal.batch, as);
    const back = await engine.run();
    expect(nodes().map((node) => node["id"])).toEqual([id]);
    expect(engine.snapshot.links[id]!.id).toBe(one.id);
    expect(back.pushed.every((pushed) => pushed === id)).toBe(true);
    expect(remote.sent.filter((write) => write.method === "POST" || write.method === "DELETE")).toEqual([]);
    expect(carries(nodes())).toEqual([]);
  });

  it("stays gone from this app when its event is shared in whole there since, and comes back as the event reads if it is brought back", async () => {
    const { remote, engine, nodes, store, as } = opened(meetings(calendar()));
    const one = remote.add(dentist({ visibility: "private" }));
    await engine.run();
    const id = nodes()[0]!["id"] as string;
    const removal = store.apply({ name: "remove-meeting", args: { id } }, as);
    await engine.run();

    remote.change(one.id, { visibility: "default" });
    const shared = await engine.run();
    expect([shared.conflicts, shared.refused, shared.applied]).toEqual([[], [], []]);
    expect(nodes()).toEqual([]);

    store.undo(removal.batch, as);
    const back = await engine.run();
    expect(back.conflicts).toEqual([]);
    expect(nodes()[0]!["name"]).toBe("Dentist: root canal");
    expect(remote.sent).toEqual([]);
    expect(remote.events.get(one.id)!["summary"]).toBe("Dentist: root canal");
  });
});
