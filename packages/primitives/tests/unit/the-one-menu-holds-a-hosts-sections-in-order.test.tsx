// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import axe from "axe-core";
import { createSchema, defineNode, Store, type Principal, type SignIn } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider } from "@graview/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppBar, menuSections, registerDefaultViews, type BarFaces, type BarMenu } from "../../src/index.js";

/**
 * ONE MENU AT THE TOP RIGHT (Graview HQ feature:f-one-menu-top-right). The
 * bar had two menus — the app's, a chevron beside its name, and the
 * person's, a letter at the right end. Now one control at the bar's right
 * end — the host's mark where the host gives one, else the person — opens
 * one menu: search first, then This app, This workspace and Global. The
 * framework draws the sections, their heads and the search; a host fills
 * them; a section with no rows is not drawn. `pnpm verify chrome` holds the
 * same in a real browser, on a desk and a phone.
 */
let host: HTMLDivElement | undefined;
let root: Root | undefined;
const realRect = Element.prototype.getBoundingClientRect;
(Element.prototype as { scrollTo?: unknown }).scrollTo = () => {};
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  host = undefined;
  root = undefined;
  Element.prototype.getBoundingClientRect = realRect;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

function barAs(width: number) {
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const wide = this.classList.contains("graview-bar") ? width : 0;
    return { x: 0, y: 0, left: 0, top: 0, right: wide, bottom: 0, width: wide, height: 0, toJSON: () => ({}) } as DOMRect;
  };
}

function draw(node: ReactNode): HTMLDivElement {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(node));
  return host;
}

async function settled(holds: () => void): Promise<void> {
  for (const end = Date.now() + 4000; ; ) {
    await act(async () => {
      await vi.dynamicImportSettled();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    try {
      holds();
      return;
    } catch (error) {
      if (Date.now() > end) throw error;
    }
  }
}

const $ = (selector: string) => document.querySelector<HTMLElement>(selector);
const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];

const faces: BarFaces = {
  scene: { label: "Scene", current: false, go: () => undefined },
  pages: { label: "Pages", current: true, go: () => undefined },
};

const CLOUD_MARK = '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>';

/** A host's menu as Graview Cloud would hand it: its mark, its search, and rows for each section. */
function cloudMenu(found: string[] = []): BarMenu {
  return {
    mark: { icon: CLOUD_MARK, label: "Graview Cloud" },
    search: { label: "Search everywhere", onSearch: (words) => found.push(words) },
    app: { rows: [{ label: "Sharing", href: "/sharing" }, { label: "App settings", onSelect: () => undefined }] },
    workspace: { label: "Okafor household", rows: [{ label: "Switch workspace", href: "/workspaces" }, { label: "Other apps", href: "/apps" }] },
    global: { rows: [{ label: "Account settings", href: "/account" }, { label: "Sign out", onSelect: () => undefined }] },
  };
}

/** The bar with a box of Find's own in its place, as a face puts one there. */
function bar(props: { readonly menu?: BarMenu; readonly find?: boolean; readonly faces?: BarFaces }) {
  const { find = true, ...rest } = props;
  return draw(<AppBar brand={undefined} name="Homeflow" home={{ href: "/", current: true }} places={[]} current={null} reach={{}} find={find} findBox={find ? <input aria-label="Find anything" data-testid="find-box" /> : undefined} tools={null} {...rest} />);
}

async function opened(): Promise<HTMLElement> {
  act(() => $('[data-testid="app-menu-open"]')!.click());
  // Its rows are fetched with the bar's panes when it is first reached for: waited for, as a person waits.
  await settled(() => expect($('[data-testid="app-menu"] :is(button, a, input)')).not.toBeNull());
  return $('[data-testid="app-menu"]')!;
}

const sectionsOf = (menu: HTMLElement) => [...menu.querySelectorAll<HTMLElement>("[data-menu-section]")].map((one) => one.dataset["menuSection"]);

describe("which of the one menu's sections are drawn (menuSections)", () => {
  it("is search first, then This app, This workspace and Global, in that order", () => {
    expect(menuSections({ menu: cloudMenu(), finds: true, app: true, person: true })).toEqual(["search", "app", "workspace", "global"]);
  });

  it("draws no section with no rows: an empty workspace, a Global with neither a host's row nor a person", () => {
    expect(menuSections({ menu: { workspace: { rows: [] }, global: { rows: [] } }, finds: true, app: true, person: false })).toEqual(["search", "app"]);
    expect(menuSections({ menu: { app: { rows: [] } }, finds: false, app: false, person: false })).toEqual([]);
  });

  it("searches where the bar has this app's Find, or where the host reaches further, and nowhere else", () => {
    expect(menuSections({ finds: false, app: true, person: true })).toEqual(["app", "global"]);
    expect(menuSections({ menu: { search: { label: "Search everywhere", onSearch: () => undefined } }, finds: false, app: true, person: true })).toEqual(["search", "app", "global"]);
  });

  it("draws This app for a host's row alone, and Global for a host's row alone", () => {
    expect(menuSections({ menu: { app: { rows: [{ label: "Sharing" }] }, global: { rows: [{ label: "Sign out" }] } }, finds: false, app: false, person: false })).toEqual(["app", "global"]);
  });
});

describe("the one menu on the bar", () => {
  it("is one control at the bar's right end, the host's mark, and no menu beside the app's name", () => {
    barAs(1440);
    const at = bar({ faces, menu: cloudMenu() });
    const controls = at.querySelectorAll('[data-testid="app-menu-open"]');
    expect(controls).toHaveLength(1);
    // The person's own menu is gone: there is no second control.
    expect(at.querySelector('[data-testid="profile-button"]')).toBeNull();
    // The app's name only names the app: nothing that opens a menu stands beside it.
    expect(at.querySelector(".graview-bar-app [aria-controls]")).toBeNull();
    // At the right end: the last of the bar's tools.
    const tools = at.querySelector(".graview-bar-tools")!;
    expect(tools.lastElementChild!.contains(controls[0]!)).toBe(true);
    expect(controls[0]!.querySelector('[data-testid="app-menu-host-mark"] svg')).not.toBeNull();
    expect(controls[0]!.getAttribute("aria-label")).toBe("Graview Cloud — menu: search, Homeflow, Okafor household and Graview Cloud");
  });

  it("holds the host's sections in order, each under its head, the host's rows in each", async () => {
    barAs(1440);
    bar({ faces, menu: cloudMenu() });
    const menu = await opened();
    await settled(() => expect(menu.querySelector('[data-testid="app-menu-rows-workspace"]')).not.toBeNull());
    expect(sectionsOf(menu)).toEqual(["search", "app", "workspace", "global"]);
    const head = (section: string) => menu.querySelector<HTMLElement>(`[data-menu-section="${section}"]`)!;
    const said = (section: string) => document.getElementById(head(section).getAttribute("aria-labelledby")!)?.textContent;
    expect(said("app")).toBe("Homeflow");
    expect(said("workspace")).toBe("Okafor household");
    expect(said("global")).toBe("Graview Cloud");
    const rows = (section: string) => [...head(section).querySelectorAll('[data-testid="app-menu-row"]')].map((one) => one.textContent);
    expect(rows("app")).toEqual(["Sharing", "App settings"]);
    expect(rows("workspace")).toEqual(["Switch workspace", "Other apps"]);
    expect(rows("global")).toEqual(["Account settings", "Sign out"]);
    // The framework's own rows of This app come before the host's: the scene and the pages.
    expect(head("app").querySelector('[data-testid="app-face-scene"]')!.compareDocumentPosition(head("app").querySelector('[data-testid="app-menu-row"]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Search is first, and the first thing the keyboard reaches.
    expect(menu.querySelector("button, a, input")!.getAttribute("data-testid")).toBe("app-menu-search-box");
    const result = await axe.run(menu, { rules: { region: { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("draws no section the host gives no rows, and no workspace where it gives none", async () => {
    barAs(1440);
    bar({ menu: { workspace: { rows: [] }, global: { rows: [{ label: "Sign out", onSelect: () => undefined }] } } });
    const menu = await opened();
    expect(sectionsOf(menu)).toEqual(["search", "global"]);
    expect(menu.querySelector('[data-menu-section="workspace"]')).toBeNull();
  });

  it("hands what is typed at its top to this app's Find, with the keyboard, and the host's search the words", async () => {
    barAs(1440);
    const found: string[] = [];
    const at = bar({ menu: { search: cloudMenu(found).search! } });
    let menu = await opened();
    const box = menu.querySelector<HTMLInputElement>('[data-testid="app-menu-search-box"]')!;
    expect(box.getAttribute("aria-label")).toBe("Search Homeflow");
    act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(box, "boiler");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    // With a search beyond this app, the words wait for which: the host's row says them.
    expect(menu.querySelector('[data-testid="app-menu-search-beyond"]')!.textContent).toBe("Search everywhere: “boiler”");
    act(() => menu.querySelector<HTMLButtonElement>('[data-testid="app-menu-search-beyond"]')!.click());
    expect(found).toEqual(["boiler"]);
    expect(menu.hidden).toBe(true);
    // Enter takes them to this app's Find on the bar instead.
    menu = await opened();
    const again = menu.querySelector<HTMLInputElement>('[data-testid="app-menu-search-box"]')!;
    act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(again, "gas");
      again.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => void again.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    await settled(() => expect(at.querySelector<HTMLInputElement>('[data-testid="find-box"]')!.value).toBe("gas"));
    expect(document.activeElement).toBe(at.querySelector('[data-testid="find-box"]'));
    expect(menu.hidden).toBe(true);
  });

  it("is said by the person where there is no host's mark: who you are under Global, with the seats", async () => {
    barAs(1440);
    const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
    const schema = createSchema([note]);
    const store = new Store({ schema, mutations: [], invariants: [] });
    const ada: Principal = { kind: "human", id: "ada", name: "Ada" };
    draw(
      <GraviewProvider store={store} principal={ada} views={registerDefaultViews(schema, createViews(schema))} initialView={{ ...EMPTY_VIEW, overview: true }}>
        <AppBar brand={undefined} name="Homeflow" home={{ href: "/", current: true }} places={[]} current={null} reach={{}} find={false} tools={null} faces={faces} />
      </GraviewProvider>,
    );
    const control = $('[data-testid="app-menu-open"]')!;
    expect(control.querySelector('[data-testid="profile-mark"]')!.textContent).toBe("A");
    expect(control.getAttribute("aria-label")).toBe("Ada — menu: Homeflow and you");
    const menu = await opened();
    expect(sectionsOf(menu)).toEqual(["app", "global"]);
    expect(menu.querySelector('[data-menu-section="global"] [data-testid="profile-who"]')!.textContent).toContain("Ada");
  });

  it("says a visitor the host offers a way in is not signed in, and offers the way in under Global", async () => {
    barAs(1440);
    const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
    const schema = createSchema([note]);
    const store = new Store({ schema, mutations: [], invariants: [] });
    const run = vi.fn();
    const signIn: SignIn = { label: "Sign in to make changes", run };
    draw(
      <GraviewProvider store={store} principal={{ kind: "human", id: "anonymous", name: "A visitor" }} signIn={signIn} views={registerDefaultViews(schema, createViews(schema))} initialView={{ ...EMPTY_VIEW, overview: true }}>
        <AppBar brand={undefined} name="Homeflow" home={{ href: "/", current: true }} places={[]} current={null} reach={{}} tools={null} findBox={<input aria-label="Find anything" />} />
      </GraviewProvider>,
    );
    const control = $('[data-testid="app-menu-open"]')!;
    expect(control.getAttribute("aria-label")).toBe("Not signed in — menu: search, Homeflow and sign in");
    expect(control.getAttribute("aria-label")).not.toMatch(/A visitor|anonymous/);
    expect(control.querySelector('[data-testid="profile-mark"] svg')).not.toBeNull();
    const menu = await opened();
    await settled(() => expect(menu.querySelector('[data-testid="profile-sign-in"]')).not.toBeNull());
    expect(menu.textContent).toContain("Not signed in");
    expect(menu.textContent).not.toContain("Signed in as");
    act(() => menu.querySelector<HTMLButtonElement>('[data-testid="profile-sign-in"]')!.click());
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("opens as a sheet the bar's width on a phone's bar, the same sections in the same order", async () => {
    barAs(390);
    bar({ faces, menu: cloudMenu() });
    const menu = await opened();
    expect(menu.hasAttribute("data-sheet")).toBe(true);
    expect(sectionsOf(menu)).toEqual(["search", "app", "workspace", "global"]);
    expect($$('[data-testid="app-menu-open"]')).toHaveLength(1);
  });

  it("asks for no image of the app's logo while it is closed: the bar's own mark is the page's one image of it", async () => {
    barAs(1440);
    const logo = "/graview/assets/logo.png";
    draw(<AppBar brand={{ name: "Homeflow", logo } as never} name="Homeflow" home={{ href: "/", current: true }} places={[]} current={null} reach={{}} find findBox={<input aria-label="Find anything" data-testid="find-box" />} tools={null} menu={cloudMenu()} />);
    const images = () => $$("img").filter((image) => image.getAttribute("src") === logo).map((image) => image.dataset["testid"]);
    expect(images()).toEqual(["app-mark"]);
    // Opened, This app's head says the app with its mark beside its name.
    await opened();
    expect(images()).toEqual(["app-mark", "app-menu-mark"]);
  });

  it("is closed by Escape, the keyboard back on its control", async () => {
    barAs(1440);
    bar({ menu: cloudMenu() });
    const menu = await opened();
    const control = $('[data-testid="app-menu-open"]')!;
    expect(control.getAttribute("aria-expanded")).toBe("true");
    menu.querySelector<HTMLInputElement>('[data-testid="app-menu-search-box"]')!.focus();
    act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(menu.hidden).toBe(true);
    expect(document.activeElement).toBe(control);
  });
});
