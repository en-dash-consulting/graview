import { describe, expect, it } from "vitest";
import { compileDocument } from "@graview/core/check";
import type { GraviewApp } from "@graview/core";
import { keepLens } from "../../src/keep.js";

/*
 * A LENS IS KEPT ON AN APP THAT ALREADY HOLDS A STORE ACT'S NAME (Graview HQ
 * feature:f-refuse-shadowing-store-acts). A stored document that holds its
 * own `keep-link` loads, warned; keeping a lens on the app it compiles to is
 * judged by what the lens makes new, and the act it already held is not.
 */
const doc = {
  format: "graview-document",
  formatVersion: 2,
  name: "Shadow",
  kinds: { task: { fields: { title: { type: "string", required: true }, status: { type: "enum", options: ["open", "done"], required: true } } } },
  acts: { "add-task": { title: "Add a task", creates: "task" }, "keep-link": { title: "Mine", creates: "task" } },
};

describe("a lens kept on an app that holds a store act's name", () => {
  it("is kept, as on any other app", async () => {
    const made = compileDocument(doc);
    if (!made.ok) throw new Error(JSON.stringify(made.findings));
    const kept = await keepLens({ app: made.app as GraviewApp }, { op: "add-view", title: "Tasks by status", draws: "columns", of: "task", bindings: { task: { column: "status" } } });
    expect(kept.ok ? "" : kept.failed).toBe("");
  });
});
