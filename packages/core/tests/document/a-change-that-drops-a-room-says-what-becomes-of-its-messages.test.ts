import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyPatch, compileDocumentWithoutCheck, losesData, planMigration, readDocument, type GraviewDocument, type StoredGraph } from "../../src/document/index.js";
import { UNSET, validateGraph } from "../../src/index.js";
import { withTalk } from "../../src/rooms/talk.js";

/*
 * A CHANGE THAT DROPS A ROOM SAYS WHAT BECOMES OF ITS MESSAGES, AND WHAT IT
 * LEAVES STILL FITS (Graview HQ feature:f-dropped-room-keeps-messages). A
 * message's room is one of the rooms the app declares, so one said in a room
 * the new declaration no longer has would fail the message kind's room
 * field, and a host that validates the result refuses the change. Nobody
 * can read a room the app no longer has, so its messages are taken out in
 * the same op, counted, said, and brought back if the change is undone.
 */

const vendors = readDocument(JSON.parse(readFileSync(new URL("./fixtures/vendors.gdd.json", import.meta.url), "utf8"))).document!;
const before = applyPatch(vendors, [
  { op: "add", path: "/rooms", value: { "vendor-talk": { title: "Comments", about: "vendor" }, planning: { title: "Planning" } } },
]);
const after = applyPatch(before, [{ op: "remove", path: "/rooms/planning" }]) as GraviewDocument;

const comment = { id: "message:c1", kind: "message", room: "vendor-talk", about: "vendor:barn", body: "They have a cancellation clause.", author: "person:ann", authorKind: "human", at: "2026-12-01T10:00:00.000Z" };
const asked = { id: "message:a1", kind: "message", room: "~asks", body: "Which venue is cheaper?", author: "person:ann", authorKind: "human", at: "2026-12-02T09:00:00.000Z", asker: "person:ann", door: "seat" };
const call = { id: "message:p1", kind: "message", room: "planning", body: "Budget call on Friday.", author: "person:ann", authorKind: "human", at: "2026-12-03T09:00:00.000Z" };
const answer = { id: "message:p2", kind: "message", room: "planning", body: "Friday works.", author: "person:bo", authorKind: "human", at: "2026-12-03T10:00:00.000Z", replyTo: "message:p1" };
const gone = { id: "message:p3", kind: "message", room: "planning", body: "", author: "person:bo", authorKind: "human", at: "2026-12-03T11:00:00.000Z", removed: true };

const graph: StoredGraph = {
  nodes: [
    { id: "category:venue", kind: "category", name: "Venue", budget: 10000 },
    { id: "vendor:barn", kind: "vendor", name: "The Barn", status: "booked", quote: 8000 },
    comment,
    asked,
    call,
    answer,
    gone,
  ],
  edges: [
    { kind: "fills", from: "vendor:barn", to: "category:venue" },
    { kind: "pinned", from: "message:p1", to: "vendor:barn" },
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

/** What `validateGraph` finds wrong with a message in the result, against the new declaration. */
function misfitMessages(document: GraviewDocument, result: StoredGraph, options: { readonly hostTalk?: boolean } = {}) {
  const compiled = compileDocumentWithoutCheck(document);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  // A host that folds its standard rooms in beside the app's validates against those too.
  const app = options.hostTalk ? withTalk(compiled.app as never, true) : compiled.app;
  const messages = new Set(result.nodes.filter((n) => n["kind"] === "message").map((n) => String(n["id"])));
  return validateGraph(app as never, result as never).filter((finding) => finding.id !== undefined && messages.has(finding.id));
}

const ids = (result: StoredGraph) => result.nodes.map((n) => String(n["id"]));

describe("a change that drops a room says what becomes of its messages", () => {
  it("says in words that a dropped room's messages are taken out with it, counts them, and calls the change breaking", () => {
    const plan = planMigration(before, after, graph);
    expect(plan.words).toContain('2 messages in the removed room "Planning" are taken out with it; nobody could read them without the room, and undoing the change brings them back.');
    expect(plan.words.some((sentence) => sentence.includes("is kept; it shows again with the room"))).toBe(false);
    expect(plan.counts.talkRemoved).toBe(2);
    expect(losesData(plan)).toBe(true);
  });

  it("leaves no message that fails the room field of the new declaration", () => {
    // Without the plan, the store as it stands would not fit: the room field is what fails.
    const unplanned = misfitMessages(after, graph);
    expect(unplanned.map((finding) => finding.detail)).toContain("room");
    const plan = planMigration(before, after, graph);
    expect(misfitMessages(after, applied(graph, plan.primitives))).toEqual([]);
  });

  it("once applied, the dropped room's messages and their links are gone and every other message is where it was", () => {
    const plan = planMigration(before, after, graph);
    const result = applied(graph, plan.primitives);
    expect(ids(result)).not.toContain(call.id);
    expect(ids(result)).not.toContain(answer.id);
    expect(ids(result)).not.toContain(gone.id);
    expect(result.edges.some((edge) => edge.from === call.id)).toBe(false);
    expect(result.nodes.find((n) => n["id"] === comment.id)).toEqual(comment);
    expect(result.nodes.find((n) => n["id"] === asked.id)).toEqual(asked);
    expect(ids(result)).toContain("vendor:barn");
  });

  it("a room the host folds in under the same id does not take the app's room's messages: they are taken out, and what is left fits the host's rooms too", () => {
    // The app's own whole-app room leaves the host's standard "everyone" out; once it goes, the host's comes back, with the host's readers.
    const own = applyPatch(vendors, [{ op: "add", path: "/rooms", value: { everyone: { title: "All hands", read: ["owner"] }, crew: { title: "Crew" } } }]);
    const dropped = applyPatch(own, [{ op: "remove", path: "/rooms/everyone" }]) as GraviewDocument;
    const said = { ...call, id: "message:e1", room: "everyone" };
    const stored = { nodes: [...graph.nodes.slice(0, 2), said], edges: [] };
    const plan = planMigration(own, dropped, stored);
    expect(plan.words).toContain('1 message in the removed room "All hands" is taken out with it; nobody could read it without the room, and undoing the change brings it back.');
    const result = applied(stored, plan.primitives);
    expect(ids(result)).not.toContain(said.id);
    expect(misfitMessages(dropped, result, { hostTalk: true })).toEqual([]);
    expect(misfitMessages(after, applied(graph, planMigration(before, after, graph).primitives), { hostTalk: true })).toEqual([]);
  });

  it("a taken-out message's pictures stay held, since undoing the change brings the message back", () => {
    const picture = { href: "/graview/files/3f9a.png", name: "screenshot.png", type: "image/png", bytes: 48_213 };
    const stored = { nodes: [...graph.nodes.slice(0, 2), { ...call, pictures: [picture] }], edges: [] };
    const plan = planMigration(before, after, stored);
    expect(plan.counts.talkRemoved).toBe(1);
    expect(plan.files).toEqual([]);
    expect(plan.words.some((sentence) => sentence.includes("file"))).toBe(false);
  });

  it("every link of a taken-out message goes with it unsaid, whatever its relation", () => {
    // A link whose relation the app declares too, from a vendor to the message.
    const stored = { nodes: graph.nodes, edges: [...graph.edges, { kind: "fills", from: "vendor:barn", to: call.id }] };
    const plan = planMigration(before, after, stored);
    expect(plan.counts.removedEdges).toBe(0);
    expect(plan.words.some((sentence) => sentence.includes("link"))).toBe(false);
    const result = applied(stored, plan.primitives);
    expect(result.edges.some((edge) => edge.from === call.id || edge.to === call.id)).toBe(false);
  });

  it("a room that held only removed messages is dropped without calling the change breaking", () => {
    const stored = { nodes: [...graph.nodes.slice(0, 2), gone], edges: [] };
    const plan = planMigration(before, after, stored);
    expect(plan.primitives.map((p) => (p as { op: string }).op)).toEqual(["remove-node"]);
    expect(plan.words).toEqual([]);
    expect(losesData(plan)).toBe(false);
  });
});
