import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { Store, type AnySchema, type GraviewApp } from "../../src/index.js";
import { busyPass, connection, googleCalendar, type Fetcher } from "../../src/sync/index.js";

/**
 * AN EVENT KEPT AS BUSY (`privateEvents`, "busy" by default): an event its
 * owner marked private or confidential in Google comes in with its times,
 * its day, its repeat and its id, titled "Busy", with no place, notes or
 * guests — unless the connection asks for its details. Whatever came in of
 * it before is cleared, nothing held keeps it, and nothing but a change to
 * its times is ever sent back over the event in Google.
 */

const meetings = (connections: Record<string, unknown>) => ({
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
        notes: { type: "text" },
        guests: { type: "list", of: "string" },
      },
    },
    offsite: {
      fields: { name: { type: "string", required: true }, from: { type: "date" }, to: { type: "date" } },
    },
  },
  acts: {
    "add-meeting": { creates: "meeting" },
    "add-offsite": { creates: "offsite" },
  },
  connections,
});

const calendar = (extra: Record<string, unknown> = {}) => ({
  system: "google-calendar",
  calendar: { env: "TEAM_CALENDAR" },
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
  const merge = (into: Record<string, unknown>, patch: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(patch)) {
      into[key] = value && typeof value === "object" && !Array.isArray(value) && into[key] && typeof into[key] === "object" ? { ...(into[key] as object), ...(value as object) } : value;
    }
    return into;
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
    return answer(200, bare(touch(merge({ ...was }, JSON.parse(init!.body!) as Record<string, unknown>))));
  };
  return {
    fetch,
    events,
    sent,
    add: (event: Record<string, unknown>) => touch({ id: `g${(next += 1)}`, ...event }),
    change: (id: string, patch: Record<string, unknown>) => touch(merge({ ...events.get(id)! }, patch)),
  };
}

function opened(declared: Record<string, unknown>, remote = google(), state?: unknown) {
  const compiled = compileDocument(meetings({ team: declared }));
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const app = compiled.app as GraviewApp<AnySchema>;
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: { nodes: [], edges: [] } });
  const made = connection({ name: "team", declaration: app.connections!["team"]!, app, store, calendarId: "team@example.com", token: () => "t", fetch: remote.fetch, ...(state ? { state: state as never } : {}) });
  const nodes = () => store.graph.allNodes().filter((node) => node.kind === declared["kind"]) as unknown as Record<string, unknown>[];
  const as = { author: { kind: "human" as const, id: "nick" }, intent: "by hand" };
  return { app, store, remote, engine: made.engine, nodes, as };
}

const at = (hour: number) => `2026-11-02T${String(hour).padStart(2, "0")}:00:00Z`;

const dentist = (extra: Record<string, unknown> = {}) => ({
  summary: "Dentist: root canal",
  location: "Clinic on 5th",
  description: "Bring the referral",
  attendees: [{ email: "dr.lee@example.com" }, { email: "nick@example.com", self: true }],
  start: { dateTime: at(9) },
  end: { dateTime: at(10) },
  ...extra,
});

/** Every word of the event's details, which must be nowhere in the app's records or the engine's state. */
const DETAILS = ["Dentist", "root canal", "Clinic", "referral", "dr.lee"];
const carries = (value: unknown) => DETAILS.filter((word) => JSON.stringify(value).includes(word));

const shown = (node: Record<string, unknown>) => ({ name: node["name"], starts: node["starts"], ends: node["ends"], where: node["where"], notes: node["notes"], guests: node["guests"] });

describe("what comes in of an event, by what Google says it shares", () => {
  it("brings an event shared publicly, or as the calendar shares by default, in whole", async () => {
    const { remote, engine, nodes } = opened(calendar());
    remote.add(dentist({ visibility: "public" }));
    remote.add(dentist({ visibility: "default", summary: "Dentist again" }));
    remote.add(dentist({ summary: "Dentist, no word said" }));
    await engine.run();
    expect(nodes().map((node) => [node["name"], node["where"], node["notes"], node["guests"]])).toEqual([
      ["Dentist: root canal", "Clinic on 5th", "Bring the referral", ["dr.lee@example.com", "nick@example.com"]],
      ["Dentist again", "Clinic on 5th", "Bring the referral", ["dr.lee@example.com", "nick@example.com"]],
      ["Dentist, no word said", "Clinic on 5th", "Bring the referral", ["dr.lee@example.com", "nick@example.com"]],
    ]);
  });

  it("brings an event marked private or confidential in as Busy: its times and id kept, nothing of what it is", async () => {
    const { remote, engine, nodes } = opened(calendar());
    const one = remote.add(dentist({ visibility: "private", hangoutLink: "https://meet.example.com/abc", attachments: [{ title: "x-ray.pdf" }] }));
    remote.add(dentist({ visibility: "confidential", start: { dateTime: at(13) }, end: { dateTime: at(14) } }));
    await engine.run();
    expect(nodes().map(shown)).toEqual([
      { name: "Busy", starts: at(9), ends: at(10), where: undefined, notes: undefined, guests: [] },
      { name: "Busy", starts: at(13), ends: at(14), where: undefined, notes: undefined, guests: [] },
    ]);
    // Its Google id is kept, so a change and a delete there still find it.
    expect(engine.snapshot.links[nodes()[0]!["id"] as string]!.id).toBe(one.id);
    expect(carries(nodes())).toEqual([]);
    expect(carries(engine.snapshot)).toEqual([]);
  });

  it("keeps an all-day event's day when it comes in as Busy", async () => {
    const { remote, engine, nodes } = opened({ ...calendar(), kind: "offsite", fields: { summary: "name", start: "from", end: "to" } });
    remote.add({ summary: "Surgery", visibility: "private", start: { date: "2026-11-05" }, end: { date: "2026-11-07" } });
    await engine.run();
    expect(nodes().map((node) => [node["name"], node["from"], node["to"]])).toEqual([["Busy", "2026-11-05", "2026-11-06"]]);
  });

  it("brings it in whole when the connection asks for its details", async () => {
    const { remote, engine, nodes } = opened(calendar({ privateEvents: "details" }));
    remote.add(dentist({ visibility: "private" }));
    await engine.run();
    expect(shown(nodes()[0]!)).toEqual({ name: "Dentist: root canal", starts: at(9), ends: at(10), where: "Clinic on 5th", notes: "Bring the referral", guests: ["dr.lee@example.com", "nick@example.com"] });
  });

  it("refuses a privateEvents that is neither busy nor details", () => {
    const compiled = compileDocument(meetings({ team: calendar({ privateEvents: "some" }) }));
    expect(compiled.findings.filter((finding) => finding.severity === "error").map((finding) => `${finding.code} ${finding.path}`)).toEqual(["shape connections.team.privateEvents"]);
  });
});

describe("an event marked private after it came in", () => {
  it("is cleared to Busy on the next pass, with nothing held of what it was — even a part changed on both sides", async () => {
    const { remote, engine, nodes, store, as } = opened(calendar());
    const one = remote.add(dentist());
    await engine.run();
    const id = nodes()[0]!["id"] as string;
    expect(nodes()[0]!["where"]).toBe("Clinic on 5th");

    // Changed here and there before the pass: a conflict, under the default policy, held for somebody.
    store.apply({ name: "edit-meeting", args: { id, where: "Clinic on 6th", notes: "Bring the referral and the x-ray" } }, as);
    remote.change(one.id, { location: "Clinic on 7th" });
    const held = await engine.run();
    expect(held.conflicts.map((conflict) => "field" in conflict && conflict.field)).toEqual(["where"]);

    remote.change(one.id, { visibility: "private" });
    const cleared = await engine.run();
    expect(shown(nodes()[0]!)).toEqual({ name: "Busy", starts: at(9), ends: at(10), where: undefined, notes: undefined, guests: [] });
    expect(cleared.conflicts).toEqual([]);
    expect(cleared.pushed).toEqual([]);
    expect(carries(nodes())).toEqual([]);
    expect(carries(engine.snapshot)).toEqual([]);
    // Google still has it as its owner wrote it.
    expect(remote.events.get(one.id)!["location"]).toBe("Clinic on 7th");
    expect(remote.events.get(one.id)!["summary"]).toBe("Dentist: root canal");

    // Shared again, it comes back whole.
    remote.change(one.id, { visibility: "default" });
    await engine.run();
    expect(nodes()[0]!["name"]).toBe("Dentist: root canal");
    expect(nodes()[0]!["where"]).toBe("Clinic on 7th");
  });

  it("is read again whole on the first pass after the connection stops asking for details", async () => {
    const first = opened(calendar({ privateEvents: "details" }));
    first.remote.add(dentist({ visibility: "private" }));
    await first.engine.run();
    expect(first.nodes()[0]!["name"]).toBe("Dentist: root canal");

    // The same store and state, the connection now as it is by default, and nothing changed in Google since.
    const compiled = compileDocument(meetings({ team: calendar() }));
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const app = compiled.app as GraviewApp<AnySchema>;
    const again = connection({ name: "team", declaration: app.connections!["team"]!, app, store: first.store, calendarId: "team@example.com", token: () => "t", fetch: first.remote.fetch, state: first.engine.snapshot });
    await again.engine.run();
    expect(first.nodes().map(shown)).toEqual([{ name: "Busy", starts: at(9), ends: at(10), where: undefined, notes: undefined, guests: [] }]);
    expect(carries(again.engine.snapshot)).toEqual([]);
  });

  it("is read again whole from a cursor kept before events were read this way", async () => {
    const asked: (string | null)[] = [];
    const transport = googleCalendar({
      calendarId: "c",
      token: () => "t",
      fetch: async (url) => {
        asked.push(new URL(url).searchParams.get("syncToken"));
        return { ok: true, status: 200, json: async () => ({ items: [], nextSyncToken: "next" }) };
      },
    });
    // A cursor without this reading's stamp is no cursor: the whole calendar is listed.
    expect((await transport.pull("CPDAlvWDx70CEPDAlvWDx70CGAU=")).cursor).toBe("v2b:next");
    await transport.pull("v2b:abc");
    await transport.pull("v2d:abc");
    expect(asked).toEqual([null, "abc", null]);
  });
});

describe("a recurring event marked private", () => {
  it("brings the series and an instance of it in as Busy, each with its own id, the instance judged by its series", async () => {
    const { remote, engine, nodes } = opened(calendar());
    const series = remote.add(dentist({ visibility: "private", recurrence: ["RRULE:FREQ=WEEKLY;BYDAY=MO"] }));
    remote.add(dentist({ id: `${series.id}_20261109T090000Z`, recurringEventId: series.id, originalStartTime: { dateTime: "2026-11-09T09:00:00Z" }, start: { dateTime: "2026-11-09T11:00:00Z" }, end: { dateTime: "2026-11-09T12:00:00Z" } }));
    await engine.run();
    expect(nodes().map((node) => [node["name"], node["starts"]])).toEqual([["Busy", at(9)], ["Busy", "2026-11-09T11:00:00Z"]]);
    expect(Object.values(engine.snapshot.links).map((link) => link.id)).toEqual([series.id, `${series.id}_20261109T090000Z`]);
    expect(carries(nodes())).toEqual([]);

    // An instance that changes later, its series not in that pull, is still read as its series is.
    remote.change(`${series.id}_20261109T090000Z`, { location: "Clinic on 9th" });
    await engine.run();
    expect(carries(nodes())).toEqual([]);
  });

  it("keeps a weekly record's rule when its series comes in as Busy", async () => {
    const weekly = {
      format: "graview-document",
      formatVersion: 2,
      name: "Week",
      brand: { timeZone: "UTC" },
      kinds: { slot: { fields: { name: { type: "string", required: true }, day: { type: "enum", options: ["monday", "tuesday"] }, from: { type: "string" }, to: { type: "string" }, where: { type: "string" } } } },
      acts: { "add-slot": { creates: "slot" } },
      connections: { team: { system: "google-calendar", calendar: "c", kind: "slot", fields: { summary: "name", start: "from", end: "to", days: "day", location: "where" }, direction: "both" } },
    };
    const compiled = compileDocument(weekly);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const app = compiled.app as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: { nodes: [], edges: [] } });
    const remote = google();
    const made = connection({ name: "team", declaration: app.connections!["team"]!, app, store, calendarId: "c", token: () => "t", fetch: remote.fetch, now: () => new Date("2026-11-01T00:00:00Z") });
    remote.add({ summary: "Therapy", location: "Room 4", visibility: "private", recurrence: ["RRULE:FREQ=WEEKLY;BYDAY=TU"], start: { dateTime: "2026-11-03T15:00:00Z", timeZone: "UTC" }, end: { dateTime: "2026-11-03T16:00:00Z", timeZone: "UTC" } });
    await made.engine.run();
    const [slot] = store.graph.allNodes() as unknown as Record<string, unknown>[];
    expect([slot!["name"], slot!["day"], slot!["from"], slot!["to"], slot!["where"]]).toEqual(["Busy", "tuesday", "15:00", "16:00", undefined]);
  });
});

describe("nothing of Busy is sent back over the event in Google", () => {
  it("sends nothing on the pass that brings it in, and only its times when its times change here", async () => {
    const { remote, engine, nodes, store, as } = opened(calendar());
    const one = remote.add(dentist({ visibility: "private" }));
    await engine.run();
    expect((await engine.run()).pushed).toEqual([]);
    expect(remote.sent).toEqual([]);

    const id = nodes()[0]!["id"] as string;
    store.apply({ name: "edit-meeting", args: { id, starts: at(11), ends: at(12) } }, as);
    const moved = await engine.run();
    expect(moved.pushed).toEqual([id]);
    expect(remote.sent).toEqual([{ method: "PATCH", id: one.id, body: { start: { dateTime: at(11) }, end: { dateTime: at(12) } } }]);
    const there = remote.events.get(one.id)!;
    expect([there["summary"], there["location"], there["description"], there["attendees"]]).toEqual(["Dentist: root canal", "Clinic on 5th", "Bring the referral", dentist()["attendees"]]);
    expect(there["start"]).toEqual({ dateTime: at(11) });
    // Its own write comes back as an echo, and nothing more is sent.
    const quiet = await engine.run();
    expect([quiet.pushed, quiet.applied]).toEqual([[], []]);
  });

  it("refuses an act here that would change what it is, and an undo that would put back what it was", async () => {
    const { remote, engine, nodes, store, as } = opened(calendar());
    const one = remote.add(dentist());
    await engine.run();
    remote.change(one.id, { visibility: "private" });
    await engine.run();
    const id = nodes()[0]!["id"] as string;

    expect(() => store.apply({ name: "edit-meeting", args: { id, name: "Dentist" } }, as)).toThrow(/kept as Busy here: only its times can be changed/);
    expect(() => store.apply({ name: "edit-meeting", args: { id, guests: ["someone@example.com"] } }, as)).toThrow(/kept as Busy/);
    expect(store.permits({ name: "edit-meeting", args: { id, where: "Home" } }, as.author).ok).toBe(false);
    expect(store.permits({ name: "edit-meeting", args: { id, starts: at(11) } }, as.author).ok).toBe(true);

    // Taking back the pass that cleared it, or restoring to before it, would put the details back here: refused.
    const clearing = store.log.all().filter((op) => op.author.kind === "system").at(-1)!;
    expect(() => store.undo(clearing.batch, as)).toThrow(/kept as Busy/);
    expect(carries(nodes())).toEqual([]);
    expect(remote.sent).toEqual([]);
  });

  it("never deletes it in Google when its record is removed here", async () => {
    const { remote, engine, nodes, store, as } = opened(calendar());
    const one = remote.add(dentist({ visibility: "private" }));
    await engine.run();
    store.apply({ name: "remove-meeting", args: { id: nodes()[0]!["id"] } }, as);
    const report = await engine.run();
    expect(report.refused).toEqual([]);
    expect(report.said).toEqual(["Removed Busy from this app only: it stays in Google Calendar"]);
    expect(remote.sent).toEqual([]);
    expect(remote.events.get(one.id)!["status"]).toBeUndefined();
  });

  it("sends only its times even through an engine nothing guards, saying what it held", async () => {
    const remote = google();
    const one = remote.add(dentist({ visibility: "private" }));
    const transport = googleCalendar({ calendarId: "c", token: () => "t", fetch: remote.fetch });
    const acks = await transport.push([
      { resource: "events", id: one.id, localId: "m", busy: true, version: one.etag, fields: { summary: "Busy", location: null, description: null, attendees: [], "start.dateTime": at(9), "end.dateTime": at(10) }, changed: ["summary", "attendees"] },
    ]);
    expect(acks).toEqual([{ localId: "m", id: one.id, version: one.etag, held: "This event is kept as Busy here: only a change to its times is sent to Google Calendar" }]);
    expect(remote.sent).toEqual([]);
    expect(remote.events.get(one.id)!["attendees"]).toEqual(dentist()["attendees"]);
  });
});

describe("a pass that only keeps events as Busy, for a connection that no longer runs", () => {
  it("clears each record whose event is shared as busy only, sends nothing, and leaves the cursor as it was", async () => {
    const first = opened(calendar({ privateEvents: "details" }));
    first.remote.add(dentist({ visibility: "private" }));
    first.remote.add({ summary: "Standup", visibility: "public", start: { dateTime: at(8) }, end: { dateTime: at(9) } });
    await first.engine.run();
    const standup = first.nodes().find((node) => node["name"] === "Standup")!;
    // Owed to Google, and not sent by this pass.
    first.store.apply({ name: "edit-meeting", args: { id: standup["id"], where: "Room 2" } }, first.as);
    const before = first.engine.snapshot;

    const compiled = compileDocument(meetings({ team: { ...calendar(), paused: true } }));
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const app = compiled.app as GraviewApp<AnySchema>;
    const { report, unguard } = await busyPass({ name: "team", declaration: app.connections!["team"]!, app, store: first.store, calendarId: "team@example.com", token: () => "t", fetch: first.remote.fetch, state: before });
    expect(first.nodes().map((node) => [node["name"], node["where"]])).toEqual([["Busy", undefined], ["Standup", "Room 2"]]);
    expect(carries(first.nodes())).toEqual([]);
    expect(carries(report.state)).toEqual([]);
    expect([report.pushed, first.remote.sent]).toEqual([[], []]);
    // No cursor, so the connection's own next pass reads the calendar whole; what it owes is as it was.
    expect(report.state.cursor ?? "").toBe("");
    expect(report.state.outbox).toEqual(before.outbox);
    expect(report.state.lastPass).toEqual(before.lastPass);
    // Held to it while it is kept as Busy, until the host lets go.
    const busy = first.nodes()[0]!["id"];
    expect(() => first.store.apply({ name: "edit-meeting", args: { id: busy, name: "Dentist" } }, first.as)).toThrow(/kept as Busy/);
    unguard();
  });
});

describe("the guests of an event kept as Busy, through a relation to the people", () => {
  it("takes its links here away, never takes a guest off the event in Google, and refuses a link made here", async () => {
    const raw = {
      format: "graview-document",
      formatVersion: 2,
      name: "Home",
      kinds: {
        person: { fields: { name: { type: "string", required: true }, emails: { type: "list", of: "string" }, inviteMe: { type: "boolean" } } },
        event: { fields: { name: { type: "string", required: true }, starts: { type: "datetime" }, ends: { type: "datetime" } }, edges: { who: { to: ["person"] } } },
      },
      acts: { "add-person": { creates: "person" }, "add-event": { creates: "event" } },
      connections: { cal: { system: "google-calendar", calendar: "c", kind: "event", fields: { summary: "name", start: "starts", end: "ends", guests: { via: "who" } }, direction: "both" } },
    };
    const compiled = compileDocument(raw);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const app = compiled.app as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: { nodes: [], edges: [] } });
    const remote = google();
    const made = connection({ name: "cal", declaration: app.connections!["cal"]!, app, store, calendarId: "c", token: () => "t", fetch: remote.fetch });
    const as = { author: { kind: "human" as const, id: "nick" }, intent: "by hand" };
    store.apply({ name: "add-person", args: { id: "person:ben", name: "Ben", emails: ["ben@example.com"], inviteMe: true } }, as);
    store.apply({ name: "add-person", args: { id: "person:ana", name: "Ana", emails: ["ana@example.com"], inviteMe: true } }, as);
    const one = remote.add({ summary: "Checkup", attendees: [{ email: "ben@example.com" }, { email: "dr.lee@example.com" }], start: { dateTime: at(9) }, end: { dateTime: at(10) } });
    await made.engine.run();
    const id = (store.graph.allNodes().find((node) => node.kind === "event") as unknown as { id: string }).id;
    expect(store.graph.out(id, "who").map((person) => person.id)).toEqual(["person:ben"]);

    remote.change(one.id, { visibility: "private" });
    await made.engine.run();
    expect(store.graph.out(id, "who")).toEqual([]);
    expect(carries(made.engine.snapshot)).toEqual([]);
    expect(() => store.apply({ name: "connect-event-who", args: { id, to: "person:ana" } }, as)).toThrow(/kept as Busy/);
    expect(store.permits({ name: "connect-event-who", args: { id, to: "person:ana" } }, as.author).ok).toBe(false);

    store.apply({ name: "edit-event", args: { id, starts: at(11), ends: at(12) } }, as);
    const moved = await made.engine.run();
    expect(moved.guests ?? []).toEqual([]);
    expect(remote.sent.map((write) => write.body)).toEqual([{ start: { dateTime: at(11) }, end: { dateTime: at(12) } }]);
    expect(remote.events.get(one.id)!["attendees"]).toEqual([{ email: "ben@example.com" }, { email: "dr.lee@example.com" }]);
  });
});

describe("what holds when a part of it is refused, or Google lists only the series", () => {
  it("clears each part this store takes alone when it refuses the change whole, and says what it refused", async () => {
    const strict = meetings({ team: calendar() }) as { kinds: { meeting: { fields: Record<string, unknown> } } };
    strict.kinds.meeting.fields["where"] = { type: "string", required: true };
    const compiled = compileDocument(strict);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const app = compiled.app as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: { nodes: [], edges: [] } });
    const remote = google();
    const made = connection({ name: "team", declaration: app.connections!["team"]!, app, store, calendarId: "c", token: () => "t", fetch: remote.fetch });
    const one = remote.add(dentist());
    await made.engine.run();
    remote.change(one.id, { visibility: "private" });
    const report = await made.engine.run();
    const [node] = store.graph.allNodes() as unknown as Record<string, unknown>[];
    expect([node!["name"], node!["notes"], node!["guests"]]).toEqual(["Busy", undefined, []]);
    // The place a meeting must have stays, said; nothing of it is sent, and nothing more can be changed here.
    expect(node!["where"]).toBe("Clinic on 5th");
    expect(report.refused.length).toBeGreaterThan(0);
    expect(made.engine.snapshot.links[node!["id"] as string]!.busy).toBe(true);
    expect((await made.engine.run()).pushed).toEqual([]);
    expect(remote.sent).toEqual([]);
  });

  it("reads an instance kept here again when only its series comes in as Busy", async () => {
    const { remote, engine, nodes } = opened(calendar());
    const series = remote.add(dentist({ recurrence: ["RRULE:FREQ=WEEKLY;BYDAY=MO"] }));
    remote.add(dentist({ id: `${series.id}_20261109T090000Z`, recurringEventId: series.id, start: { dateTime: "2026-11-09T11:00:00Z" }, end: { dateTime: "2026-11-09T12:00:00Z" } }));
    await engine.run();
    expect(nodes().map((node) => node["name"])).toEqual(["Dentist: root canal", "Dentist: root canal"]);
    // Only the series changes in Google: its instance is not listed, and is read again.
    remote.change(series.id, { visibility: "private" });
    await engine.run();
    expect(nodes().map((node) => [node["name"], node["starts"]])).toEqual([["Busy", at(9)], ["Busy", "2026-11-09T11:00:00Z"]]);
    expect(carries(nodes())).toEqual([]);
  });

  it("sends only the times of a record kept as Busy, whatever the transport reads now", async () => {
    const remote = google();
    const one = remote.add(dentist({ visibility: "private" }));
    const transport = googleCalendar({ calendarId: "c", token: () => "t", fetch: remote.fetch, privateEvents: "details" });
    await transport.push([{ resource: "events", id: one.id, localId: "m", busy: true, fields: { summary: "Busy", attendees: [], "start.dateTime": at(11), "end.dateTime": at(12) }, changed: ["start.dateTime", "end.dateTime"] }]);
    expect(remote.sent.map((write) => write.body)).toEqual([{ start: { dateTime: at(11) }, end: { dateTime: at(12) } }]);
  });

  it("keeps a second connection's hold on the store when the first lets go", async () => {
    const { remote, engine, nodes, store, app, as } = opened(calendar());
    remote.add(dentist({ visibility: "private" }));
    await engine.run();
    const other = connection({ name: "team", declaration: app.connections!["team"]!, app, store, calendarId: "c", token: () => "t", fetch: remote.fetch, state: engine.snapshot });
    // The first connection's hold, taken back, leaves the second's standing.
    const first = connection({ name: "first", declaration: app.connections!["team"]!, app, store, calendarId: "c", token: () => "t", fetch: remote.fetch });
    first.unguard?.();
    void other;
    expect(() => store.apply({ name: "edit-meeting", args: { id: nodes()[0]!["id"], name: "Dentist" } }, as)).toThrow(/kept as Busy/);
  });

  it("changes only the times of a record kept as Busy when a form sends its empty parts too", async () => {
    const { remote, engine, nodes, store, as } = opened(calendar());
    remote.add(dentist({ visibility: "private" }));
    await engine.run();
    const id = nodes()[0]!["id"];
    expect(store.permits({ name: "edit-meeting", args: { id, name: "Busy", where: "", notes: "", guests: [], starts: at(11) } }, as.author).ok).toBe(true);
  });
});
