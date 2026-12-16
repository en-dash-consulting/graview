import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createViewRegistry, seesByRole, Store, viewsSeenBy, type AnySchema, type GraviewApp, type HostView, type Principal } from "../../src/index.js";
import { checkApp, compileDocument } from "../../src/check.js";
import { editDocument } from "../../src/document/index.js";
import { placesOf } from "../../src/seat.js";
import { describePlace } from "../../src/describe.js";

/**
 * A PLACE AND A VIEW SAY WHICH ROLES SEE THEM (Graview HQ
 * feature:f-places-and-views-by-role).
 *
 * A client-facing app keeps the team's places from its clients: a lens's
 * `roles` and a view manifest's `roles` name the roles drawn it,
 * `"visitor"` among them. A seat outside is not drawn it, not offered it
 * and told nothing of it — the registry every face reads passes it over,
 * the places a host lists leave it out, and `describe_place` answers it as
 * a place the app does not have. `graview check` refuses a role the app
 * does not declare.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "../document/fixtures/tasks.gdd.json"), "utf8"));
const withRoles = (roles: unknown) => ({ ...tasks, views: { ...tasks.views, items: [{ ...tasks.views.items[0], roles }, { id: "the-welcome", title: "The welcome", of: "task", draws: "blocks", options: { blocks: [{ headline: "Welcome" }] }, roles: ["viewer", "visitor"] }] } });
const compiled = compileDocument(withRoles(["owner"]), { today: () => "2026-10-06" });
if (!compiled.ok) throw new Error("tasks with roles did not compile");
const app = compiled.app as GraviewApp<AnySchema>;

const OWNER: Principal = { kind: "human", id: "p1", roles: ["owner"] };
const VIEWER: Principal = { kind: "human", id: "p2", roles: ["viewer"] };
const VISITOR: Principal = { kind: "human", id: "anonymous", shared: true };
const STRANGER: Principal = { kind: "human", id: "p9", roles: [] };

const seed = { nodes: [{ id: "t1", kind: "task", label: "Write the brief", status: "todo" }, { id: "p1", kind: "person", label: "Ada" }, { id: "p2", kind: "person", label: "Grace" }], edges: [] };
const store = () => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), snapshot: seed as never });

describe("who is drawn a place or a view said by role", () => {
  it("is everybody where it says no roles, a seat holding one where it does, a visitor where it names visitor, and the system always", () => {
    expect(seesByRole(undefined, STRANGER)).toBe(true);
    expect(seesByRole(["owner"], OWNER)).toBe(true);
    expect(seesByRole(["owner"], VIEWER)).toBe(false);
    expect(seesByRole(["owner"], undefined)).toBe(false);
    expect(seesByRole(["visitor"], VISITOR)).toBe(true);
    expect(seesByRole(["visitor"], { kind: "visitor", id: "v1", roles: ["visitor"] })).toBe(true);
    expect(seesByRole(["visitor"], OWNER)).toBe(false);
    expect(seesByRole(["owner"], { kind: "system" })).toBe(true);
    // An agent is drawn what both it and the person it acts for hold.
    expect(seesByRole(["owner"], { kind: "agent", id: "a1", onBehalfOf: VIEWER })).toBe(false);
    expect(seesByRole(["owner"], { kind: "agent", id: "a1", onBehalfOf: OWNER })).toBe(true);
  });
});

describe("the registry as one seat is drawn it", () => {
  const registry = () => {
    const views = createViewRegistry<AnySchema, string>(app.schema);
    views.register("task", { cardinality: "many", fidelity: "full" }, "the tasks' own list");
    views.register("task", { cardinality: "many", fidelity: "full" }, "the team's board", { title: "The board", roles: ["owner"], name: "board" });
    views.register("task", { cardinality: "one", fidelity: "full" }, "the team's notes on a task", { name: "notes", roles: ["owner"] });
    views.home?.("the app's home");
    views.home?.("the team's home", { name: "team-home", roles: ["owner"] });
    return views;
  };

  it("is the registry itself where nothing says roles", () => {
    const plain = createViewRegistry<AnySchema, string>(app.schema);
    plain.register("task", { cardinality: "many", fidelity: "full" }, "a list", { title: "The list" });
    expect(viewsSeenBy(plain, VIEWER)).toBe(plain);
  });

  it("draws a seat in the role everything", () => {
    const seen = viewsSeenBy(registry(), OWNER);
    expect(seen.places().map((place) => place.title)).toEqual(["The board"]);
    expect(seen.resolve("task", { cardinality: "many", fidelity: "full" }, "the-board")?.view).toBe("the team's board");
    expect(seen.resolve("task", { cardinality: "one", fidelity: "full" })?.view).toBe("the team's notes on a task");
    expect(seen.homeView?.()).toBe("the team's home");
  });

  it("offers a seat outside the role none of it, and draws what the kind drew before in its place", () => {
    const seen = viewsSeenBy(registry(), VIEWER);
    expect(seen.places()).toEqual([]);
    expect(seen.resolve("task", { cardinality: "many", fidelity: "full" }, "the-board")?.view).toBe("the tasks' own list");
    expect(seen.lookup("task", { cardinality: "many", fidelity: "full" })).toBe("the tasks' own list");
    expect(seen.resolve("task", { cardinality: "one", fidelity: "full" })?.view).toBe("the tasks' own list");
    expect(seen.homeView?.()).toBe("the app's home");
    expect(seen.registrations().map((one) => one.view)).not.toContain("the team's board");
    expect(seen.all().some((one) => one.view === "the team's board" || one.view === "the team's notes on a task")).toBe(false);
  });
});

describe("the places a host lists for one seat", () => {
  const view: HostView = { name: "plan", title: "The plan", attach: "task", cardinality: "many", roles: ["owner"] };

  it("leaves out the places and views said for roles it holds none of", () => {
    const titles = (principal: Principal) => placesOf(app, { views: [view], principal }).map((place) => place.title);
    expect(titles(OWNER)).toEqual(expect.arrayContaining(["The board", "The plan"]));
    expect(titles(OWNER)).not.toContain("The welcome");
    expect(titles(VIEWER)).toContain("The welcome");
    expect(titles(VIEWER)).not.toContain("The board");
    expect(titles(VIEWER)).not.toContain("The plan");
    expect(titles(VISITOR)).toContain("The welcome");
    // Unsaid, a host's list is every place, as before.
    expect(placesOf(app, { views: [view] }).map((place) => place.title)).toEqual(expect.arrayContaining(["The board", "The plan", "The welcome"]));
  });

  it("does not open a seat on a place it is not drawn, though the arrangement names it first", () => {
    expect(placesOf(app, { principal: OWNER }).find((place) => place.first)?.title).toBe("The board");
    expect(placesOf(app, { principal: VIEWER }).find((place) => place.first)?.title).not.toBe("The board");
  });
});

describe("describe_place for one seat", () => {
  it("describes a place the seat is drawn", () => {
    const said = describePlace(store(), OWNER, "the-board", { app });
    expect(said.ok).toBe(true);
  });

  it("answers a place the seat is not drawn as one the app does not have, and names it among none", () => {
    const said = describePlace(store(), VIEWER, "the-board", { app });
    expect(said.ok).toBe(false);
    if (said.ok) return;
    expect(said.places).not.toContain("the-board");
    expect(said.error).not.toContain("The board");
    const whole = placesOf(app).find((place) => place.slug === "the-board")!;
    expect(describePlace(store(), VIEWER, whole, { app }).ok).toBe(false);
  });

  it("tells a seat nothing of a host's view said for roles it holds none of", () => {
    const views = [{ name: "plan", title: "The plan", attach: "task", cardinality: "many" as const, roles: ["owner"] }, { name: "notes", attach: "task", cardinality: "one" as const, roles: ["owner"] }];
    expect(describePlace(store(), OWNER, "the-plan", { app, views }).ok).toBe(true);
    const outside = describePlace(store(), VIEWER, "the-plan", { app, views });
    expect(outside.ok).toBe(false);
    const record = describePlace(store(), OWNER, "t1", { app, views });
    expect(record.ok && JSON.stringify(record.description)).toContain('"name":"notes"');
  });
});

describe("graview check and the roles a place is said for", () => {
  const codes = (roles: unknown) => checkApp({ ...app, viewItems: [{ ...app.viewItems![0]!, roles }] } as never).findings.filter((one) => one.code.startsWith("place-role"));

  it("refuses a role the app does not declare", () => {
    const found = codes(["owners"]);
    expect(found.map((one) => [one.severity, one.code, one.where])).toEqual([["error", "place-role-undeclared", "views.items.0.roles"]]);
    expect(found[0]!.message).toContain('"owners"');
  });

  it("refuses a roles list that is not one", () => {
    expect(codes("owner").map((one) => one.code)).toEqual(["place-roles-shape"]);
    expect(codes([]).map((one) => one.code)).toEqual(["place-roles-shape"]);
  });

  it("takes the app's own roles and visitor", () => {
    expect(codes(["owner", "viewer", "visitor"])).toEqual([]);
  });

  it("refuses a host's view naming a role the app does not declare", () => {
    const found = checkApp(app as never, { views: [{ name: "plan", title: "The plan", attach: "task", cardinality: "many", roles: ["client"] }] } as never).findings.filter((one) => one.code === "place-role-undeclared");
    expect(found.map((one) => one.where)).toEqual(["views.plan.roles"]);
  });
});

describe("a lens added by an edit, said for roles", () => {
  const lens = { op: "add-view", title: "The plan", draws: "blocks", of: "task", options: { blocks: [{ headline: "Plan" }] } };

  it("keeps the roles it is said for", () => {
    const edited = editDocument(tasks, [{ ...lens, roles: ["owner", "visitor"] }]);
    expect(edited.ok && (edited.document.views?.["items"] as { title?: string; roles?: unknown }[]).find((one) => one.title === "The plan")?.roles).toEqual(["owner", "visitor"]);
  });

  it("refuses a role the app does not declare", () => {
    const edited = editDocument(tasks, [{ ...lens, roles: ["client"] }]);
    expect(edited.ok).toBe(false);
    expect(!edited.ok && edited.findings[0]?.code).toBe("place-role-undeclared");
  });
});
