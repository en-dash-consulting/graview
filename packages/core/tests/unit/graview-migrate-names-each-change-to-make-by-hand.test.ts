import { describe, expect, it } from "vitest";
import { handChanges } from "../../src/migrate.js";

/*
 * WHAT `graview migrate` DOES NOT REWRITE, IT NAMES (Graview HQ
 * feature:f-graview-migrate). A defineApp in TypeScript and a module that
 * mounts the app are the author's — comments, imports, expressions — so the
 * command reads them without running them and says, at each line, the
 * exact text to write in the shape this release reads.
 */

const kinds = [{ kind: "list", plural: "Lists" }, { kind: "task", plural: "Tasks" }, { kind: "user" }, { kind: "reason", plural: "Reasons" }];
const changesIn = (text: string) => handChanges({ file: "src/domain/app.ts", text, kinds }).flatMap(({ migration, changes }) => changes.map((change) => ({ ...change, id: migration.id })));

/** A defineApp as 0.2 wrote it (apps/todo before format 2, shortened). */
const FORMAT_1 = `import { defineApp } from "@graview/core";

/* lenses: [{ name: "decoy", title: "In a comment" }] is not code. */
export const todoApp = defineApp({
  name: "todo",
  pages: {
    primary: ["task", "list", "The week", "The month"],
    // A list nobody exports.
    lists: { reason: { export: false }, task: { group: { by: "done", closed: ["true"] } } },
  },
  lenses: [
    {
      /* Who may do what, { as a picture } of the people. */
      name: "reach",
      title: "Who may do what",
      on: "user",
    },
    { name: "calendar", title: "The month", bindings: { task: { start: "due", done: "done" } }, options: { range: "month" } },
    { name: "timeline", title: "The week", bindings: { task: { start: "plannedAt", end: "plannedUntil", column: "day" } } },
  ],
});
`;

describe("a defineApp in the shapes of document format 1", () => {
  const changes = changesIn(FORMAT_1);

  it("is told to write its titled lenses as viewItems, each with its id, draws and of, comments kept", () => {
    const lenses = changes.find((change) => change.says.startsWith("Every lens here has a title"));
    expect(lenses).toMatchObject({ id: "format-2", line: 11, through: 20 });
    expect(lenses!.write).toBe(`  viewItems: [
    {
      /* Who may do what, { as a picture } of the people. */
      id: "who-may-do-what",
      draws: "reach",
      title: "Who may do what",
      of: "user",
    },
    { id: "the-month", draws: "calendar", title: "The month", bindings: { task: { start: "due", done: "done" } }, options: { range: "month" } },
    { id: "the-week", draws: "timeline", title: "The week", bindings: { task: { start: "plannedAt", end: "plannedUntil", column: "day" } } },
  ],`);
  });

  it("is told that each kind's list is a view, in the kinds' order, its id the kind's plural and its grouping an option", () => {
    const lists = changes.find((change) => change.says.startsWith("pages.lists goes"));
    expect(lists).toMatchObject({ line: 9 });
    expect(lists!.write).toBe(`    { id: "tasks", of: "task", draws: "list", options: { group: { by: "done", closed: ["true"] } } },\n    { id: "reasons", of: "reason", draws: "list", export: false },`);
  });

  it("is told to name each picture in its arrangement by the view's id", () => {
    expect(changes.filter((change) => change.says.startsWith("pages.primary")).map((change) => [change.line, change.says])).toEqual([
      [7, 'pages.primary names the view "The week" by its id now: write "the-week" for "The week".'],
      [7, 'pages.primary names the view "The month" by its id now: write "the-month" for "The month".'],
    ]);
  });

  it("is told nothing of what only a comment says", () => {
    expect(changes.some((change) => change.says.includes("decoy") || change.write?.includes("decoy"))).toBe(false);
    expect(changes).toHaveLength(4);
  });

  it("keeps an untitled lens in lenses and moves only the titled ones", () => {
    const mixed = changesIn(`defineApp({ lenses: [{ name: "timeline", bindings: { task: { start: "at" } } }, { name: "reach", title: "Who", on: "user" }] });`);
    expect(mixed).toHaveLength(1);
    expect(mixed[0]!.says).toMatch(/^The lens with a title is a view: take it out of lenses/);
    expect(mixed[0]!.write).toContain(`{ id: "who", draws: "reach", title: "Who", of: "user" }`);
  });

  it("gives a list the word a picture already has as its address another id, as the document's upgrade does, and names what a list opens as by id", () => {
    const said = changesIn(`defineApp({
  pages: { order: ["reason", "task"], lists: { task: { opens: "Tasks" }, reason: {} } },
  lenses: [{ name: "board", title: "Tasks", bindings: {} }, { name: "board", title: "Tasks", options: { by: "who" } }],
});`);
    expect(said.find((change) => change.says.startsWith("Every lens"))!.write).toContain(`{ id: "tasks", draws: "board", title: "Tasks", bindings: {} }, { id: "tasks-2", draws: "board", title: "Tasks", options: { by: "who" } }`);
    expect(said.find((change) => change.says.startsWith("pages.lists"))!.write).toBe(`  { id: "reasons", of: "reason", draws: "list" },\n  { id: "tasks-3", of: "task", draws: "list", opens: "tasks-2" },`);
  });

  it("is told to take the scene-and-pages switch away", () => {
    expect(changesIn(`defineApp({ pages: { primary: ["task"], scene: "Map", pages: "Pages" } });`).map((change) => change.says)).toEqual([
      "pages.scene named the scene-and-pages switch, which 0.3.0 does not have: take it away.",
      "pages.pages named the scene-and-pages switch, which 0.3.0 does not have: take it away.",
    ]);
  });
});

describe("a defineApp already in format 2", () => {
  it("is due nothing", () => {
    const now = `export const app = defineApp({
  pages: { primary: ["task", "the-week"] },
  viewItems: [{ id: "the-week", title: "The week", draws: "timeline", bindings: { task: { start: "at" } } }],
  lenses: [{ name: "timeline", bindings: { task: { start: "at" } } }],
});`;
    expect(changesIn(now)).toEqual([]);
  });
});

describe("a module that hands the bar its menus", () => {
  it("is told to hand one menu, its rows under app, as a property, an attribute and a handle's call", () => {
    const text = `mount(el, { app, hostActions: GARDEN_ACTIONS });
const shell = <Shell hostActions={[{ label: "Start empty", onSelect }]} signature />;
handle.setAppMenu(rows);
// hostActions: in a comment is not code.
`;
    const said = changesIn(text);
    expect(said.map((change) => [change.id, change.line, change.write])).toEqual([
      ["one-menu", 1, "menu: { app: { rows: GARDEN_ACTIONS } }"],
      ["one-menu", 2, 'menu={{ app: { rows: [{ label: "Start empty", onSelect }] } }}'],
      ["one-menu", 3, ".setMenu({ app: { rows: rows } })"],
    ]);
  });

  it("is told nothing of a variable, or a type's member, that happens to be called appMenu", () => {
    expect(changesIn(`const appMenu = rows;\nconst x = open ? appMenu : [];\nappMenu = [];\n`)).toEqual([]);
    expect(changesIn(`interface Props { appMenu: Row[]; title: string }\ntype Menu = { hostActions: Row[] };\n`)).toEqual([]);
  });

  it("reads JSX as code: a closing tag, an apostrophe in its text and a regular expression after return are not brackets or strings", () => {
    const text = `function Bar() {
  if (x) return /[{(]/.test(y);
  return <Shell appMenu={[{ label: <b>Don't</b> }]} />;
}
`;
    expect(changesIn(text).map((change) => change.write)).toEqual([`menu={{ app: { rows: [{ label: <b>Don't</b> }] } }}`]);
  });
});
