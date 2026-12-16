import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { editDocument, type GraviewDocument } from "../../src/document/index.js";
import type { HostView } from "../../src/index.js";

/*
 * A LENS CHANGES WHICH ROLES SEE IT, AND A ROLE A PLACE NAMES STAYS (Graview
 * HQ feature:f-set-lens-roles-edit, feature:f-role-removal-refused-while-a-place-names-it).
 *
 * add-view took roles, but a lens already declared kept the roles it was
 * made with unless it was removed and drawn again; set-view-roles sets,
 * changes and clears them, judged as add-view judges them. And a change to
 * the policy that took a role away left a lens or a view drawn for that
 * role drawn for nobody: it is refused, naming each, unless the same change
 * takes the role off them.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "fixtures/tasks.gdd.json"), "utf8")) as GraviewDocument;
type Item = { id: string; title?: string; of?: string; draws: string; roles?: string[] };
const itemsOf = (doc: GraviewDocument) => (doc.views?.items ?? []) as Item[];
const board = (doc: GraviewDocument) => itemsOf(doc).find((item) => item.title === "The board")!;

describe("set-view-roles", () => {
  it("sets, changes and clears a declared lens's roles, by its title", () => {
    const set = editDocument(tasks, [{ op: "set-view-roles", title: "The board", roles: ["owner"] }]);
    if (!set.ok) throw new Error(JSON.stringify(set.findings));
    expect(board(set.document).roles).toEqual(["owner"]);
    expect(set.said).toEqual(['The lens "The board" is drawn only for "owner"; every other seat is not offered it.']);

    const changed = editDocument(set.document, [{ op: "set-view-roles", title: "the board", roles: ["owner", "visitor"] }]);
    if (!changed.ok) throw new Error(JSON.stringify(changed.findings));
    expect(board(changed.document).roles).toEqual(["owner", "visitor"]);
    expect(changed.said).toEqual(['The lens "The board" is drawn only for "owner" and visitors.']);

    const cleared = editDocument(changed.document, [{ op: "set-view-roles", title: "The board", roles: null }]);
    if (!cleared.ok) throw new Error(JSON.stringify(cleared.findings));
    expect(board(cleared.document).roles).toBeUndefined();
    expect(cleared.said).toEqual(['The lens "The board" is drawn for everybody again.']);
  });

  it("names a lens on a kind with on, and sets a kind's own list's roles by its plural (feature:f-kind-list-roles)", () => {
    const on = editDocument(tasks, [{ op: "set-view-roles", title: "The board", of: "task", roles: ["viewer"] }]);
    if (!on.ok) throw new Error(JSON.stringify(on.findings));
    expect(board(on.document).roles).toEqual(["viewer"]);
    const list = editDocument(tasks, [{ op: "set-view-roles", title: "tasks", roles: ["owner"] }]);
    if (!list.ok) throw new Error(JSON.stringify(list.findings));
    expect(itemsOf(list.document).find((item) => item.draws === "list" && item.of === "task")!.roles).toEqual(["owner"]);
  });

  it("refuses a role the app does not declare and roles that are not a list, as add-view does", () => {
    const undeclared = editDocument(tasks, [{ op: "set-view-roles", title: "The board", roles: ["crew"] }]);
    expect(undeclared.ok).toBe(false);
    if (!undeclared.ok) expect(undeclared.findings[0]).toMatchObject({ code: "place-role-undeclared", path: "edits.0.roles" });
    for (const roles of ["owner", [], [""], 3, undefined]) {
      const shape = editDocument(tasks, [{ op: "set-view-roles", title: "The board", ...(roles === undefined ? {} : { roles }) }]);
      expect(shape.ok, JSON.stringify(roles)).toBe(false);
      if (!shape.ok) expect(shape.findings[0]).toMatchObject({ code: "place-roles-shape", path: "edits.0.roles" });
    }
    const missing = editDocument(tasks, [{ op: "set-view-roles", title: "The calendar", roles: ["owner"] }]);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.findings[0]!.message).toMatch(/there is no lens "The calendar"/);
  });
});

/* The tasks with their roles read from the policy alone: a viewer is a role because a sight names it. */
const { roles: _roles, ...undeclared } = tasks as GraviewDocument & { roles?: string[] };
const viewersBoard = { ...undeclared, views: { ...tasks.views, items: itemsOf(tasks).map((item) => (item.title === "The board" ? { ...item, roles: ["viewer"] } : item)) } } as GraviewDocument;
const takesViewersAway = [
  { op: "remove-sight", roles: ["viewer"], kinds: ["person"] },
  { op: "remove-sight", roles: ["viewer"], kinds: ["task"], own: true },
] as const;
const viewersView: HostView = { name: "viewer-week", title: "The week", attach: "task", cardinality: "many", roles: ["viewer"] };

describe("taking a role away while a place names it", () => {
  it("is refused while a lens names the role, saying which lens", () => {
    const refused = editDocument(viewersBoard, [...takesViewersAway]);
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    expect(refused.findings).toHaveLength(1);
    expect(refused.findings[0]).toMatchObject({ code: "place-role-undeclared", path: "edits.1" });
    expect(refused.findings[0]!.message).toBe('this change takes away the role "viewer", which the lens "The board" is still drawn for, so it would be drawn for nobody');
  });

  it("applies with the lens's roles changed in the same change", () => {
    const cleared = editDocument(viewersBoard, [{ op: "set-view-roles", title: "The board", roles: null }, ...takesViewersAway]);
    if (!cleared.ok) throw new Error(JSON.stringify(cleared.findings));
    expect(board(cleared.document).roles).toBeUndefined();
    const moved = editDocument(viewersBoard, [{ op: "set-view-roles", title: "The board", roles: ["owner"] }, ...takesViewersAway]);
    if (!moved.ok) throw new Error(JSON.stringify(moved.findings));
    expect(board(moved.document).roles).toEqual(["owner"]);
  });

  it("names each view whose manifest names the role, handed the host's views", () => {
    const refused = editDocument(viewersBoard, [...takesViewersAway], { views: [viewersView, { name: "owners", attach: "task", cardinality: "many", roles: ["owner"] }] });
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    expect(refused.findings[0]!.message).toBe('this change takes away the role "viewer", which the lens "The board" and the view "The week" are still drawn for, so they would be drawn for nobody');
    // The lens taken care of in the same change, the view still names it.
    const view = editDocument(viewersBoard, [{ op: "set-view-roles", title: "The board", roles: null }, ...takesViewersAway], { views: [viewersView] });
    expect(view.ok).toBe(false);
    if (!view.ok) expect(view.findings[0]!.message).toMatch(/which the view "The week" is still drawn for/);
  });

  it("leaves alone a change that keeps the role, or one no place names", () => {
    expect(editDocument(viewersBoard, [takesViewersAway[0]]).ok).toBe(true);
    expect(editDocument({ ...undeclared } as GraviewDocument, [...takesViewersAway], { views: [{ ...viewersView, roles: ["owner"] }] }).ok).toBe(true);
  });
});
