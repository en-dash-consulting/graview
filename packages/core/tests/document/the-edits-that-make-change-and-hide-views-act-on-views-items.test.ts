import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { editDocument, upgradeDocument } from "../../src/document/index.js";
import { compileDocumentWithoutCheck } from "../../src/document/compile.js";
import { appViews } from "../../src/view-items.js";

/*
 * THE EDITS ACT ON THE ONE LIST OF VIEWS (Graview HQ
 * feature:f-format-2-views-items). Making a picture, retitling it, keeping
 * it off the bar, offering its export, drawing it for some roles, and
 * arranging a kind's list all write `views.items` — never a titled lens
 * or `pages.lists` — and a retitled view keeps its id, so its address and
 * the arrangement naming it stand.
 */

type Json = Record<string, any>;
const fixture = JSON.parse(readFileSync(new URL("./fixtures/format-1/todo.json", import.meta.url), "utf8")) as { document: Json };
const todo = upgradeDocument(fixture.document).document as Json;

const edited = (edits: readonly unknown[], document: Json = todo): Json => {
  const result = editDocument(document as never, edits as never);
  if (!result.ok) throw new Error(JSON.stringify(result.findings));
  return result.document as Json;
};
const items = (document: Json): Json[] => document["views"]?.["items"] ?? [];
const item = (document: Json, id: string): Json | undefined => items(document).find((one) => one["id"] === id);
const saysTheOldShapes = (document: Json) =>
  Boolean(document["pages"]?.["lists"] || document["pages"]?.["scene"] || document["pages"]?.["pages"] || (document["lenses"] ?? []).some((lens: Json) => typeof lens["title"] === "string"));

describe("the edits that make, change and hide views act on views.items", () => {
  it("add-view writes a view, at the id it is given or one made of its title", () => {
    const made = edited([
      { op: "add-view", draws: "columns", title: "By day", of: "task", bindings: { task: { column: "day" } } },
      { op: "add-view", id: "the-day", draws: "calendar", title: "Today", of: "task", bindings: { task: { start: "due" } }, options: { range: "day" } },
    ]);
    expect(item(made, "by-day")).toMatchObject({ id: "by-day", title: "By day", of: "task", draws: "columns", bindings: { task: { column: "day" } } });
    expect(item(made, "the-day")).toMatchObject({ title: "Today", draws: "calendar", options: { range: "day" } });
    expect(saysTheOldShapes(made)).toBe(false);
  });

  it("a view retitled keeps its id, so its address and the arrangement naming it stand", () => {
    const retitled = edited([{ op: "add-view", draws: "calendar", title: "This month", of: "task", bindings: { task: { start: "due", done: "done" } }, options: { range: "month" }, replace: "The month" }]);
    expect(item(retitled, "the-month")).toMatchObject({ title: "This month", draws: "calendar" });
    expect(items(retitled).filter((one) => one["title"] === "The month")).toEqual([]);
    expect(retitled["pages"]["primary"]).toContain("the-month");
  });

  it("set-view-hidden, set-view-export and set-view-roles set a picture's own keys on its view", () => {
    const set = edited([
      { op: "set-view-hidden", title: "Who may do what", hidden: true },
      { op: "set-view-export", title: "The month", export: false },
      { op: "set-view-roles", title: "The week", roles: ["keeper"] },
    ]);
    expect(item(set, "who-may-do-what")).toMatchObject({ hidden: true });
    expect(item(set, "the-month")).toMatchObject({ export: false });
    expect(item(set, "the-week")).toMatchObject({ roles: ["keeper"] });
  });

  it("the same edits set a kind's list's keys on its list item", () => {
    const set = edited([
      { op: "set-view-hidden", title: "reason", hidden: true },
      { op: "set-view-export", title: "tasks", export: false },
      { op: "set-view-roles", of: "task", roles: ["keeper"] },
    ]);
    expect(item(set, "reasons")).toMatchObject({ of: "reason", draws: "list", hidden: true });
    expect(item(set, "tasks")).toMatchObject({ of: "task", draws: "list", export: false, roles: ["keeper"] });
    expect(saysTheOldShapes(set)).toBe(false);
  });

  it("arrange-pages writes a list's filters, sort and what it opens as onto its list item, the view named by id", () => {
    const arranged = edited([{ op: "arrange-pages", filters: { task: ["done", "due"] }, sort: { task: "due" }, opens: { task: "The month" } }]);
    expect(item(arranged, "tasks")).toMatchObject({ options: { filters: ["done", "due"], sort: "due" }, opens: "the-month" });
    expect(saysTheOldShapes(arranged)).toBe(false);
  });

  it("removing a picture takes its view and its id out of the arrangement", () => {
    const removed = edited([{ op: "remove-view", title: "The week" }]);
    expect(item(removed, "the-week")).toBeUndefined();
    expect(removed["pages"]["primary"]).not.toContain("the-week");
  });

  it("the views compiled are the one ordered list a nav reads: every view in views.items order, a kind's list where its item is", () => {
    const compiled = compileDocumentWithoutCheck(todo as never);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const views = appViews(compiled.app);
    const lists = views.filter((one) => one.draws === "list");
    const pictures = views.filter((one) => one.draws !== "list");
    expect(lists.map((one) => one.of)).toEqual(expect.arrayContaining(["task", "reason", "list"]));
    expect(pictures.map((one) => one.id)).toEqual(["who-may-do-what", "the-month", "the-week"]);
    // Each declared view where views.items says it: the pictures in its order among the lists, not after them.
    const declared = items(todo).map((one) => (one["draws"] === "list" ? `list:${one["of"]}` : one["id"]));
    const listed = views.filter((one) => !one.derived).map((one) => (one.draws === "list" ? `list:${one.of}` : one.id));
    expect(listed).toEqual(declared);
  });

  it("saying a sort on a kind's list no item says leaves the list where the nav already listed it", () => {
    const order = (document: Json) => {
      const compiled = compileDocumentWithoutCheck(document as never);
      if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
      return appViews(compiled.app).map((one) => (one.draws === "list" ? `list:${one.of}` : one.id));
    };
    const before = order(todo);
    const undeclared = (Object.keys(todo["kinds"]) as string[]).filter((kind) => !items(todo).some((one) => one["draws"] === "list" && one["of"] === kind));
    expect(undeclared.length).toBeGreaterThan(0);
    for (const kind of undeclared) expect([kind, order(edited([{ op: "arrange-pages", sort: { [kind]: "createdAt" } }]))]).toEqual([kind, before]);
  });

  it("an arrangement's order puts its lists first in the nav though views.items says another", () => {
    const compiled = compileDocumentWithoutCheck(edited([{ op: "arrange-pages", order: ["reason"] }]) as never);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    expect(appViews(compiled.app).find((one) => one.draws === "list")?.of).toBe("reason");
  });
});
