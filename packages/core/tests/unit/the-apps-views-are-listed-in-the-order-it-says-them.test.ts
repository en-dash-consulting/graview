import { describe, expect, it } from "vitest";
import { appViews, type ViewItem } from "../../src/view-items.js";

/**
 * THE APP'S VIEWS, IN THE ORDER IT SAYS THEM (Graview HQ feature:f-nav-one-list-of-places).
 * A nav lists an app's places as one column with no heading, so the order
 * is the declaration's: `views.items` as it says them, a kind's list where
 * its item is, not every list before every picture.
 */
const schema = { kinds: ["person", "task", "project", "note"] };
const ids = (items: readonly ViewItem[], pages?: { order?: readonly string[] }) => appViews({ schema, viewItems: items, ...(pages ? { pages } : {}) }).map((view) => view.id);

describe("appViews", () => {
  it("keeps a picture declared between two lists between them", () => {
    const items: ViewItem[] = [
      { id: "projects", of: "project", draws: "list" },
      { id: "the-week", title: "The week", of: "task", draws: "calendar" },
      { id: "tasks", of: "task", draws: "list" },
    ];
    // A kind no item lists leads where it is declared before every listed one (person), or follows the declared list before it (note after project).
    expect(ids(items)).toEqual(["person", "projects", "note", "the-week", "tasks"]);
  });

  it("lists every kind's list first where no item says a list, then the views as said", () => {
    expect(ids([{ id: "the-board", title: "The board", of: "task", draws: "board" }, { id: "the-week", title: "The week", of: "task", draws: "calendar" }])).toEqual(["person", "task", "project", "note", "the-board", "the-week"]);
  });

  it("puts a list pages.order names after the lists it puts before it", () => {
    const items: ViewItem[] = [
      { id: "tasks", of: "task", draws: "list" },
      { id: "the-week", title: "The week", of: "task", draws: "calendar" },
      { id: "projects", of: "project", draws: "list" },
    ];
    // The kinds no item lists follow the declared list before them in that order, tasks.
    expect(ids(items, { order: ["projects", "task"] })).toEqual(["projects", "tasks", "person", "note", "the-week"]);
  });
});
