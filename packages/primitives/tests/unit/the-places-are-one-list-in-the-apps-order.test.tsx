// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, Store, z, type AnySchema, type GraviewApp, type NavDeclaration, type ViewItem } from "@graview/core";
import { createViews, GraviewProvider } from "@graview/react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { AppBar, barPlaces, type BarPlace } from "../../src/index.js";
import { navPlaces } from "../../src/app-bar.js";

/**
 * THE PLACES ARE ONE LIST, IN THE APP'S ORDER (Graview HQ feature:f-nav-one-list-of-places).
 * The menu split an app's places under "Lists" and "Pictures": how the app
 * is built, not something a visitor needs. Every nav now lists them as one
 * column with no heading, in the order `views.items` says them — the one
 * control's list, More, a phone's sheet and the side nav alike.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "tasks" });
const project = defineNode("project", { fields: z.object({ label: z.string() }), plural: "projects" });
const schema = createSchema([task, project]);
// A picture declared between the two lists.
const items: readonly ViewItem[] = [
  { id: "projects", of: "project", draws: "list" },
  { id: "the-week", title: "The week", of: "task", draws: "calendar" },
  { id: "tasks", of: "task", draws: "list" },
];
const ORDER = ["Home", "Projects", "The week", "Tasks"];

let host: HTMLDivElement | undefined;
let root: Root | undefined;
const realRect = Element.prototype.getBoundingClientRect;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  host = undefined;
  root = undefined;
  Element.prototype.getBoundingClientRect = realRect;
});

function barAs(width: number) {
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const box = (left: number, w: number) => ({ x: left, y: 0, left, top: 0, right: left + w, bottom: 48, width: w, height: 48, toJSON: () => ({}) }) as DOMRect;
    if (this.classList.contains("graview-bar") || this.classList.contains("graview-bar-row")) return box(0, width);
    if (this.classList.contains("graview-bar-end")) return box(width - 238, 230);
    if (this.classList.contains("graview-nav-side")) return box(0, 232);
    return box(0, 0);
  };
}

function setUp(nav?: NavDeclaration) {
  const store = new Store({ schema, mutations: [], invariants: [], snapshot: { nodes: [], edges: [] } as never });
  const pages = nav ? { nav } : {};
  const views = createViews(schema).arrange!(pages, items);
  const app = { name: "Hive", schema, viewItems: items, pages } as unknown as GraviewApp<AnySchema>;
  return { store, views, app };
}

function draw(nav: NavDeclaration | undefined, places: readonly BarPlace[]) {
  const { store, views, app } = setUp(nav);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <GraviewProvider store={store as never} views={views as never} app={app as never}>
        <AppBar brand={undefined} name="Hive" home={{ href: "/", current: false }} places={places} current="kind:project" reach={{ href: (path) => path }} find={false} tools={null} />
      </GraviewProvider>,
    ),
  );
}

const names = (selector: string) => [...document.querySelectorAll(`${selector} [data-place-path]`)].map((entry) => entry.textContent?.trim());

describe("the app's places", () => {
  it("come from barPlaces in the order views.items says them, a picture between the lists it was declared between", () => {
    const { store, app } = setUp();
    // The week as a host's registry holds it, registered after the lists.
    const views = createViews(schema).register("task", { cardinality: "many", fidelity: "full" }, (() => null) as never, { title: "The week", lens: "calendar", name: "the-week" });
    views.arrange!({}, items);
    expect(barPlaces({ store: store as never, views: views as never, app: app as never }).map((place) => place.label)).toEqual(ORDER);
  });

  it("are one list with no heading in a phone's sheet, in that order, whatever the style", () => {
    // Handed in the bar's old order, lists first: the nav lists them as the app says them.
    const old: BarPlace[] = [
      { key: "home", label: "Home", path: "/", group: "home" },
      { key: "kind:project", label: "Projects", path: "/projects", group: "lists", kind: "project" },
      { key: "kind:task", label: "Tasks", path: "/tasks", group: "lists", kind: "task" },
      { key: "place:task:the-week", label: "The week", path: "/places/the-week", group: "pictures", kind: "task" },
    ];
    for (const style of ["bar", "pill", "side"] as const) {
      barAs(390);
      draw({ style }, old);
      act(() => document.querySelector<HTMLElement>('[data-testid="app-places-open"]')!.click());
      const sheet = document.querySelector<HTMLElement>('[data-testid="app-places"]')!;
      expect([style, names('[data-testid="app-places"]')]).toEqual([style, ORDER]);
      expect([style, sheet.querySelectorAll("ul").length, sheet.querySelectorAll("p, [role=group]").length]).toEqual([style, 1, 0]);
      expect(sheet.textContent).not.toMatch(/\bLists\b|\bPictures\b/);
      act(() => root?.unmount());
      root = undefined;
      host?.remove();
    }
    // And the side nav on a desk, in the same order.
    barAs(1440);
    draw({ style: "side" }, old);
    expect(names('[data-testid="app-nav-side"]')).toEqual(ORDER);
  });

  it("keep a form right after its kind's list, and a host's view where pages.order put it", () => {
    const places: BarPlace[] = [
      { key: "home", label: "Home", path: "/", group: "home" },
      { key: "place:task:to-do", label: "To do", path: "/places/to-do", group: "lists", kind: "task" },
      { key: "kind:project", label: "Projects", path: "/projects", group: "lists", kind: "project" },
      { key: "kind:task", label: "Tasks", path: "/tasks", group: "lists", kind: "task" },
      { key: "place:task:add-a-task", label: "Add a task", path: "/places/add-a-task", group: "lists", kind: "task" },
      { key: "place:task:the-week", label: "The week", path: "/places/the-week", group: "pictures", kind: "task" },
    ];
    expect(navPlaces(places, [...items]).map((place) => place.label)).toEqual(["Home", "To do", "Projects", "The week", "Tasks", "Add a task"]);
  });
});
