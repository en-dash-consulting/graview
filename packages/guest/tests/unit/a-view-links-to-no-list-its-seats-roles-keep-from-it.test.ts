import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { listSeenBy, Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocumentWithoutCheck } from "@graview/core/document";
import { describe, expect, it } from "vitest";
import { createLinks, listsOf, placeVocabulary, type Arrival } from "../../src/host/links.js";

/**
 * A VIEW LINKS TO NO LIST ITS SEAT'S ROLES KEEP FROM IT (Graview HQ
 * feature:f-kind-list-roles-every-door).
 *
 * The tasks app's list of tasks is the owners' (its list item's `roles` in `views.items`).
 * A worker view's host judges its links by the lists and the names the seat
 * is offered, as `listSeenBy` says: a viewer's `navigate` to "tasks" goes
 * nowhere, as to a list the app does not have, while the board over tasks,
 * the people's list and the viewer's own task still go; an owner's goes.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../core/tests/document/fixtures/tasks.gdd.json"), "utf8"));
const compiled = compileDocumentWithoutCheck({ ...tasks, views: { ...tasks.views, items: [...tasks.views.items, { id: "tasks", of: "task", draws: "list", roles: ["owner"] }] } });
if (!compiled.ok) throw new Error("tasks did not compile");
const app = compiled.app as GraviewApp<AnySchema>;
const store = new Store<AnySchema>({
  schema: app.schema,
  mutations: app.mutations ?? [],
  ...(app.policy ? { policy: app.policy } : {}),
  snapshot: { nodes: [{ id: "t1", kind: "task", label: "Write the brief", status: "todo", createdBy: "p2" }, { id: "p2", kind: "person", label: "Grace" }], edges: [{ id: "e1", kind: "assigned-to", from: "t1", to: "p2" }] } as never,
});
const OWNER: Principal = { kind: "human", id: "p1", roles: ["owner"] };
const VIEWER: Principal = { kind: "human", id: "p2", roles: ["viewer"] };
const board = [{ as: "the-board", title: "The board", kind: "task" }];

/** The links a worker view's host makes for `principal`, as `view.ts` wires them. */
function linksFor(principal: Principal) {
  const offered = (kind: string) => listSeenBy(app.viewItems, kind, principal);
  const went: Arrival[] = [];
  const made = createLinks({
    sees: (id) => store.seenBy(principal).graph.has(id),
    places: () => placeVocabulary(app.schema, board, { pages: app.pages!, listOffered: offered }),
    lists: () => listsOf(app.schema, new Set(), offered),
    schema: app.schema,
    onNavigate: (to) => went.push(to),
  });
  return { made, went };
}

describe("a view's link to a kind's list said for a role", () => {
  it("goes nowhere for a seat outside the roles, as to a list there is not", () => {
    const { made, went } = linksFor(VIEWER);
    expect(made.go({ place: "tasks" })).toBe(false);
    expect(made.go({ place: "task", where: { status: "todo" } })).toBe(false);
    expect(made.go({ place: "invoices" })).toBe(false);
    expect(went).toEqual([]);
    expect(placeVocabulary(app.schema, board, { pages: app.pages!, listOffered: (kind) => listSeenBy(app.viewItems, kind, VIEWER) }).map((name) => name.as)).not.toContain("tasks");
  });

  it("still takes that seat to the board over the kind, another list, and its own record", () => {
    const { made, went } = linksFor(VIEWER);
    expect(made.go({ place: "the-board" })).toBe(true);
    expect(made.go({ place: "people" })).toBe(true);
    expect(made.go({ record: "t1" })).toBe(true);
    expect(went).toEqual([{ place: "the-board" }, { list: "person" }, { record: "t1" }]);
  });

  it("goes there for a seat in the roles", () => {
    const { made, went } = linksFor(OWNER);
    expect(made.go({ place: "tasks" })).toBe(true);
    expect(went).toEqual([{ list: "task" }]);
  });
});
