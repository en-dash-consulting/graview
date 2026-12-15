// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { placesOf } from "@graview/core/seat";
import { declaredViews, fetchDeclaredLenses } from "@graview/primitives";
import { barPlaces } from "@graview/primitives/pages";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, describe, expect, it } from "vitest";
import { PagesApp } from "../../src/index.js";
import { renderPlace, renderSite } from "../../src/static.js";
import { theOneFaceHasCome, thePageIn } from "./on-the-one-face.js";

/**
 * A KIND'S LIST SAID FOR A ROLE IS DRAWN ONLY FOR IT (Graview HQ
 * feature:f-kind-list-roles).
 *
 * The tasks app's list of tasks is the owners': the list item's `roles` (`views.items`)
 * is `["owner"]`. A viewer is not offered it on the bar or among the
 * places, the static page writes no such page for them, and its address
 * lands as one the app does not have, as a lens said for the owners does.
 * The viewer still sees the task its sight shows it, and that task's own
 * page still opens: the list's roles hide a page, never a record.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../core/tests/document/fixtures/tasks.gdd.json"), "utf8"));
const compiled = compileDocument({ ...tasks, pages: {}, views: { ...tasks.views, items: [{ id: "tasks", of: "task", draws: "list", roles: ["owner"] }, ...tasks.views.items] } }, { today: () => "2026-10-06" });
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
const storeOf = () => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), snapshot: seed as never });

beforeAll(() => fetchDeclaredLenses());

async function drawn(principal: Principal, path: string) {
  const frame = document.createElement("div");
  document.body.appendChild(frame);
  const root = createRoot(frame);
  await act(async () => root.render(<PagesApp context={{ store: storeOf(), views: declaredViews(app), principal }} initialPath={path} />));
  await act(async () => new Promise((done) => setTimeout(done, 20)));
  await theOneFaceHasCome(frame);
  const page = thePageIn(frame) as HTMLElement;
  const links = [...frame.querySelectorAll("a[href]")].map((one) => one.getAttribute("href") ?? "");
  const out = { text: frame.textContent ?? "", page: page.textContent ?? "", heading: page.querySelector("[data-graview-page-title]")?.textContent ?? "", links };
  await act(async () => root.unmount());
  frame.remove();
  return out;
}

describe("a kind's list said for a role, on the pages face", () => {
  it("is offered on the bar to a seat in the role, and not to one outside it", () => {
    const owner = barPlaces({ store: storeOf() as never, principal: OWNER, views: declaredViews(app) });
    const viewer = barPlaces({ store: storeOf() as never, principal: VIEWER, views: declaredViews(app) });
    expect(owner.map((place) => place.path)).toContain("/tasks");
    expect(viewer.map((place) => place.path)).not.toContain("/tasks");
    // The people's list and the lens over tasks stay offered.
    expect(viewer.map((place) => place.path)).toContain("/people");
    expect(viewer.map((place) => place.path)).toContain("/places/the-board");
  });

  it("is offered on the home, its card and its count, only to a seat in the role", async () => {
    expect((await drawn(OWNER, "/")).links).toContain("/tasks");
    const viewer = await drawn(VIEWER, "/");
    expect(viewer.links).not.toContain("/tasks");
    expect(viewer.links).toContain("/people");
  });

  it("opens at its address for a seat in the role, and lands as no such list for one outside it", async () => {
    const owner = await drawn(OWNER, "/tasks");
    expect(owner.page).toContain("Write the brief");
    expect(owner.heading).not.toBe("No such kind of thing here.");
    const viewer = await drawn(VIEWER, "/tasks");
    expect(viewer.heading).toBe("No such kind of thing here.");
    expect(viewer.page).not.toContain("Write the brief");
  });

  it("is no place a seat outside the role opens on, nor is it offered by Find, the map or a record's related records", async () => {
    const first = compileDocument({ ...tasks, pages: { first: "tasks" }, views: { ...tasks.views, items: [{ id: "tasks", of: "task", draws: "list", roles: ["owner"] }, ...tasks.views.items] } }, { today: () => "2026-10-06" });
    if (!first.ok) throw new Error(JSON.stringify(first.findings));
    const opensOn = async (principal: Principal) => {
      const frame = document.createElement("div");
      document.body.appendChild(frame);
      const root = createRoot(frame);
      await act(async () => root.render(<PagesApp context={{ store: storeOf(), views: declaredViews(first.app as GraviewApp<AnySchema>), principal }} initialPath="/" />));
      await act(async () => new Promise((done) => setTimeout(done, 20)));
      await theOneFaceHasCome(frame);
      const heading = (thePageIn(frame) as HTMLElement).querySelector("[data-graview-page-title]")?.textContent ?? "";
      await act(async () => root.unmount());
      frame.remove();
      return heading;
    };
    expect(await opensOn(OWNER)).toBe("Tasks");
    expect(await opensOn(VIEWER)).not.toBe("No such kind of thing here.");
    for (const path of ["/search?q=brief", "/map", "/people/p2"]) {
      const viewer = await drawn(VIEWER, path);
      expect(viewer.links.some((href) => href === "/tasks" || href.startsWith("/tasks?")), path).toBe(false);
    }
    const owner = await drawn(OWNER, "/map");
    expect(owner.links).toContain("/tasks");
  });

  it("leaves a record of its kind the seat's sight shows it to open on its own page", async () => {
    const record = await drawn(VIEWER, "/tasks/t1");
    expect(record.heading).toContain("Write the brief");
    // Its trail names the list it is in, and does not link to it.
    expect(record.links).not.toContain("/tasks");
  });
});

describe("a kind's list said for a role, on the static page and among the places", () => {
  it("is written and listed only for a seat in the role, and the records the seat may see are still written", () => {
    expect(placesOf(app, { principal: VIEWER }).map((place) => place.address)).not.toContain("/tasks");
    const owner = renderSite(storeOf(), app, { viewer: OWNER, today: "2026-10-06" });
    const viewer = renderSite(storeOf(), app, { viewer: VIEWER, today: "2026-10-06" });
    expect(owner.pages.map((page) => page.address)).toContain("/tasks");
    expect(viewer.pages.map((page) => page.address)).not.toContain("/tasks");
    expect(viewer.pages.map((page) => page.address)).toContain("/tasks/t1");
    expect(renderPlace(storeOf(), app, "tasks", { viewer: VIEWER }).found).toBe(false);
    expect(renderPlace(storeOf(), app, "/tasks", { viewer: VIEWER }).found).toBe(false);
    expect(renderPlace(storeOf(), app, "tasks", { viewer: OWNER }).found).toBe(true);
    expect(renderPlace(storeOf(), app, "/tasks/t1", { viewer: VIEWER }).found).toBe(true);
    // The home said in words counts what its seat is drawn a list of.
    expect(renderPlace(storeOf(), app, "home", { viewer: OWNER }).html).toMatch(/1 task\b/);
    expect(renderPlace(storeOf(), app, "home", { viewer: VIEWER }).html).not.toMatch(/1 task\b/);
  });
});
