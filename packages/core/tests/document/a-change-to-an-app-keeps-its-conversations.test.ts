import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyPatch, compileDocumentWithoutCheck, losesData, planMigration, readDocument, type GraviewDocument } from "../../src/document/index.js";

/*
 * A CHANGE TO AN APP KEEPS WHAT ITS PEOPLE SAID (Graview HQ
 * feature:f-app-change-keeps-messages). A comment on a record and a
 * conversation with the app's AI are records of the framework's own kind,
 * `message`, which the store folds in and no document declares. A change to
 * the app plans over the whole store, messages included; it must keep them,
 * and must not call itself breaking because they are there.
 */

const vendors = readDocument(JSON.parse(readFileSync(new URL("./fixtures/vendors.gdd.json", import.meta.url), "utf8"))).document!;
const withComments = applyPatch(vendors, [{ op: "add", path: "/rooms", value: { "vendor-talk": { title: "Comments", about: "vendor" } } }]);

const comment = { id: "message:c1", kind: "message", room: "vendor-talk", about: "vendor:barn", body: "They have a cancellation clause.", author: "person:ann", authorName: "Ann", authorKind: "human", at: "2026-12-01T10:00:00.000Z" };
const reply = { id: "message:c2", kind: "message", room: "vendor-talk", about: "vendor:barn", body: "Read it, it's fine.", author: "person:bo", authorName: "Bo", authorKind: "human", at: "2026-12-01T11:00:00.000Z", replyTo: "message:c1" };
const asked = { id: "message:a1", kind: "message", room: "~asks", body: "Which venue is cheaper?", author: "person:ann", authorKind: "human", at: "2026-12-02T09:00:00.000Z", asker: "person:ann", door: "seat" };
const answered = { id: "message:a2", kind: "message", room: "~asks", about: "category:venue", body: "The Barn, at 8,000.", author: "agent:ai", authorKind: "agent", at: "2026-12-02T09:00:05.000Z", asker: "person:ann", door: "seat", replyTo: "message:a1", outcome: "answered" };

const graph = {
  nodes: [
    { id: "category:venue", kind: "category", name: "Venue", budget: 10000 },
    { id: "vendor:barn", kind: "vendor", name: "The Barn", status: "booked", quote: 8000 },
    comment,
    reply,
    asked,
    answered,
  ],
  edges: [{ kind: "fills", from: "vendor:barn", to: "category:venue" }],
};

const messages = [comment, reply, asked, answered];
const touched = (plan: ReturnType<typeof planMigration>) =>
  plan.primitives.filter((p) => {
    const one = p as { op: string; id?: string; node?: { id: string }; edge?: { from: string; to: string } };
    const ids = [one.id, one.node?.id, one.edge?.from, one.edge?.to];
    return messages.some((message) => ids.includes(message.id));
  });

describe("a change to an app keeps what its people said", () => {
  it("a reworded summary keeps every comment and AI conversation, and is not breaking", () => {
    const after = applyPatch(withComments, [{ op: "replace", path: "/description", value: "Who we're hiring and what they cost." }]);
    const plan = planMigration(withComments, after, graph);
    expect(touched(plan)).toEqual([]);
    expect(plan.counts.removedNodes).toBe(0);
    expect(plan.words).toEqual([]);
    expect(losesData(plan)).toBe(false);
  });

  it("a change that reshapes the app's own kinds leaves its messages as they are", () => {
    const after = applyPatch(withComments, [
      { op: "add", path: "/kinds/vendor/fields/phone", value: { type: "string" } },
      { op: "remove", path: "/kinds/vendor/fields/notes" },
    ]);
    const plan = planMigration(withComments, after, graph);
    expect(touched(plan)).toEqual([]);
    expect(losesData(plan)).toBe(false);
    // The messages still fit the app after the change, as the store folds its kind in.
    const compiled = compileDocumentWithoutCheck(after);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    for (const message of messages) (compiled.app.schema as unknown as { parseNode(n: unknown): unknown }).parseNode(message);
  });

  it("a comment on a record whose kind the change removes is kept, one in a room the change removes is taken out with it, and the plan says both", () => {
    const before = applyPatch(withComments, [
      { op: "add", path: "/rooms/category-talk", value: { title: "Notes", about: "category" } },
      { op: "add", path: "/rooms/planning", value: { title: "Planning" } },
    ]);
    const onCategory = { id: "message:n1", kind: "message", room: "category-talk", about: "category:venue", body: "Ask about parking.", author: "person:bo", authorKind: "human", at: "2026-12-03T08:00:00.000Z" };
    const inPlanning = { id: "message:p1", kind: "message", room: "planning", body: "Budget call on Friday.", author: "person:ann", authorKind: "human", at: "2026-12-03T09:00:00.000Z" };
    const stored = { nodes: [...graph.nodes, onCategory, inPlanning], edges: graph.edges };
    const removed = applyPatch(before, [
      { op: "remove", path: "/kinds/category" },
      { op: "remove", path: "/kinds/vendor/edges/fills" },
      { op: "remove", path: "/rooms/category-talk" },
      { op: "remove", path: "/rooms/planning" },
    ]) as GraviewDocument;
    // Drop the fixture's rules over the removed relation, so the after-document stands alone; the plan reads its kinds and rooms.
    const after = { ...removed, rules: Object.fromEntries(Object.entries(removed.rules ?? {}).filter(([, rule]) => !JSON.stringify(rule).includes("fills"))) } as GraviewDocument;
    const plan = planMigration(before, after, stored);
    // The category and its link go, as before; the AI's answer about it stays, naming the record it was about as it was.
    expect(plan.counts.removedNodes).toBe(1);
    expect(plan.primitives.some((p) => (p as { op: string; node?: { id: string } }).op === "remove-node" && (p as { node: { id: string } }).node.id === "category:venue")).toBe(true);
    expect(touched(plan)).toEqual([]);
    expect(plan.words).toContain("1 message about a removed record is kept; it shows again with the record if the change is undone.");
    // The thread on the category and the planning room go with the change: what was said in them is taken out with them, each said once, by its room.
    const taken = (id: string) => plan.primitives.filter((p) => (p as { node?: { id: string } }).node?.id === id).map((p) => (p as { op: string }).op);
    expect(taken(onCategory.id)).toEqual(["remove-node"]);
    expect(taken(inPlanning.id)).toEqual(["remove-node"]);
    expect(plan.counts.talkRemoved).toBe(2);
    expect(plan.words).toContain('1 message in the removed room "Notes" is taken out with it; nobody could read it without the room, and undoing the change brings it back.');
    expect(plan.words).toContain('1 message in the removed room "Planning" is taken out with it; nobody could read it without the room, and undoing the change brings it back.');
    expect(plan.words.some((sentence) => sentence.includes("message record"))).toBe(false);
  });

  it("a resolved thread is kept resolved through a change, and still fits the app after it (Graview HQ feature:f-resolve-a-chat-thread)", () => {
    const resolved = { ...comment, resolvedAt: "2026-12-01T12:00:00.000Z", resolvedBy: "person:ann" };
    const stored = { nodes: [...graph.nodes.filter((node) => node.id !== comment.id), resolved], edges: graph.edges };
    const after = applyPatch(withComments, [{ op: "add", path: "/kinds/vendor/fields/phone", value: { type: "string" } }]);
    const plan = planMigration(withComments, after, stored);
    expect(plan.primitives.filter((p) => JSON.stringify(p).includes(resolved.id))).toEqual([]);
    expect(losesData(plan)).toBe(false);
    const compiled = compileDocumentWithoutCheck(after);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    expect((compiled.app.schema as unknown as { parseNode(n: unknown): Record<string, unknown> }).parseNode(resolved)).toMatchObject({ resolvedAt: "2026-12-01T12:00:00.000Z", resolvedBy: "person:ann" });
  });

  it("a link a message holds goes only with a record the change removes, and is made again with one whose kind is renamed", () => {
    const renamed = applyPatch(withComments, [
      { op: "remove", path: "/kinds/vendor" },
      { op: "add", path: "/kinds/supplier", value: { ...withComments.kinds["vendor"], renamedFrom: "vendor" } },
    ]) as GraviewDocument;
    const stored = { nodes: graph.nodes, edges: [...graph.edges, { kind: "pinned", from: "message:c1", to: "vendor:barn" }] };
    const plan = planMigration(withComments, renamed, stored);
    const pinned = (p: unknown) => (p as { edge?: { kind: string } }).edge?.kind === "pinned";
    expect(plan.primitives.filter(pinned).map((p) => (p as { op: string }).op)).toEqual(["remove-edge", "add-edge"]);
    const gone = planMigration(withComments, applyPatch(withComments, [{ op: "remove", path: "/kinds/vendor" }]) as GraviewDocument, stored);
    expect(gone.primitives.filter(pinned).map((p) => (p as { op: string }).op)).toEqual(["remove-edge"]);
  });

  it("a change that brings in the app's own kind named message, over the framework's, is breaking and says why", () => {
    const after = applyPatch(withComments, [{ op: "add", path: "/kinds/message", value: { noun: "message", plural: "messages", fields: { text: { type: "string" } } } }]);
    const plan = planMigration(withComments, after, graph);
    expect(touched(plan)).toEqual([]);
    expect(plan.counts.talkTaken).toBe(4);
    expect(losesData(plan)).toBe(true);
    expect(plan.words).toContain('The app would declare a kind named "message", the name the framework keeps its 4 messages under; the app could not be opened over them. Give the kind another name.');
  });

  it("a change that renames one of the app's kinds to message, over the framework's, is breaking too", () => {
    const after = applyPatch(withComments, [
      { op: "remove", path: "/kinds/category" },
      { op: "add", path: "/kinds/message", value: { ...withComments.kinds["category"], renamedFrom: "category" } },
    ]) as GraviewDocument;
    const plan = planMigration(withComments, after, graph);
    expect(touched(plan)).toEqual([]);
    expect(plan.counts.talkTaken).toBe(4);
    expect(losesData(plan)).toBe(true);
  });
});

describe("an app's own kind named message is the app's to change", () => {
  const ownMessages = applyPatch(vendors, [{ op: "add", path: "/kinds/message", value: { noun: "message", plural: "messages", fields: { text: { type: "string", required: true }, sent: { type: "date" } } } }]);
  const own = { nodes: [...graph.nodes.slice(0, 2), { id: "message:m1", kind: "message", text: "Deposit paid", sent: "2026-11-30" }], edges: graph.edges };

  it("its records are migrated as any other kind's", () => {
    const after = applyPatch(ownMessages, [{ op: "remove", path: "/kinds/message/fields/sent" }]);
    const plan = planMigration(ownMessages, after, own);
    expect(plan.counts.cleared).toBe(1);
    expect(plan.words).toEqual(["1 message's sent removed, with its value."]);
  });

  it("removing the kind removes its records, and the plan is breaking", () => {
    const plan = planMigration(ownMessages, vendors, own);
    expect(plan.counts.removedNodes).toBe(1);
    expect(plan.words).toContain("1 message record removed with their kind.");
    expect(losesData(plan)).toBe(true);
  });
});
