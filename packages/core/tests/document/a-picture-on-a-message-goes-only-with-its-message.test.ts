import { describe, expect, it } from "vitest";
import { planMigration, type GraviewDocument } from "../../src/document/index.js";
import type { FileValue } from "../../src/index.js";

/*
 * A PICTURE ON A MESSAGE GOES ONLY WITH ITS MESSAGE (Graview HQ
 * feature:f-chat-pictures). A message's pictures are the framework's own
 * field, never declared by a document, so a change to the app says nothing
 * new of them: the plan lists a picture among the files no record holds
 * any more exactly when it removes the message that holds it, and a change
 * that keeps the message keeps its picture held (Graview HQ
 * feature:f-app-change-keeps-messages keeps every message through a change).
 */

const screenshot: FileValue = { href: "/graview/files/3f9a.png", name: "screenshot.png", type: "image/png", bytes: 48_213 };
const photo: FileValue = { href: "/graview/files/77c1.jpg", name: "porch.jpg", type: "image/jpeg", bytes: 91_000 };

const tasks = (summary: string): GraviewDocument =>
  ({
    format: "graview-document",
    formatVersion: 1,
    name: "Chores",
    summary,
    kinds: { task: { fields: { label: { type: "string", required: true }, photo: { type: "image" } } } },
    acts: { "add-task": { title: "Add a task", creates: "task" } },
  }) as unknown as GraviewDocument;

const graph = {
  nodes: [
    { id: "task:van", kind: "task", label: "Book the van", photo },
    { id: "comments-ab12cd34ef", kind: "message", room: "comments", about: "task:van", body: "", pictures: [screenshot], author: "user:sam", at: "2026-12-10T10:00:00.000Z" },
  ],
  edges: [],
};

describe("a picture on a message, through a change to the app", () => {
  it("is said to be let go exactly when the message that holds it is removed", () => {
    const plan = planMigration(tasks("Chores at home"), tasks("Chores at home, and who does them"), graph as never);
    const messageGoes = plan.primitives.some((one) => one.op === "remove-node" && (one as { node: { id: string } }).node.id === "comments-ab12cd34ef");
    expect(plan.files.map((file) => file.href)).toEqual(messageGoes ? [screenshot.href] : []);
    // A record's own picture, which the change keeps, is held either way.
    expect(plan.files.map((file) => file.href)).not.toContain(photo.href);
  });

  it("a change that adds no field and keeps the message adds nothing to what breaks", () => {
    const plain = { ...graph, nodes: graph.nodes.map((node) => (node.kind === "message" ? (({ pictures: _, ...rest }) => rest)(node as Record<string, unknown>) : node)) };
    const withPicture = planMigration(tasks("Chores at home"), tasks("Chores at home, and who does them"), graph as never);
    const without = planMigration(tasks("Chores at home"), tasks("Chores at home, and who does them"), plain as never);
    expect(withPicture.counts).toEqual(without.counts);
    expect(withPicture.missingRequired).toBe(without.missingRequired);
  });
});
