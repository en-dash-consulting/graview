import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { editDocument, type GraviewDocument } from "../../src/document/index.js";
import { placesOf } from "../../src/app-places.js";
import { checkApp, compileDocument } from "../../src/check.js";
import { kindListOf, listSeenBy, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";

/*
 * A KIND'S LIST TAKES ROLES AS A LENS DOES (Graview HQ feature:f-kind-list-roles).
 *
 * A person cannot tell a kind's own list from a lens: both are a page on
 * the bar. So set-view-roles sets a kind's list's roles too, kept as
 * its list item's `roles` (`views.items`), judged as a lens's are; a seat outside them is
 * not told of the page. Its records are another matter: the sights decide
 * those, and the list's roles hide none of them.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "fixtures/tasks.gdd.json"), "utf8")) as GraviewDocument;
const listOf = (doc: GraviewDocument) => kindListOf(doc.views?.["items"] as never, "task");
/** The tasks with their list said for some roles, as a list item (format 2). */
const withListRoles = (roles: string[]) => ({ ...tasks, views: { ...tasks.views, items: [...((tasks.views?.["items"] ?? []) as unknown[]), { id: "tasks", of: "task", draws: "list", roles }] } }) as GraviewDocument;
const OWNER: Principal = { kind: "human", id: "p1", roles: ["owner"] };
const VIEWER: Principal = { kind: "human", id: "p2", roles: ["viewer"] };

const compiled = (doc: GraviewDocument) => {
  const out = compileDocument(doc, { today: () => "2026-10-06" });
  if (!out.ok) throw new Error(JSON.stringify(out.findings));
  return out.app as GraviewApp<AnySchema>;
};

describe("set-view-roles on a kind's list", () => {
  it("is accepted by the list's plural or by its kind, kept as its list item's roles, and cleared with null", () => {
    const set = editDocument(tasks, [{ op: "set-view-roles", title: "Tasks", roles: ["owner"] }]);
    if (!set.ok) throw new Error(JSON.stringify(set.findings));
    expect(listOf(set.document)?.roles).toEqual(["owner"]);
    expect(set.said[0]).toMatch(/^The list of tasks is drawn only for "owner"; every other seat is not offered it/);

    const byKind = editDocument(tasks, [{ op: "set-view-roles", of: "task", roles: ["owner", "visitor"] }]);
    if (!byKind.ok) throw new Error(JSON.stringify(byKind.findings));
    expect(listOf(byKind.document)?.roles).toEqual(["owner", "visitor"]);

    const cleared = editDocument(set.document, [{ op: "set-view-roles", title: "tasks", roles: null }]);
    if (!cleared.ok) throw new Error(JSON.stringify(cleared.findings));
    expect(listOf(cleared.document)).toBeUndefined();
    expect(cleared.said).toEqual(["The list of tasks is drawn for everybody again."]);
  });

  it("keeps the list's sort and filters beside its roles", () => {
    const sorted = editDocument(tasks, [{ op: "arrange-pages", filters: { task: ["status"] } }, { op: "set-view-roles", title: "tasks", roles: ["owner"] }]);
    if (!sorted.ok) throw new Error(JSON.stringify(sorted.findings));
    expect(listOf(sorted.document)).toEqual({ filters: ["status"], roles: ["owner"] });
  });

  it("refuses a role the app does not declare, and roles that are not a list, as a lens's", () => {
    const undeclared = editDocument(tasks, [{ op: "set-view-roles", title: "tasks", roles: ["crew"] }]);
    expect(undeclared.ok).toBe(false);
    if (!undeclared.ok) expect(undeclared.findings[0]).toMatchObject({ code: "place-role-undeclared", path: "edits.0.roles" });
    for (const roles of ["owner", [], [""], 3, undefined]) {
      const shape = editDocument(tasks, [{ op: "set-view-roles", of: "task", ...(roles === undefined ? {} : { roles }) }]);
      expect(shape.ok, JSON.stringify(roles)).toBe(false);
      if (!shape.ok) expect(shape.findings[0]).toMatchObject({ code: "place-roles-shape", path: "edits.0.roles" });
    }
  });

  it("refuses taking away a role the list is still drawn for, naming the list", () => {
    const { roles: _roles, ...undeclared } = tasks as GraviewDocument & { roles?: string[] };
    const viewersList = { ...undeclared, views: { ...tasks.views, items: [...((tasks.views?.["items"] ?? []) as unknown[]), { id: "tasks", of: "task", draws: "list", roles: ["viewer"] }] } } as GraviewDocument;
    const refused = editDocument(viewersList, [
      { op: "remove-sight", roles: ["viewer"], kinds: ["person"] },
      { op: "remove-sight", roles: ["viewer"], kinds: ["task"], own: true },
    ]);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.findings[0]!.message).toMatch(/takes away the role "viewer", which the list of tasks is still drawn for/);
  });
});

describe("remove-kind and a kind's list's roles", () => {
  it("takes the removed kind's list away with its roles, so nothing is left to judge or clear", () => {
    const said = withListRoles(["owner"]);
    const removed = editDocument(said, [{ op: "remove-kind", kind: "task" }]);
    if (!removed.ok) throw new Error(JSON.stringify(removed.findings));
    expect(listOf(removed.document)).toBeUndefined();
  });
});

describe("graview check on a kind's list's roles", () => {
  it("refuses a role the app does not declare (place-role-undeclared)", () => {
    const refused = compileDocument(withListRoles(["crew"]), { today: () => "2026-10-06" });
    expect(refused.ok).toBe(false);
    expect(refused.findings.find((one) => one.code === "check:place-role-undeclared")).toMatchObject({ severity: "error", path: "views.items.1.roles" });
    const sound = checkApp(compiled(withListRoles(["owner"])));
    expect(sound.findings.some((one) => one.code.startsWith("place-role"))).toBe(false);
  });
});

describe("placesOf a kind's list said for a role", () => {
  const app = compiled(withListRoles(["owner"]));

  it("lists it with its roles, and only for a seat in them", () => {
    expect(placesOf(app).find((place) => place.slug === "tasks")).toMatchObject({ address: "/tasks", roles: ["owner"] });
    expect(placesOf(app, { principal: OWNER }).map((place) => place.slug)).toContain("tasks");
    const viewer = placesOf(app, { principal: VIEWER }).map((place) => place.slug);
    expect(viewer).not.toContain("tasks");
    // Every other place stays: the people's list, and the lens over tasks.
    expect(viewer).toContain("people");
    expect(viewer).toContain("the-board");
  });

  it("is judged by listSeenBy as a lens is by seesByRole", () => {
    expect(listSeenBy(app.viewItems, "task", OWNER)).toBe(true);
    expect(listSeenBy(app.viewItems, "task", VIEWER)).toBe(false);
    expect(listSeenBy(app.viewItems, "person", VIEWER)).toBe(true);
    expect(listSeenBy(app.viewItems, "task", { kind: "system" } as Principal)).toBe(true);
  });
});
