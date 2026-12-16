import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { placesOf } from "@graview/core/seat";
import { describe, expect, it } from "vitest";
import { NOTHING_BY_THAT_NAME, movesFromNames, placesFromViews, resolveAsk } from "../../src/go.js";

/**
 * THE SEAT GOES TO NO LIST ITS ROLES KEEP FROM IT (Graview HQ
 * feature:f-kind-list-roles-every-door).
 *
 * The tasks app's list of tasks is the owners' (its list item's `roles` in `views.items`).
 * Asked "go to the tasks", a viewer's seat answers as it does for a list
 * the app does not have, and a model's move there is not kept; an owner's
 * goes. The viewer's own task is still a record to go to by name: the
 * list's roles hide a page, never a record.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../core/tests/document/fixtures/tasks.gdd.json"), "utf8"));
const compiled = compileDocument({ ...tasks, views: { ...tasks.views, items: [...tasks.views.items, { id: "tasks", of: "task", draws: "list", roles: ["owner"] }] } }, { today: () => "2026-10-06" });
if (!compiled.ok) throw new Error(`tasks with a list said for the owners did not compile: ${JSON.stringify(compiled.findings)}`);
const app = compiled.app as GraviewApp<AnySchema>;

const OWNER: Principal = { kind: "human", id: "p1", roles: ["owner"] };
const VIEWER: Principal = { kind: "human", id: "p2", roles: ["viewer"] };
const seed = {
  nodes: [
    { id: "t1", kind: "task", label: "Write the brief", status: "todo", createdBy: "p2" },
    { id: "p1", kind: "person", label: "Ada" },
    { id: "p2", kind: "person", label: "Grace" },
  ],
  edges: [{ id: "e1", kind: "assigned-to", from: "t1", to: "p2" }],
};
const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), snapshot: seed as never });
// As the seat in the Shell is handed them: from the places its views name, arranged as the bar arranges them.
const places = placesFromViews(app.schema, placesOf(app).flatMap((place) => (place.kind !== null && place.address.startsWith("/places/") ? [{ kind: place.kind, as: place.slug, title: place.title }] : [])), { pages: app.pages!, items: app.viewItems! });

describe("go to a kind's list said for a role", () => {
  it("answers a seat outside the roles as for a list there is not", () => {
    const asked = resolveAsk(store, "go to the tasks", { principal: VIEWER, places });
    const unknown = resolveAsk(store, "go to the invoices", { principal: VIEWER, places });
    expect(asked).toEqual({ unresolved: true, say: NOTHING_BY_THAT_NAME });
    expect(asked).toEqual(unknown);
    expect(resolveAsk(store, "tasks", { principal: VIEWER, places })).not.toHaveProperty("moves");
    expect(resolveAsk(store, "doing tasks", { principal: VIEWER, places })).not.toMatchObject({ moves: [{ to: "kind" }] });
  });

  it("takes a seat in the roles there", () => {
    expect(resolveAsk(store, "go to the tasks", { principal: OWNER, places })).toMatchObject({ about: "place", moves: [{ to: "kind", kind: "task", address: "/tasks" }] });
    expect(resolveAsk(store, "doing tasks", { principal: OWNER, places })).toMatchObject({ about: "kind", moves: [{ to: "kind", kind: "task" }] });
  });

  it("keeps no model's move to it for a seat outside the roles, and keeps the record and the other lists", () => {
    expect(movesFromNames(store, ["Tasks"], { principal: VIEWER, places })).toEqual([]);
    expect(movesFromNames(store, ["Tasks"], { principal: OWNER, places }).map((move) => move.address)).toEqual(["/tasks"]);
    expect(resolveAsk(store, "go to Write the brief", { principal: VIEWER, places })).toMatchObject({ moves: [{ to: "record", id: "t1" }] });
    expect(resolveAsk(store, "go to the people", { principal: VIEWER, places })).toMatchObject({ moves: [{ address: "/people" }] });
    expect(resolveAsk(store, "go to the board", { principal: VIEWER, places })).toMatchObject({ moves: [{ address: "/places/the-board" }] });
  });

  it("judges by the views where they are handed, whatever places come with it, even places already kept to the seat or none", () => {
    for (const handed of [placesOf(app, { principal: VIEWER }), undefined]) {
      const context = { principal: VIEWER, pages: app.pages!, items: app.viewItems!, ...(handed ? { places: handed } : {}) };
      expect(resolveAsk(store, "go to the tasks", context)).toEqual({ unresolved: true, say: NOTHING_BY_THAT_NAME });
      expect(resolveAsk(store, "doing tasks", context)).not.toMatchObject({ moves: [{ to: "kind" }] });
    }
    expect(resolveAsk(store, "go to the tasks", { principal: OWNER, pages: app.pages!, items: app.viewItems!, places: placesOf(app, { principal: OWNER }) })).toMatchObject({ moves: [{ address: "/tasks" }] });
    // As a turn carries it: the app's arrangement, from the app the seat is mounted with.
    expect(movesFromNames(store, ["Tasks"], { principal: VIEWER, app, places: placesOf(app, { principal: VIEWER }) } as never)).toEqual([]);
  });

  it("reads placesOf(app) the same, handed whole", () => {
    expect(resolveAsk(store, "go to the tasks", { principal: VIEWER, places: placesOf(app) })).toEqual({ unresolved: true, say: NOTHING_BY_THAT_NAME });
    expect(resolveAsk(store, "go to the tasks", { principal: OWNER, places: placesOf(app) })).toMatchObject({ moves: [{ address: "/tasks" }] });
  });
});
