import { describe, expect, it } from "vitest";
import { editDocument } from "../../src/document/index.js";
import type { GraviewDocument } from "../../src/document/schema.js";

/*
 * THE NAMED EDITS FOR FORMS, ROOMS AND PERSONAS ARE HELD TO WHO MAKES THEM
 * (Nick, 2026-12-29): a change by anybody but the app's owner touches only
 * what nothing reaches. A visitors' form and a room say what people beyond
 * the members reach, so they are the owner's; whether a kind may be named in
 * chat is anybody's where nobody short of everything reaches the kind; a
 * persona kind and the people it brings say who the app's people are.
 */

const SHOP = {
  format: "graview-document",
  formatVersion: 2,
  name: "Shop",
  kinds: {
    staff: { label: "{name}", fields: { name: { type: "string", required: true }, salary: { type: "number" } } },
    task: { label: "{title}", fields: { title: { type: "string", required: true }, done: { type: "boolean" } } },
  },
  acts: {
    finish: { title: "Finish", on: "task", sets: { done: true } },
    "add-task": { title: "Add a task", creates: "task" },
  },
  roles: ["owner", "editor"],
  policy: {
    grants: [
      { roles: ["owner"], mutations: "*" },
      { roles: ["editor"], mutations: ["finish"] },
    ],
    sees: [
      { roles: ["owner"], kinds: ["staff", "task"] },
      { roles: ["editor"], kinds: ["task"] },
    ],
  },
} as unknown as GraviewDocument;

/** The same shop where editors may run every act and see everything: nothing reaches a kind short of everything. */
const OPEN = {
  ...SHOP,
  policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*" }], sees: [{ roles: ["owner", "editor"], kinds: ["staff", "task"] }] },
} as unknown as GraviewDocument;

const OWNER = { kind: "human" as const, id: "u:owner", name: "Olive", roles: ["owner"] };
const EDITOR = { kind: "human" as const, id: "u:editor", name: "Ed", roles: ["editor"] };

const refused = (document: GraviewDocument, edits: readonly unknown[], by: typeof OWNER) => {
  const out = editDocument(document, edits, { by });
  return out.ok ? [] : out.findings.map((finding) => `${finding.code} ${finding.path}`);
};
const roomed = (() => {
  const out = editDocument(SHOP, [{ op: "add-room", room: "floor", title: "The floor" }], { by: OWNER });
  if (!out.ok) throw new Error(JSON.stringify(out.findings));
  return out.document;
})();

describe("a visitors' form", () => {
  const form = { op: "set-form", name: "ask", form: { act: "add-task", title: "Ask for something" } };
  it("is the owner's to set and remove, never an editor's, whatever the editor reaches", () => {
    expect(refused(SHOP, [form], OWNER)).toEqual([]);
    expect(refused(SHOP, [form], EDITOR)).toEqual(["change-beyond-its-maker forms"]);
    expect(refused(OPEN, [form], EDITOR)).toEqual(["change-beyond-its-maker forms"]);
    const formed = editDocument(SHOP, [form], { by: OWNER });
    if (!formed.ok) throw new Error(JSON.stringify(formed.findings));
    expect(refused(formed.document, [{ op: "remove-form", name: "ask" }], EDITOR)).toEqual(["change-beyond-its-maker forms"]);
    expect(refused(formed.document, [{ op: "remove-form", name: "ask" }], OWNER)).toEqual([]);
  });
});

describe("a room", () => {
  it("is the owner's to add, change and remove, never an editor's, whatever the editor reaches", () => {
    expect(refused(SHOP, [{ op: "add-room", room: "floor", title: "The floor" }], EDITOR)).toEqual(["change-beyond-its-maker rooms"]);
    expect(refused(OPEN, [{ op: "add-room", room: "floor", title: "The floor" }], EDITOR)).toEqual(["change-beyond-its-maker rooms"]);
    expect(refused(roomed, [{ op: "set-room", room: "floor", read: ["editor"] }], EDITOR)).toEqual(["change-beyond-its-maker rooms"]);
    expect(refused(roomed, [{ op: "remove-room", room: "floor" }], EDITOR)).toEqual(["change-beyond-its-maker rooms"]);
    expect(refused(roomed, [{ op: "set-room", room: "floor", read: ["editor"] }], OWNER)).toEqual([]);
    expect(refused(roomed, [{ op: "remove-room", room: "floor" }], OWNER)).toEqual([]);
  });
});

describe("whether a kind may be named in chat", () => {
  it("is the owner's alone, since it says who may be named and told, even on a kind nothing else reaches", () => {
    expect(refused(SHOP, [{ op: "set-mentionable", kind: "task", mentionable: true }], EDITOR)).toEqual(["change-beyond-its-maker kinds.task"]);
    expect(refused(SHOP, [{ op: "set-mentionable", kind: "task", mentionable: true }], OWNER)).toEqual([]);
    expect(refused(OPEN, [{ op: "set-mentionable", kind: "task", mentionable: true }], EDITOR)).toEqual(["change-beyond-its-maker kinds.task"]);
    expect(refused(OPEN, [{ op: "set-mentionable", kind: "task", mentionable: true }], OWNER)).toEqual([]);
  });
});

describe("a grant to everybody written as a list", () => {
  it("is the owner's to write, read as the everybody it says", () => {
    const listed = { ...SHOP, policy: { ...SHOP.policy!, grants: [SHOP.policy!.grants[0]!, { roles: ["*"], mutations: ["finish"] }] } } as unknown as GraviewDocument;
    expect(refused(SHOP, [{ op: "add-grant", roles: ["*"], mutations: ["finish"] }], EDITOR)).not.toEqual([]);
    const read = editDocument(listed, []);
    expect(read.ok && read.document.policy!.grants[1]!.roles).toBe("*");
  });
});

describe("a persona kind and the people it brings", () => {
  it("is the owner's to add where an editor is short of everything", () => {
    expect(refused(SHOP, [{ op: "add-persona-kind" }], OWNER)).toEqual([]);
    expect(refused(SHOP, [{ op: "add-persona-kind" }], EDITOR)).toEqual(expect.arrayContaining(["change-beyond-its-maker kinds.person", "change-beyond-its-maker kinds.persona"]));
  });
});
