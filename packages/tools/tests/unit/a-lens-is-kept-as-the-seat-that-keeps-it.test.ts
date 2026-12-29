import { describe, expect, it } from "vitest";
import { compileDocument } from "@graview/core/check";
import type { GraviewDocument } from "@graview/core/document";
import { keepLens, takeBackLens } from "../../src/keep.js";

/*
 * A LENS IS KEPT AS THE SEAT THAT KEEPS IT: a host that keeps a member's
 * lens says who the member is (`by`), and the change to the document is
 * held to what that seat may change, as every other edit by a seat is.
 */
const doc = {
  format: "graview-document",
  formatVersion: 2,
  name: "Desk",
  kinds: { task: { label: "{title}", fields: { title: { type: "string", required: true }, status: { type: "enum", options: ["open", "done"], required: true } } } },
  acts: { finish: { title: "Finish", on: "task", sets: { status: "done" } } },
  roles: ["owner", "editor"],
  policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: ["finish"] }], sees: [{ roles: ["owner", "editor"], kinds: ["task"] }] },
} as unknown as GraviewDocument;

const OWNER = { kind: "human" as const, id: "u:owner", roles: ["owner"] };
const EDITOR = { kind: "human" as const, id: "u:editor", roles: ["editor"] };
const lens = { op: "add-view" as const, title: "Tasks by status", draws: "columns" as const, of: "task", bindings: { task: { column: "status" } } };

describe("a lens kept by a seat", () => {
  it("is held to what the seat may change, kept or taken back", async () => {
    expect(compileDocument(doc).ok).toBe(true);
    const byEditor = await keepLens({ document: doc }, lens, { by: EDITOR });
    expect(byEditor.ok).toBe(false);
    const byOwner = await keepLens({ document: doc }, lens, { by: OWNER });
    if (!byOwner.ok) throw new Error(byOwner.failed);
    const back = await takeBackLens({ document: byOwner.document! }, { op: "remove-view", title: "Tasks by status", of: "task" }, undefined, { by: EDITOR });
    expect(back.ok).toBe(false);
    expect((await takeBackLens({ document: byOwner.document! }, { op: "remove-view", title: "Tasks by status", of: "task" }, undefined, { by: OWNER })).ok).toBe(true);
  });

  it("is the declaration's author's where the host says no seat", async () => {
    expect((await keepLens({ document: doc }, lens)).ok).toBe(true);
  });
});

describe("a lens kept by a seat on an app declared in code", () => {
  it("is the owner's alone", async () => {
    const made = compileDocument(doc);
    if (!made.ok) throw new Error(JSON.stringify(made.findings));
    const app = { app: made.app as never };
    expect((await keepLens(app, lens, { by: EDITOR })).ok).toBe(false);
    expect((await keepLens(app, lens, { by: OWNER })).ok).toBe(true);
  });
});
