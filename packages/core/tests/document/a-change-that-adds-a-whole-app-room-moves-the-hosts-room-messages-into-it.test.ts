import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyPatch, compileDocumentWithoutCheck, losesData, planMigration, readDocument, type GraviewDocument, type StoredGraph } from "../../src/document/index.js";
import { UNSET, validateGraph } from "../../src/index.js";
import { withTalk } from "../../src/rooms/talk.js";

/*
 * A CHANGE THAT ADDS THE APP'S OWN ROOM FOR THE WHOLE APP TAKES IN WHAT WAS
 * SAID IN THE HOST'S (Graview HQ feature:f-host-room-messages-fit-after-change).
 * With its host's talk on, an app with no room for the whole app of its own
 * talks in the host's standard "everyone" room. Once a change adds one,
 * `talkRooms` leaves "everyone" out, so a message said there no longer fits
 * the message kind's room field, and a host that validates the result
 * refuses the change. Handed the host's talk, the plan moves those messages
 * into the room that takes its place, and says so; handed nothing, it is the
 * plan it always was.
 */

const vendors = readDocument(JSON.parse(readFileSync(new URL("./fixtures/vendors.gdd.json", import.meta.url), "utf8"))).document!;
const withTeam = applyPatch(vendors, [{ op: "add", path: "/rooms", value: { team: { title: "Team" } } }]) as GraviewDocument;

const hello = { id: "message:e1", kind: "message", room: "everyone", body: "Welcome, everybody.", author: "person:ann", authorKind: "human", at: "2026-12-01T10:00:00.000Z" };
const reply = { id: "message:e2", kind: "message", room: "everyone", body: "Thanks!", author: "person:bo", authorKind: "human", at: "2026-12-01T10:05:00.000Z", replyTo: "message:e1" };
const gone = { id: "message:e3", kind: "message", room: "everyone", body: "", author: "person:bo", authorKind: "human", at: "2026-12-01T10:06:00.000Z", removed: true };
const comment = { id: "message:c1", kind: "message", room: "comments", about: "vendor:barn", body: "They have a cancellation clause.", author: "person:ann", authorKind: "human", at: "2026-12-02T10:00:00.000Z" };
const request = { id: "message:o1", kind: "message", room: "owners", body: "Could we track deposits?", author: "person:bo", authorKind: "human", at: "2026-12-03T09:00:00.000Z", asker: "person:bo", intent: "request" };

const graph: StoredGraph = {
  nodes: [{ id: "category:venue", kind: "category", name: "Venue", budget: 10000 }, { id: "vendor:barn", kind: "vendor", name: "The Barn", status: "booked", quote: 8000 }, hello, reply, gone, comment, request],
  edges: [
    { kind: "fills", from: "vendor:barn", to: "category:venue" },
    { kind: "pinned", from: "message:e1", to: "vendor:barn" },
  ],
};

/** A schema-free fold of primitives, so the test checks the result against the new declaration itself. */
function applied(start: StoredGraph, primitives: readonly unknown[]): StoredGraph {
  const nodes = new Map(start.nodes.map((n) => [String(n["id"]), { ...n }]));
  const edges = new Map(start.edges.map((e) => [`${e.kind}|${e.from}|${e.to}`, e]));
  for (const one of primitives as { op: string; node?: Record<string, unknown>; edge?: { kind: string; from: string; to: string }; id?: string; after?: Record<string, unknown> }[]) {
    if (one.op === "patch-node") {
      const n = nodes.get(one.id!)!;
      for (const [k, v] of Object.entries(one.after!)) if (v === UNSET || v === undefined) delete n[k];
      else n[k] = v;
    } else if (one.op === "remove-node") nodes.delete(String(one.node!["id"]));
    else if (one.op === "add-node") nodes.set(String(one.node!["id"]), { ...one.node! });
    else if (one.op === "remove-edge") edges.delete(`${one.edge!.kind}|${one.edge!.from}|${one.edge!.to}`);
    else if (one.op === "add-edge") edges.set(`${one.edge!.kind}|${one.edge!.from}|${one.edge!.to}`, one.edge!);
  }
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}

/** What `validateGraph` finds wrong with a message in the result, against the new declaration with the host's standard rooms folded in. */
function misfitMessages(document: GraviewDocument, result: StoredGraph) {
  const compiled = compileDocumentWithoutCheck(document);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const app = withTalk(compiled.app as never, true);
  const messages = new Set(result.nodes.filter((n) => n["kind"] === "message").map((n) => String(n["id"])));
  return validateGraph(app as never, result as never).filter((finding) => finding.id !== undefined && messages.has(finding.id));
}

const node = (result: StoredGraph, id: string) => result.nodes.find((n) => n["id"] === id);
const messageOps = (plan: ReturnType<typeof planMigration>) => plan.primitives.filter((p) => String((p as { id?: string }).id ?? (p as { node?: { id?: string } }).node?.id ?? "").startsWith("message:"));

describe("a change that adds a whole-app room moves the host's room's messages into it", () => {
  it("without the plan, the host's everyone messages fail the room field once the app has a whole-app room of its own", () => {
    expect(misfitMessages(withTeam, graph).map((finding) => finding.detail)).toContain("room");
  });

  it("handed the host's talk, the plan moves the everyone messages into the new room, says so, and loses nothing", () => {
    const plan = planMigration(vendors, withTeam, graph, { talk: true });
    expect(plan.words).toContain('2 messages in the host\'s room "Everyone" are moved into "Team", the app\'s own room for the whole app, which takes its place.');
    expect(plan.counts.talkMoved).toBe(2);
    expect(plan.counts.talkRemoved).toBe(0);
    expect(losesData(plan)).toBe(false);
  });

  it("the result validates against the new declaration with the host's talk folded in, every message kept and its links with it", () => {
    const plan = planMigration(vendors, withTeam, graph, { talk: true });
    const result = applied(graph, plan.primitives);
    expect(misfitMessages(withTeam, result)).toEqual([]);
    expect(node(result, hello.id)).toEqual({ ...hello, room: "team" });
    expect(node(result, reply.id)).toEqual({ ...reply, room: "team" });
    expect(node(result, gone.id)).toEqual({ ...gone, room: "team" });
    expect(node(result, comment.id)).toEqual(comment);
    expect(node(result, request.id)).toEqual(request);
    expect(result.edges).toContainEqual({ kind: "pinned", from: "message:e1", to: "vendor:barn" });
  });

  it("of several new whole-app rooms, the messages go to one everybody reads", () => {
    const two = applyPatch(vendors, [{ op: "add", path: "/rooms", value: { staff: { title: "Staff", read: ["owner"] }, team: { title: "Team" } } }]) as GraviewDocument;
    const result = applied(graph, planMigration(vendors, two, graph, { talk: true }).primitives);
    expect(node(result, hello.id)?.["room"]).toBe("team");
    expect(misfitMessages(two, result)).toEqual([]);
  });

  it("a room to the owners of the app's own takes in what was said in the host's", () => {
    const desk = applyPatch(vendors, [{ op: "add", path: "/rooms", value: { desk: { title: "Front desk", to: "owners" } } }]) as GraviewDocument;
    const plan = planMigration(vendors, desk, graph, { talk: true });
    expect(plan.words).toContain('1 message in the host\'s room "To the owners" is moved into "Front desk", the app\'s own room to the owners, which takes its place.');
    const result = applied(graph, plan.primitives);
    expect(node(result, request.id)).toEqual({ ...request, room: "desk" });
    expect(node(result, hello.id)).toEqual(hello);
    expect(misfitMessages(desk, result)).toEqual([]);
  });

  it("each of the host's rooms hands its messages to the room that stands for it, never to a thread", () => {
    const three = applyPatch(vendors, [{ op: "add", path: "/rooms", value: { "vendor-talk": { title: "About this vendor", about: "vendor" }, desk: { title: "Front desk", to: "owners" }, team: { title: "Team" } } }]) as GraviewDocument;
    const plan = planMigration(vendors, three, graph, { talk: true });
    const result = applied(graph, plan.primitives);
    expect(node(result, hello.id)?.["room"]).toBe("team");
    expect(node(result, request.id)?.["room"]).toBe("desk");
    expect(node(result, comment.id)).toEqual(comment);
    expect(plan.counts.talkMoved).toBe(3);
    expect(misfitMessages(three, result)).toEqual([]);
  });

  it("an app room that takes a host room's word for another purpose does not show its messages to the new room's readers: they are taken out, and said", () => {
    // "owners" becomes a room for the whole app: a request only its sender and the owners saw would be read by everybody.
    const taken = applyPatch(vendors, [{ op: "add", path: "/rooms", value: { owners: { title: "Owners' lounge" } } }]) as GraviewDocument;
    const plan = planMigration(vendors, taken, graph, { talk: true });
    expect(plan.words).toContain('1 message in the host\'s room "To the owners" is taken out: the app\'s own rooms leave it out now and none stands in for it; undoing the change brings it back.');
    expect(plan.words).toContain('2 messages in the host\'s room "Everyone" are moved into "Owners\' lounge", the app\'s own room for the whole app, which takes its place.');
    expect(plan.counts.talkRemoved).toBe(1);
    expect(losesData(plan)).toBe(true);
    const result = applied(graph, plan.primitives);
    expect(node(result, request.id)).toBeUndefined();
    expect(node(result, hello.id)?.["room"]).toBe("owners");
    expect(misfitMessages(taken, result)).toEqual([]);
  });

  it("an app room for the whole app that takes the word of the host's thread does not show its comments to everybody: they are taken out, and said", () => {
    const taken = applyPatch(vendors, [{ op: "add", path: "/rooms", value: { comments: { title: "Comments" } } }]) as GraviewDocument;
    const plan = planMigration(vendors, taken, graph, { talk: true });
    expect(plan.words).toContain('1 message in the host\'s room "Comments" is taken out: the app\'s own rooms leave it out now and none stands in for it; undoing the change brings it back.');
    const result = applied(graph, plan.primitives);
    expect(node(result, comment.id)).toBeUndefined();
    expect(node(result, hello.id)?.["room"]).toBe("comments");
    expect(misfitMessages(taken, result)).toEqual([]);
  });

  it("an app thread on any record under the host's word keeps its comments where they are", () => {
    const same = applyPatch(vendors, [{ op: "add", path: "/rooms", value: { comments: { title: "Notes", about: "*" } } }]) as GraviewDocument;
    expect(messageOps(planMigration(vendors, same, graph, { talk: true }))).toEqual([]);
  });

  it("an app room that takes a host room's word for the same purpose keeps its messages where they are", () => {
    const same = applyPatch(vendors, [{ op: "add", path: "/rooms", value: { everyone: { title: "All of us" } } }]) as GraviewDocument;
    const plan = planMigration(vendors, same, graph, { talk: true });
    expect(messageOps(plan)).toEqual([]);
    expect(plan.words).toEqual([]);
  });

  it("a change that adds no whole-app room leaves the everyone messages alone", () => {
    const thread = applyPatch(vendors, [{ op: "add", path: "/rooms", value: { "vendor-talk": { title: "About this vendor", about: "vendor" } } }]) as GraviewDocument;
    const plan = planMigration(vendors, thread, graph, { talk: true });
    expect(messageOps(plan)).toEqual([]);
    expect(plan.words).toEqual([]);
    expect(plan.counts.talkMoved).toBe(0);
    expect(misfitMessages(thread, applied(graph, plan.primitives))).toEqual([]);
  });

  it("without the host's talk the plan is as it was: no message moved, nothing said of them", () => {
    const plan = planMigration(vendors, withTeam, graph);
    expect(messageOps(plan)).toEqual([]);
    expect(plan.words).toEqual([]);
    expect(plan.counts.talkMoved).toBe(0);
    expect(planMigration(vendors, withTeam, graph, { talk: false })).toEqual(plan);
  });
});
