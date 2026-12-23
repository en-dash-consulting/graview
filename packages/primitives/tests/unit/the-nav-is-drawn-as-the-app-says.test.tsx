// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import axe from "axe-core";
import { createSchema, defineNode, Store, z, type AnySchema, type GraviewApp, type NavDeclaration, type ViewItem } from "@graview/core";
import { createViews, GraviewProvider } from "@graview/react";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppBar, type BarFind, type BarPlace } from "../../src/index.js";
import { sideNavPlaces } from "../../src/app-bar.js";

/**
 * THE NAV IS DRAWN AS THE APP SAYS (Graview HQ feature:f-nav-styles-declared).
 * `pages.nav.style` is the full-width bar, a pill that ends before the one
 * menu's control, or a side nav: a rail at the page's left listing the
 * app's views in the order `appViews` says them. On a phone every style is
 * the pill, and a side nav's views open as a sheet from it. `pages.nav.omit`
 * leaves parts out. `pnpm verify nav-styles` draws each in a real browser.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "tasks" });
const project = defineNode("project", { fields: z.object({ label: z.string() }), plural: "projects" });
const schema = createSchema([task, project]);
// The views as the app says them: the lists in the arrangement's order (projects first, though task is declared first), then a picture.
const items: readonly ViewItem[] = [
  { id: "projects", of: "project", draws: "list" },
  { id: "tasks", of: "task", draws: "list" },
  { id: "the-week", title: "The week", of: "task", draws: "calendar" },
];
// The places as `barPlaces` would hand them, in the bar's own order.
const places: readonly BarPlace[] = [
  { key: "home", label: "Home", path: "/", group: "home" },
  { key: "kind:task", label: "Tasks", path: "/tasks", group: "lists", kind: "task" },
  { key: "kind:project", label: "Projects", path: "/projects", group: "lists", kind: "project" },
  { key: "place:task:the-week", label: "The week", path: "/places/the-week", group: "pictures", kind: "task" },
];

let host: HTMLDivElement | undefined;
let root: Root | undefined;
const realRect = Element.prototype.getBoundingClientRect;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  host = undefined;
  root = undefined;
  Element.prototype.getBoundingClientRect = realRect;
  vi.restoreAllMocks();
});

/** jsdom lays nothing out: the bar is as wide as said, and the menu's control stands at its right end. */
function barAs(width: number) {
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const box = (left: number, w: number) => ({ x: left, y: 0, left, top: 0, right: left + w, bottom: 48, width: w, height: 48, toJSON: () => ({}) }) as DOMRect;
    if (this.classList.contains("graview-bar") || this.classList.contains("graview-bar-row")) return box(0, width);
    if (this.classList.contains("graview-bar-menu-at")) return box(width - 46, 30);
    // Search and the menu's control, together at the row's end: a 192 px box, 8 px, the 30 px control.
    if (this.classList.contains("graview-bar-end")) return box(width - 238, 230);
    if (this.classList.contains("graview-nav-side")) return box(0, 232);
    return box(0, 0);
  };
}

function draw(nav: NavDeclaration | undefined, options: { readonly current?: string; readonly onFind?: (find: BarFind | null) => void; readonly brand?: unknown } = {}) {
  const store = new Store({ schema, mutations: [], invariants: [], snapshot: { nodes: [], edges: [] } as never });
  const pages = { order: ["projects"], ...(nav ? { nav } : {}) };
  const views = createViews(schema).arrange!(pages, items);
  const app = { name: "Hive", schema, viewItems: items, pages } as unknown as GraviewApp<AnySchema>;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <GraviewProvider store={store as never} views={views as never} app={app as never}>
        <AppBar brand={options.brand as never} name="Hive" home={{ href: "/", current: options.current === "home" }} places={places} current={options.current ?? "kind:project"} reach={{ href: (path) => path }} find={Boolean(options.onFind)} {...(options.onFind ? { onFind: options.onFind } : {})} tools={null} />
      </GraviewProvider>,
    ),
  );
  return host;
}

const $ = (selector: string) => document.querySelector<HTMLElement>(selector);
const names = (selector: string) => [...document.querySelectorAll(`${selector} [data-place-path]`)].map((entry) => entry.textContent?.trim());

describe("the nav an app declares (Graview HQ feature:f-nav-styles-declared)", () => {
  it("is the full-width bar when the app says nothing, its places on the row", () => {
    barAs(1440);
    draw(undefined);
    expect($('[data-testid="app-bar"]')!.dataset).toMatchObject({ nav: "bar", navDrawn: "bar" });
    expect($('[data-testid="app-nav-side"]')).toBeNull();
    expect($('[data-testid="app-places-open"], [data-testid="app-places-standing"]')).not.toBeNull();
  });

  it("is a pill on a desk that ends before search and the one menu's control, which stand outside it together", () => {
    barAs(1440);
    draw({ style: "pill" }, { onFind: () => undefined });
    const header = $('[data-testid="app-bar"]')!;
    expect(header.dataset).toMatchObject({ nav: "pill", navDrawn: "pill" });
    // The row is the pill, and keeps clear of search and the control (230 px) by a gap either side: they stand outside it, cut out of the nav (Graview HQ feature:f-search-box-beside-the-indicator).
    expect(header.style.getPropertyValue("--graview-nav-pill-end")).toBe("246px");
    const end = header.querySelector(".graview-bar-end")!;
    expect(end.contains(header.querySelector('[data-testid="app-menu-open"]'))).toBe(true);
    expect(end.contains(header.querySelector('[data-testid="app-find"]'))).toBe(true);
    const css = [...document.querySelectorAll("style")].map((one) => one.textContent).join("\n");
    expect(css).toMatch(/\.graview-bar\[data-nav-drawn=pill\] \.graview-bar-end\{position:absolute!important/);
  });

  it("is a side nav on a desk: a rail of Home and the app's views in the order it says them, the current one marked, none on the row", async () => {
    barAs(1440);
    draw({ style: "side" });
    expect($('[data-testid="app-bar"]')!.dataset).toMatchObject({ nav: "side", navDrawn: "side" });
    const rail = $('[data-testid="app-nav-side"]')!;
    expect(rail.tagName).toBe("NAV");
    expect(rail.getAttribute("aria-label")).toBe("The app’s views");
    expect(names('[data-testid="app-nav-side"]')).toEqual(["Home", "Projects", "Tasks", "The week"]);
    expect(rail.querySelector('[aria-current="page"]')?.textContent).toBe("Projects");
    expect($('.graview-bar-row [data-testid="app-places-open"], [data-testid="app-places-standing"], [data-testid="app-place-line"]')).toBeNull();
    // The page keeps clear of it.
    expect(document.documentElement.hasAttribute("data-graview-nav-side")).toBe(true);
    expect(document.documentElement.style.getPropertyValue("--graview-nav-side")).toBe("232px");
    const result = await axe.run(rail, { rules: { region: { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
    act(() => root?.unmount());
    root = undefined;
    expect(document.documentElement.hasAttribute("data-graview-nav-side")).toBe(false);
  });

  it("is the pill on a phone whatever the style, the place you are on in it and every view a sheet from it, in its order, with no line of its own under the bar", () => {
    for (const style of ["bar", "pill", "side"] as const) {
      barAs(390);
      draw({ style });
      expect($('[data-testid="app-bar"]')!.dataset).toMatchObject({ nav: style, navDrawn: "pill" });
      expect($('[data-testid="app-nav-side"]')).toBeNull();
      expect($('[data-testid="app-place-line"]'), style).toBeNull();
      const open = $('.graview-bar-views [data-testid="app-places-open"]')!;
      expect(open, style).not.toBeNull();
      expect(open.textContent).toContain("Projects");
      act(() => open.click());
      const sheet = $('[data-testid="app-places"]')!;
      expect(sheet.hasAttribute("data-sheet")).toBe(true);
      expect(sheet.hidden).toBe(false);
      if (style === "side") expect(names('[data-testid="app-places"]')).toEqual(["Home", "Projects", "Tasks", "The week"]);
      act(() => root?.unmount());
      root = undefined;
      host?.remove();
    }
  });

  it("leaves out the places it names, and tells the face under it which of the inbox and Talk to leave out", () => {
    barAs(1440);
    const told: (BarFind | null)[] = [];
    draw({ style: "pill", omit: ["places", "inbox"] }, { onFind: (find) => told.push(find) });
    expect($('[data-testid="app-places-open"], [data-testid="app-places-standing"]')).toBeNull();
    expect([...(told.at(-1)?.omit ?? [])]).toEqual(["places", "inbox"]);
  });
});

describe("a declared nav under a face that draws again when told where Find is", () => {
  it("is told once: the bar keeps one nav while the declaration says the same, so the face is not told again on every draw", () => {
    barAs(1440);
    const store = new Store({ schema, mutations: [], invariants: [], snapshot: { nodes: [], edges: [] } as never });
    const pages = { nav: { style: "side" as const, omit: ["inbox" as const] } };
    const views = createViews(schema).arrange!(pages, items);
    const app = { name: "Hive", schema, viewItems: items, pages } as unknown as GraviewApp<AnySchema>;
    let told = 0;
    function Face() {
      const [, setFind] = useState<BarFind | null>(null);
      return <AppBar brand={undefined} name="Hive" home={{ href: "/", current: false }} places={places} current="kind:task" reach={{ href: (path) => path }} onFind={(find) => (told += 1, setFind(find))} tools={null} />;
    }
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() =>
      root!.render(
        <GraviewProvider store={store as never} views={views as never} app={app as never}>
          <Face />
        </GraviewProvider>,
      ),
    );
    expect(errors.mock.calls.map((call) => String(call[0])).filter((said) => said.includes("Maximum update depth"))).toEqual([]);
    expect(told).toBeLessThan(5);
    expect($('[data-testid="app-nav-side"]')).not.toBeNull();
  });
});

describe("a side nav's order (Graview HQ feature:f-nav-styles-declared)", () => {
  it("asks for one image of the app's logo whatever the style, on a desk and on a phone: the bar's own mark", () => {
    const logo = "/hive/logo.png";
    for (const width of [1440, 390])
      for (const style of ["bar", "pill", "side"] as const) {
        barAs(width);
        draw({ style }, { brand: { name: "Hive", logo } });
        const images = [...document.querySelectorAll("img")].filter((image) => image.getAttribute("src") === logo).map((image) => image.getAttribute("data-testid"));
        expect([style, width, images]).toEqual([style, width, ["app-mark"]]);
        act(() => root!.unmount());
        host!.remove();
        root = undefined;
      }
  });

  it("is the home and its jobs, then the app's views as appViews lists them, then whatever else the bar offers", () => {
    const job: BarPlace = { key: "job:waiting", label: "What's waiting?", path: "/~jobs/waiting", group: "lists", kind: "task" };
    const map: BarPlace = { key: "connections", label: "Connections", path: "/map", group: "pictures" };
    const ordered = sideNavPlaces([map, ...places, job], [
      { id: "projects", of: "project", draws: "list" },
      { id: "the-week", title: "The week", of: "task", draws: "calendar" },
      { id: "tasks", of: "task", draws: "list" },
    ]);
    expect(ordered.map((place) => place.key)).toEqual(["home", "job:waiting", "kind:project", "place:task:the-week", "kind:task", "connections"]);
  });
});
