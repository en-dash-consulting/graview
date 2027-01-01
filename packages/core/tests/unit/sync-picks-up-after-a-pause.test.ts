import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { Store, type AnySchema, type GraviewApp } from "../../src/index.js";
import { connection, type Fetcher } from "../../src/sync/index.js";

/*
 * A CONNECTION THAT PICKS UP AFTER A PAUSE: records changed here while no
 * pass ran are sent on the first pass after, as the connection holds each.
 */

const document = {
  format: "graview-document",
  formatVersion: 2,
  name: "Meetings",
  kinds: {
    person: { fields: { name: { type: "string", required: true }, emails: { type: "list", of: "string" } } },
    meeting: { fields: { name: { type: "string", required: true }, starts: { type: "datetime" }, ends: { type: "datetime" }, where: { type: "string" }, notes: { type: "text" } }, edges: { guests: { to: ["person"] } } },
  },
  acts: { "add-meeting": { creates: "meeting" }, "add-person": { creates: "person" } },
  connections: {
    team: { system: "google-calendar", calendar: "team@example.com", kind: "meeting", fields: { summary: "name", start: "starts", end: "ends", location: "where", description: "notes", guests: { via: "guests", invite: false } }, direction: "both" },
  },
};

type Event = Record<string, unknown> & { id: string; etag: string; seq: number };
type Sent = { method: string; id: string; body?: Record<string, unknown> };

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
    const was = events.get(id);
    if (method === "POST") {
      next += 1;
      return answer(200, bare(touch({ id: `evt${next}`, ...(JSON.parse(init!.body!) as object) })));
    }
    if (!was) return answer(404, {});
    if (method === "DELETE") {
      events.delete(id);
      return answer(204);
    }
    return answer(200, bare(touch({ ...was, ...(JSON.parse(init!.body!) as object) })));
  };
  return { fetch, events, sent, add: (event: Record<string, unknown>) => touch({ id: `g${(next += 1)}`, ...event }), change: (id: string, patch: Record<string, unknown>) => touch({ ...events.get(id)!, ...patch }) };
}

const at = (hour: number) => `2026-11-02T${String(hour).padStart(2, "0")}:00:00Z`;
const event = (summary: string, hour: number) => ({ summary, location: "Room 4", description: "Agenda", attendees: [{ email: "lee@example.com" }], start: { dateTime: at(hour) }, end: { dateTime: at(hour + 1) }, visibility: "private" });
const HELD = "This event is kept as Busy here: only a change to its times is sent to Google Calendar";

describe("a connection that picks up after a pause", () => {
  it("sends only the times of the events it keeps as Busy, deletes none, and says what it held", async () => {
    const made = compileDocument(document);
    if (!made.ok) throw new Error(JSON.stringify(made.findings));
    const app = made.app as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: { nodes: [], edges: [] } });
    const remote = google();
    const gone = remote.add(event("Standup", 8));
    const edited = remote.add(event("Review", 10));
    const moved = remote.add(event("Retro", 12));
    store.apply({ name: "add-person", args: { id: "person:lee", name: "Lee", emails: ["lee@example.com"] } }, { author: { kind: "human" as const, id: "nick" } });
    const first = connection({ name: "team", declaration: app.connections!["team"]!, app, store, calendarId: "team@example.com", token: () => "t", fetch: remote.fetch });
    await first.engine.run();
    const saved = first.engine.snapshot;
    const localOf = (google: string) => Object.entries(saved.links).find(([, link]) => link.id === google)![0];
    expect([gone, edited, moved].every((one) => saved.links[localOf(one.id)]!.busy === true)).toBe(true);
    // The connection stops; the records are changed while no pass runs and nothing guards them.
    first.unguard?.();
    const owner = { author: { kind: "human" as const, id: "nick" } };
    store.apply({ name: "remove-meeting", args: { id: localOf(gone.id) } }, owner);
    store.apply({ name: "edit-meeting", args: { id: localOf(edited.id), name: "Review: budget", notes: "Bring the numbers" } }, owner);
    store.apply({ name: "add-person", args: { id: "person:kim", name: "Kim", emails: ["kim@example.com"] } }, owner);
    store.apply({ name: "connect-meeting-guests", args: { id: localOf(edited.id), to: "person:kim" } }, owner);
    expect(store.graph.outEdges(localOf(edited.id)).length).toBe(1);
    store.apply({ name: "edit-meeting", args: { id: localOf(moved.id), starts: at(14), ends: at(15) } }, owner);

    const again = connection({ name: "team", declaration: app.connections!["team"]!, app, store, calendarId: "team@example.com", token: () => "t", fetch: remote.fetch, state: saved });
    const report = await again.engine.run();
    again.unguard?.();

    expect(remote.sent.filter((write) => write.method === "DELETE")).toEqual([]);
    for (const write of remote.sent) expect(Object.keys(write.body ?? {}).every((key) => ["start", "end", "recurrence"].includes(key))).toBe(true);
    expect(remote.sent).toContainEqual({ method: "PATCH", id: moved.id, body: { start: { dateTime: at(14) }, end: { dateTime: at(15) } } });
    expect(remote.sent.some((write) => write.id === edited.id)).toBe(false);
    expect(remote.events.has(gone.id)).toBe(true);
    const there = remote.events.get(edited.id)!;
    expect([there["summary"], there["description"], there["attendees"]]).toEqual(["Review", "Agenda", [{ email: "lee@example.com" }]]);
    expect(report.refused).toContainEqual(expect.objectContaining({ localId: localOf(edited.id), error: HELD }));
  });
});
