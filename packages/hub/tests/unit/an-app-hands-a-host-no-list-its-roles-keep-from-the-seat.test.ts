import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocumentWithoutCheck } from "@graview/core/document";
import { describe, expect, it } from "vitest";
import { answerInApp } from "../../src/runtime/in-app.js";
import { shapeOf, shapeSeenBy } from "../../src/runtime/shape.js";
import type { AppCloud, AppFound } from "../../src/runtime/types.js";

/**
 * AN APP HANDS A HOST NO LIST ITS ROLES KEEP FROM THE SEAT (Graview HQ
 * feature:f-kind-list-roles-every-door).
 *
 * The tasks app's list of tasks is the owners' (its list item's `roles` in `views.items`).
 * Its in-app end answers a viewer's cloud with the tasks counted and where
 * each task's page is, and no path to the list; an owner's with both. The
 * shape names the list among the places only to the owner, and a record a
 * viewer finds still carries its own page.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../core/tests/document/fixtures/tasks.gdd.json"), "utf8"));
const compiled = compileDocumentWithoutCheck({ ...tasks, views: { ...tasks.views, items: [...tasks.views.items, { id: "tasks", of: "task", draws: "list", roles: ["owner"] }] } });
if (!compiled.ok) throw new Error("tasks did not compile");
const app = compiled.app as GraviewApp<AnySchema>;
const store = new Store<AnySchema>({
  schema: app.schema,
  mutations: app.mutations ?? [],
  ...(app.policy ? { policy: app.policy } : {}),
  snapshot: {
    nodes: [
      { id: "t1", kind: "task", label: "Write the brief", status: "todo", createdBy: "p2" },
      { id: "p1", kind: "person", label: "Ada" },
      { id: "p2", kind: "person", label: "Grace" },
    ],
    edges: [{ id: "e1", kind: "assigned-to", from: "t1", to: "p2" }],
  } as never,
});
const OWNER: Principal = { kind: "human", id: "p1", roles: ["owner"] };
const VIEWER: Principal = { kind: "human", id: "p2", roles: ["viewer"] };
const budget = { ms: 60_000, records: 10_000 };
const cloudAs = (principal: Principal) => answerInApp(store, app, principal, { q: "cloud", most: 50, budget }, { today: "2026-10-06", now: () => 0 }) as AppCloud;

describe("the in-app end and a kind's list said for a role", () => {
  it("hands a seat outside the roles no path to the list, and where its records open", () => {
    const task = cloudAs(VIEWER).kinds.find((one) => one.kind === "task");
    expect(task).toEqual({ kind: "task", count: 1, records: "/tasks" });
    expect(cloudAs(VIEWER).kinds.find((one) => one.kind === "person")).toMatchObject({ path: "/people" });
  });

  it("hands a seat in the roles the list's path", () => {
    expect(cloudAs(OWNER).kinds.find((one) => one.kind === "task")).toEqual({ kind: "task", count: 1, records: "/tasks", path: "/tasks" });
  });

  it("keeps a found record's own page, and names the list among the places only to a seat in the roles", () => {
    const found = answerInApp(store, app, VIEWER, { q: "find", words: "brief", conditions: [], limit: 5, budget }, { today: "2026-10-06", now: () => 0 }) as AppFound;
    expect(found.hits.map((hit) => hit.path)).toEqual(["/tasks/t1"]);
    const shape = shapeOf(app as never);
    expect(shapeSeenBy(shape, OWNER).places.map((place) => place.as)).toContain("tasks");
    expect(shapeSeenBy(shape, VIEWER).places.map((place) => place.as)).not.toContain("tasks");
  });
});
