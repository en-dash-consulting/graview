// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { declaredViews, fetchDeclaredLenses, PLACE_MENU_EVENT } from "@graview/primitives";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PagesApp } from "../../src/index.js";
import { theOneFaceHasCome } from "./on-the-one-face.js";

/**
 * THE SCENE OPENS NO LIST ITS ROLES KEEP FROM A SEAT (Graview HQ
 * feature:f-kind-list-roles-every-door).
 *
 * The tasks app's list of tasks is the owners' (the list item's `roles` (`views.items`)).
 * The menu about the tasks as a whole — what the scene's district and the
 * bar's entry open — offers an owner Open, and a viewer no Open, no new
 * tab and no way to the map's list; the city's district of tasks is a name
 * an owner presses to open the list and a viewer reads. The people's list,
 * said for nobody, stays offered to both.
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

let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
});

async function until(holds: () => boolean, what: string, within = 5000) {
  for (const end = Date.now() + within; ; ) {
    await act(async () => {
      await vi.dynamicImportSettled();
      await new Promise((done) => setTimeout(done, 10));
    });
    if (holds()) return;
    if (Date.now() > end) throw new Error(`waited ${within} ms for ${what}`);
  }
}

async function drawn(principal: Principal, path: string) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={{ store: storeOf(), views: declaredViews(app), principal }} initialPath={path} />));
  await act(async () => new Promise((done) => setTimeout(done, 20)));
  await theOneFaceHasCome(host);
  cleanup = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return host;
}

const menu = () => document.querySelector<HTMLElement>('[data-testid="context-menu"]');
const rows = () => [...(menu()?.querySelectorAll<HTMLElement>("[data-menu-item]") ?? [])].map((button) => button.getAttribute("data-menu-item"));

/** The menu about a kind as a whole, as the bar's entry and the scene's district ask the face for it. */
async function menuAbout(host: HTMLElement, kind: string): Promise<readonly (string | null)[]> {
  const face = host.querySelector("[data-graview-face='pages']")!;
  expect(face, "the routed face").not.toBeNull();
  await act(async () => void face.dispatchEvent(new CustomEvent(PLACE_MENU_EVENT, { detail: { x: 40, y: 60, face: "pages", about: [`aggregate:${kind}`], title: kind } })));
  await until(() => menu() !== null && rows().length > 0, "the menu to open");
  const said = rows();
  await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await until(() => menu() === null, "the menu to close");
  return said;
}

describe("the menu about a kind whose list is said for a role", () => {
  it("offers a seat in the role Open, and a seat outside it none", async () => {
    const owner = await drawn(OWNER, "/people");
    expect(await menuAbout(owner, "task")).toEqual(expect.arrayContaining(["open", "open-in-a-new-tab"]));
    await cleanup?.();
    cleanup = undefined;
    const viewer = await drawn(VIEWER, "/people/p1");
    const said = await menuAbout(viewer, "task");
    expect(said).not.toContain("open");
    expect(said).not.toContain("open-in-a-new-tab");
    expect(said).not.toContain("in-the-scene");
    // The people's list, said for nobody, is still offered to the viewer.
    expect(await menuAbout(viewer, "person")).toContain("open");
  });
});

describe("the city's district of a kind whose list is said for a role", () => {
  it("opens the list for a seat in the role, and is only its name for a seat outside it", async () => {
    const owner = await drawn(OWNER, "/");
    await until(() => owner.querySelector('[data-graview-district-tag="task"]') !== null, "the districts to be named");
    expect(owner.querySelector('[data-graview-district-open="task"]')).not.toBeNull();
    await cleanup?.();
    cleanup = undefined;
    const viewer = await drawn(VIEWER, "/");
    await until(() => viewer.querySelector('[data-graview-district-tag="task"]') !== null, "the districts to be named");
    expect(viewer.querySelector('[data-graview-district-open="task"]')).toBeNull();
    expect(viewer.querySelector('[data-graview-district-closed="task"]')?.textContent).toContain("Tasks");
    expect(viewer.querySelector('[data-graview-district-open="person"]')).not.toBeNull();
  });
});

describe("another kind's list, related to one said for a role", () => {
  it("names the related list to a seat outside its roles without linking it, and links it for a seat in them", async () => {
    const linksOn = (host: HTMLElement) => [...(host.querySelector("[data-graview-one-face-page]") ?? host).querySelectorAll("a[href]")].map((a) => a.getAttribute("href") ?? "");
    const viewer = await drawn(VIEWER, "/people");
    expect(viewer.querySelector('[data-relation="assigned-to"]')?.textContent).toMatch(/\S/);
    expect(linksOn(viewer).some((href) => href === "/tasks" || href.startsWith("/tasks?"))).toBe(false);
    await cleanup?.();
    cleanup = undefined;
    const owner = await drawn(OWNER, "/people");
    expect(linksOn(owner)).toContain("/tasks");
  });
});
