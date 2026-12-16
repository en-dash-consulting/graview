import { describe, expect, it } from "vitest";
import { EDIT_OPS, editDocument, upgradeDocument } from "../../src/document/index.js";
import { viewsOfDocument } from "../../src/view-items.js";

/*
 * THE EDITS ON AN APP'S VIEWS SAY views.items' WORDS (Graview Cloud's shape
 * asks on the 0.3.0 preview). Renamed outright before 1.0, no alias:
 * `add-view` (`draws`, `of`), `remove-view`, `set-view-hidden`,
 * `set-view-export` and `set-view-roles` (`of`), and `set-view`'s blocks
 * view by its `title`. No stored thing keeps an edit — a document is stored
 * as a document, an op log replays its primitives — so nothing migrates.
 */

const tasks = upgradeDocument({
  format: "graview-document",
  formatVersion: 1,
  name: "Tasks",
  kinds: { task: { fields: { name: { type: "string" }, due: { type: "date" } } } },
}).document as never;

describe("the edits on views", () => {
  it("are named in view words, and no edit is named for a lens", () => {
    expect(EDIT_OPS).toEqual(expect.arrayContaining(["add-view", "remove-view", "set-view-hidden", "set-view-export", "set-view-roles", "set-view"]));
    expect(EDIT_OPS.filter((op) => op.includes("lens"))).toEqual([]);
  });

  it("refuse the old names, which no build after 0.3.0 reads", () => {
    const refused = editDocument(tasks, [{ op: "add-lens", title: "When", lens: "calendar", on: "task", bindings: { task: { start: "due" } } }]);
    expect(refused.ok).toBe(false);
  });

  it("add, change, hide and take away a view in the words the view is written in", () => {
    const added = editDocument(tasks, [
      { op: "add-view", title: "When", draws: "calendar", of: "task", bindings: { task: { start: "due" } } },
      { op: "add-view", title: "At a glance", of: "task", options: { blocks: [{ headline: "Tasks" }] } },
      { op: "set-view", title: "At a glance", blocks: [{ headline: "All tasks" }] },
      { op: "set-view-hidden", title: "When", of: "task", hidden: true },
      { op: "set-view-export", title: "When", of: "task", export: false },
      { op: "set-view-roles", title: "When", of: "task", roles: ["visitor"] },
    ]);
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(viewsOfDocument(added.document).map((item) => [item["id"], item["draws"], item["of"], item["hidden"], item["export"], item["roles"]])).toEqual([
      ["when", "calendar", "task", true, false, ["visitor"]],
      ["at-a-glance", "blocks", "task", undefined, undefined, undefined],
    ]);
    const removed = editDocument(added.document, [{ op: "remove-view", title: "When", of: "task" }]);
    expect(removed.ok && viewsOfDocument(removed.document).map((item) => item["id"])).toEqual(["at-a-glance"]);
  });
});
