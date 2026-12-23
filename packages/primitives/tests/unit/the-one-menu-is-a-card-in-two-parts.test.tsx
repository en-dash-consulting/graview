// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import axe from "axe-core";
import { createSchema, defineNode, Store, type Principal, type SignIn } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider, useGraview, type AiDesk, type HostNotification } from "@graview/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppBar, appOrder, Inbox, menuParts, registerDefaultViews, searchAt, type BarAction, type BarFaces, type BarMenu, type BarMenuItem, TOOL } from "../../src/index.js";
import { heldOf, tell } from "../../src/quick-ask-desk.js";

/**
 * THE ONE MENU, AS DRAWN (Graview HQ feature:f-one-menu-as-drawn). 0.3.0's
 * menu was a long list under four headings, search first, and left the bar
 * as crowded as it was. The bar now holds the app's mark and name, its
 * places and one control at its right end; that control opens a card in two
 * parts. The app's: headed by the app's name, the sharing state under it,
 * the person's avatar in the corner, then a grid of short items — the
 * host's, then the face's own Chat and Notifications, then History and
 * Display. A divider, then the host's: headed by its mark and name, a nested
 * card, its items. Search stands where the host says, and never first
 * unless it says so. `pnpm verify menu` holds the same in a real browser.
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
const words = (within: Element, selector: string) => [...within.querySelectorAll<HTMLElement>(selector)].map((one) => one.textContent?.trim());

const faces: BarFaces = {
  scene: { label: "Scene", current: false, go: () => undefined },
  pages: { label: "Pages", current: true, go: () => undefined },
};

const CLOUD_MARK = '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>';

/** A host's menu as Graview Cloud would hand it: its mark, its items about the app, its part with a nested card, its search beyond the app. */
function cloudMenu(found: string[] = [], search: Partial<NonNullable<BarMenu["search"]>> = {}): BarMenu {
  return {
    mark: { icon: CLOUD_MARK, label: "Graview" },
    search: { label: "Search everywhere", onSearch: (typed) => found.push(typed), ...search },
    app: [{ label: "Sharing", href: "/sharing" }, { label: "Settings", onSelect: () => undefined }, { label: "Rename", onSelect: () => undefined }],
    host: {
      card: { label: "This workspace", items: [{ label: "Switch", href: "/workspaces" }, { label: "Other apps", href: "/apps" }] },
      items: [{ label: "Graverse", href: "/graverse" }, { label: "Account settings", href: "/account" }],
    },
  };
}

const schema = createSchema([defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" })]);
const ada: Principal = { kind: "human", id: "ada", name: "Ada Okafor" };

/** The bar under a provider, with a box of Find's own in its place, as a face puts one there. */
function bar(props: { readonly menu?: BarMenu; readonly find?: boolean; readonly faces?: BarFaces; readonly actions?: readonly BarAction[]; readonly hostItems?: readonly BarMenuItem[]; readonly appItems?: readonly BarMenuItem[]; readonly tools?: ReactNode; readonly principal?: Principal; readonly signIn?: SignIn; readonly status?: { label: string; description: string } }) {
  const { find = true, tools = null, principal = ada, signIn, ...rest } = props;
  return draw(
    <GraviewProvider store={new Store({ schema, mutations: [], invariants: [] })} principal={principal} {...(signIn ? { signIn } : {})} views={registerDefaultViews(schema, createViews(schema))} initialView={{ ...EMPTY_VIEW, overview: true }}>
      <AppBar
        brand={undefined}
        name="Homeflow"
        home={{ href: "/", current: true }}
        places={[{ key: "home", label: "Home", path: "/", group: "home" }]}
        current="home"
        reach={{ href: (path) => path }}
        find={find}
        findBox={find ? <input aria-label="Find anything" data-testid="find-box" /> : undefined}
        tools={tools}
        scheme={{ value: "system", onChoose: () => undefined }}
        {...rest}
      />
    </GraviewProvider>,
  );
}

async function opened(): Promise<HTMLElement> {
  act(() => $('[data-testid="app-menu-open"]')!.click());
  // Its items are fetched with the bar's panes when it is first reached for: waited for, as a person waits.
  await settled(() => expect($('[data-testid="app-menu"] [data-testid="app-menu-display"]')).not.toBeNull());
  return $('[data-testid="app-menu"]')!;
}

const partsOf = (menu: HTMLElement) => [...menu.querySelectorAll<HTMLElement>("[data-menu-part]")].map((one) => one.dataset["menuPart"]);

describe("which of the one menu's parts are drawn, and where search stands (menuParts, searchAt)", () => {
  it("orders the app's part as the host names it, the framework's own unnamed keeping their places, the omitted left out (appOrder)", () => {
    const said = (menu?: BarMenu) => appOrder(menu).map((one) => ("builtIn" in one ? one.builtIn : one.items.map((item) => item.label).join("+")));
    expect(said(undefined)).toEqual(["share", "conversations", "tools", "faces", "history", "activity", "search", "buttons", "display", "keeping"]);
    expect(said({ app: [{ label: "Sharing" }, { label: "Settings" }] })).toEqual(["share", "Sharing+Settings", "conversations", "tools", "faces", "history", "activity", "search", "buttons", "display", "keeping"]);
    expect(said({ app: [{ label: "Settings" }, { builtIn: "tools" }, { label: "Rename" }], omit: ["display", "history"] })).toEqual(["share", "Settings", "tools", "Rename", "conversations", "faces", "activity", "search", "buttons", "keeping"]);
  });

  it("does not put search first unless the host says so", () => {
    expect(menuParts({ menu: cloudMenu(), finds: true, app: true })).toEqual(["app", "card", "host"]);
    expect(menuParts({ menu: cloudMenu([], { at: "first" }), finds: true, app: true })).toEqual(["search", "app", "card", "host"]);
  });

  it("leaves search out of the menu where the host says none, its part with it when search was all it held", () => {
    expect(menuParts({ menu: { search: { at: "none" } }, finds: true, app: false })).toEqual([]);
    expect(menuParts({ menu: cloudMenu([], { at: "none" }), finds: true, app: true })).toEqual(["app", "card", "host"]);
  });

  it("stands search in the host's part where there is one, else in the app's", () => {
    expect(searchAt(cloudMenu())).toBe("host");
    expect(searchAt({ app: [{ label: "Sharing" }] })).toBe("app");
    expect(searchAt(undefined)).toBe("app");
    expect(searchAt(cloudMenu([], { at: "app" }))).toBe("app");
  });

  it("draws no part with nothing in it: a host's part with no items, an app's part with neither the framework's items nor the host's", () => {
    expect(menuParts({ menu: { host: { items: [] } }, finds: false, app: true })).toEqual(["app"]);
    expect(menuParts({ menu: { app: [] }, finds: false, app: false })).toEqual([]);
    expect(menuParts({ menu: { app: [{ label: "Sharing" }] }, finds: false, app: false })).toEqual(["app"]);
    // Search alone draws the part it stands in.
    expect(menuParts({ finds: true, app: false })).toEqual(["app"]);
  });
});

describe("the bar", () => {
  it.each([1280, 390])("holds the app, its places, search and the menu's control at %i px: no inbox, no host's buttons standing", (width) => {
    barAs(width);
    const at = bar({ faces, menu: cloudMenu(), actions: [{ label: "Send feedback", onSelect: () => undefined }], status: { label: "Only you", description: "Only you can open this app." } });
    const header = at.querySelector('[data-testid="app-bar"]')!;
    const outsideTheMenu = [...header.querySelectorAll<HTMLElement>("button, a, input")].filter((one) => !one.closest('[data-testid="app-menu"]') && !one.closest(".graview-bar-ruler"));
    const named = outsideTheMenu.map((one) => one.dataset["testid"] ?? one.getAttribute("aria-label"));
    // The places: on a desk's row, or as one control in a phone's pill.
    for (const one of named) expect(["app-home", "app-menu-open", "find-box", "app-find-open", "app-places-open", "app-place-home"]).toContain(one);
    expect(named).toContain("app-home");
    expect(named.filter((one) => one === "app-menu-open")).toHaveLength(1);
    // Search stands in the bar (Graview HQ feature:f-search-box-beside-the-indicator), its box or its magnifier, not opened over the row.
    expect(header.hasAttribute("data-finding")).toBe(false);
    expect(named).toContain("find-box");
    expect(named).toContain("app-find-open");
    // What the bar held before is in the menu now.
    for (const id of ["host-bar-action", "app-status", "app-share-open", "inbox-button", "here-open"]) {
      const found = header.querySelector(`[data-testid="${id}"]`);
      if (found) expect(found.closest('[data-testid="app-menu"]'), id).not.toBeNull();
    }
  });

  it("names the control for the person and what it holds, and draws the person's indicator in it", () => {
    barAs(1440);
    const at = bar({ faces, menu: cloudMenu() });
    const control = at.querySelector('[data-testid="app-menu-open"]')!;
    expect(control.getAttribute("aria-label")).toBe("Ada Okafor — menu: Homeflow and Graview");
    // The indicator: the tile alone holding the person's initials, no dot, 28px tall in a control a tool's size like the bar's others, pressed across 44 by 44 around it; the host's mark heads the host's part, not the control.
    const mark = control.querySelector('[data-testid="profile-mark"] svg[data-graview-indicator]')!;
    expect(mark.querySelector("text")!.textContent).toBe("AO");
    expect(mark.getAttribute("height")).toBe("28");
    expect(mark.querySelectorAll("path, circle").length).toBe(0);
    const style = (control as HTMLElement).style;
    expect(parseFloat(style.height)).toBe(TOOL);
    const sheet = [...at.ownerDocument.querySelectorAll("style")].map((one) => one.textContent ?? "").join("\n");
    expect(sheet).toMatch(/\.graview-one-menu-opener::before\{[^}]*inset:calc\(50% - 22px\) 0/);
    expect(control.querySelector('[data-testid="app-menu-host-mark"]')).toBeNull();
    // At the right end: the last of the bar's tools.
    expect(at.querySelector(".graview-bar-tools")!.lastElementChild!.contains(control)).toBe(true);
  });
});

describe("the one menu's card", () => {
  it("is the app's part then the host's, the app's head saying its name, its sharing state and the person", async () => {
    barAs(1440);
    bar({ faces, menu: cloudMenu(), status: { label: "Only you", description: "Only you can open this app." } });
    const menu = await opened();
    expect(menu.getAttribute("role")).toBe("dialog");
    expect(partsOf(menu)).toEqual(["app", "card", "host"]);
    const app = menu.querySelector<HTMLElement>('[data-menu-part="app"]')!;
    expect(document.getElementById(app.getAttribute("aria-labelledby")!)?.textContent).toBe("Homeflow");
    expect(app.querySelector('[data-testid="app-status"]')!.textContent).toBe("Only you");
    const avatar = app.querySelector<HTMLButtonElement>('[data-testid="profile-open"]')!;
    expect(avatar.getAttribute("aria-label")).toBe("You: Ada Okafor");
    // Who you are is folded behind the avatar, and opens in place.
    const pane = app.querySelector<HTMLElement>('[data-testid="app-menu-person"]')!;
    expect(pane.hidden).toBe(true);
    act(() => avatar.click());
    expect(pane.hidden).toBe(false);
    await settled(() => expect(pane.querySelector('[data-testid="profile-who"]')!.textContent).toContain("Ada Okafor"));
  });

  it("lays the app's items out as a grid: the host's first, then the face's own, then History and Display", async () => {
    barAs(1440);
    const at = bar({ faces, menu: cloudMenu(), tools: <button type="button" className="graview-bar-tool" data-testid="inbox-button"><span className="graview-bar-tool-word">Notifications</span></button> });
    const menu = await opened();
    const items = menu.querySelector('[data-testid="app-menu-items"]')!;
    const said = words(items, ":scope > :is(button, a), :scope > * > :is(button, a), :scope > * > * > :is(button, a)").filter(Boolean);
    expect(said.slice(0, 4)).toEqual(["Sharing", "Settings", "Rename", "Notifications"]);
    expect(said.indexOf("Notifications")).toBeLessThan(said.indexOf("Display"));
    expect(said.slice(-1)).toEqual(["Display"]);
    // Each a short label: no line of explanation under any of them.
    for (const item of items.querySelectorAll('[data-testid="app-menu-item"]')) expect(item.textContent!.length).toBeLessThan(20);
    expect(at).toBeTruthy();
  });

  it("draws three sections between rules: the app's items, the workspace's card, then the host's part headed by its whole logo", async () => {
    barAs(1440);
    const found: string[] = [];
    bar({ faces, menu: cloudMenu(found) });
    const menu = await opened();
    const sections = [...menu.querySelectorAll<HTMLElement>("[data-menu-part]")];
    expect(sections.map((one) => one.dataset["menuPart"])).toEqual(["app", "card", "host"]);
    // A rule above every section but the first: each is the one before's next sibling, drawn under the same rule.
    expect(sections.every((one) => one.classList.contains("graview-one-menu-part"))).toBe(true);
    expect(sections[1]!.previousElementSibling).toBe(sections[0]);
    expect(sections[2]!.previousElementSibling).toBe(sections[1]);
    expect([...document.querySelectorAll("style")].map((one) => one.textContent).join("\n")).toContain(".graview-one-menu-part+.graview-one-menu-part{margin-top:16px;padding-top:16px;border-top:1px solid var(--graview-edge)}");
    // The card stands before the host's head, not under it.
    const card = sections[1]!;
    expect(card.dataset["testid"]).toBe("app-menu-card");
    expect(card.getAttribute("aria-label")).toBe("This workspace");
    expect(words(card, '[data-testid="app-menu-item"]')).toEqual(["Switch", "Other apps"]);
    const part = sections[2]!;
    expect(part.querySelector('[data-testid="app-menu-card"]')).toBeNull();
    // The host's logo, whole as given: not the person's tile, not cut to a square.
    const logo = part.querySelector<HTMLElement>('[data-testid="app-menu-host-mark"]')!;
    expect(logo.classList.contains("graview-one-menu-logo")).toBe(true);
    expect(logo.querySelector("svg")!.getAttribute("viewBox")).toBe("0 0 16 16");
    expect(logo.querySelector("svg circle")).not.toBeNull();
    expect(logo.querySelector("[data-graview-indicator]")).toBeNull();
    // No words of its own unless the host says them: the rule and the logo head it, the mark's label names it for a reader.
    expect(part.querySelector(".graview-one-menu-head")!.textContent).toBe("");
    expect(part.getAttribute("aria-label")).toBe("Graview");
    const rest = part.querySelector('[data-testid="app-menu-host-part-items"]')!;
    // Search last, as the sketch has it, unless the host places it (`search.index`).
    expect(words(rest, "button, a")).toEqual(["Graverse", "Account settings", "Search", "Search everywhere"]);
    // Search is not the first thing the keyboard reaches.
    expect(menu.querySelector("button, a, input")!.getAttribute("data-testid")).not.toMatch(/search/);
    act(() => rest.querySelector<HTMLButtonElement>('[data-testid="app-menu-search-beyond"]')!.click());
    expect(found).toEqual([""]);
    expect(menu.hidden).toBe(true);
    const result = await axe.run(menu, { rules: { region: { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("says the host's words beside its logo where the host gives them (host.label)", async () => {
    barAs(1440);
    const menu0 = cloudMenu();
    bar({ faces, menu: { ...menu0, host: { ...menu0.host, label: "Graview Cloud" } } });
    const menu = await opened();
    const part = menu.querySelector<HTMLElement>('[data-menu-part="host"]')!;
    expect(document.getElementById(part.getAttribute("aria-labelledby")!)?.textContent).toBe("Graview Cloud");
    expect(part.querySelector(".graview-one-menu-head")!.textContent).toBe("Graview Cloud");
    expect(part.querySelector('[data-testid="app-menu-host-mark"] svg')).not.toBeNull();
  });

  it("draws a logo given as an image's address whole, as an image", async () => {
    barAs(1440);
    bar({ faces, menu: { ...cloudMenu(), mark: { icon: "/cloud/graview-logo.svg", label: "Graview" } } });
    const menu = await opened();
    const image = menu.querySelector<HTMLImageElement>('[data-menu-part="host"] [data-testid="app-menu-host-mark"] img')!;
    expect(image.getAttribute("src")).toBe("/cloud/graview-logo.svg");
    expect(image.getAttribute("alt")).toBe("");
  });

  it("opens this app's Find over the bar's row from Search where the box is folded, the keyboard in its box, and gives the keyboard back to the control on Escape", async () => {
    barAs(390);
    const at = bar({ faces, menu: cloudMenu() });
    const menu = await opened();
    act(() => menu.querySelector<HTMLButtonElement>('[data-testid="app-menu-search-open"]')!.click());
    await settled(() => expect(document.activeElement).toBe(at.querySelector('[data-testid="find-box"]')));
    expect(at.querySelector('[data-testid="app-bar"]')!.hasAttribute("data-finding")).toBe(true);
    expect(menu.hidden).toBe(true);
    act(() => void at.querySelector('[data-testid="find-box"]')!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await settled(() => expect(at.querySelector('[data-testid="app-bar"]')!.hasAttribute("data-finding")).toBe(false));
    await settled(() => expect(document.activeElement).toBe($('[data-testid="app-menu-open"]')));
  });

  it("puts the keyboard in the box standing in the bar from Search, where the bar has room for it, without opening it over the row", async () => {
    barAs(1440);
    const at = bar({ faces, menu: cloudMenu() });
    const menu = await opened();
    act(() => menu.querySelector<HTMLButtonElement>('[data-testid="app-menu-search-open"]')!.click());
    await settled(() => expect(document.activeElement).toBe(at.querySelector('[data-testid="find-box"]')));
    expect(at.querySelector('[data-testid="app-bar"]')!.hasAttribute("data-finding")).toBe(false);
  });

  it("opens the box over the row from the magnifier where it is folded, and Escape in the empty box puts it away and gives the keyboard back to the magnifier", async () => {
    barAs(390);
    const at = bar({ faces, menu: cloudMenu() });
    const magnifier = at.querySelector<HTMLButtonElement>('[data-testid="app-find-open"]')!;
    magnifier.focus();
    act(() => magnifier.click());
    await settled(() => expect(document.activeElement).toBe(at.querySelector('[data-testid="find-box"]')));
    expect(at.querySelector('[data-testid="app-bar"]')!.hasAttribute("data-finding")).toBe(true);
    act(() => void at.querySelector('[data-testid="find-box"]')!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await settled(() => expect(at.querySelector('[data-testid="app-bar"]')!.hasAttribute("data-finding")).toBe(false));
    await settled(() => expect(document.activeElement).toBe(magnifier));
  });

  it("says on the magnifier the key that opens the box: ⌘K, or / where the quick ask holds ⌘K, as the box does", async () => {
    barAs(390);
    let desk: AiDesk | undefined;
    const Reads = () => ((desk = useGraview().aiDesk), null);
    const at = bar({ faces, tools: <Reads /> });
    const says = () => {
      const magnifier = at.querySelector('[data-testid="app-find-open"]')!;
      return { title: magnifier.getAttribute("title"), keys: magnifier.getAttribute("aria-keyshortcuts"), box: at.querySelector('[data-testid="app-find-keys"]')!.textContent };
    };
    const before = says();
    expect(before.title).toBe(`Find (${before.box})`);
    expect(before.keys).toBe("/ Meta+K Control+K");
    act(() => {
      heldOf(desk!).drawn = 1;
      tell(heldOf(desk!));
    });
    expect(says()).toEqual({ title: "Find (/)", keys: "/", box: "/" });
  });

  it("leaves words typed in the standing box to the box's Escape, and an empty box's Escape gives the keyboard back to where it came from", async () => {
    barAs(1440);
    const at = bar({ faces, menu: cloudMenu() });
    const home = at.querySelector<HTMLElement>('[data-testid="app-home"]')!;
    const box = at.querySelector<HTMLInputElement>('[data-testid="find-box"]')!;
    home.focus();
    act(() => box.focus());
    box.value = "boiler";
    act(() => void box.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(document.activeElement).toBe(box);
    box.value = "";
    act(() => void box.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await settled(() => expect(document.activeElement).toBe(home));
    expect(at.querySelector('[data-testid="app-bar"]')!.hasAttribute("data-finding")).toBe(false);
  });

  it("opens Find when it is asked for while its box is put away (graview:open-find)", async () => {
    barAs(390);
    const at = bar({ faces });
    act(() => void at.querySelector('[data-testid="app-bar"]')!.dispatchEvent(new CustomEvent("graview:open-find")));
    await settled(() => expect(at.querySelector('[data-testid="app-bar"]')!.hasAttribute("data-finding")).toBe(true));
  });

  it("stands Search in the app's part where the host says, and first, as a box, where it says first", async () => {
    barAs(1440);
    bar({ faces, menu: cloudMenu([], { at: "app" }) });
    let menu = await opened();
    expect(menu.querySelector('[data-menu-part="app"] [data-testid="app-menu-search-open"]')).not.toBeNull();
    expect(menu.querySelector('[data-menu-part="host"] [data-testid="app-menu-search-open"]')).toBeNull();
    act(() => root!.unmount());
    document.body.innerHTML = "";
    const found: string[] = [];
    bar({ faces, menu: cloudMenu(found, { at: "first" }) });
    menu = await opened();
    expect(partsOf(menu)).toEqual(["search", "app", "card", "host"]);
    const box = menu.querySelector<HTMLInputElement>('[data-testid="app-menu-search-box"]')!;
    expect(box.getAttribute("aria-label")).toBe("Search Homeflow");
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, "boiler");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(menu.querySelector('[data-testid="app-menu-search-beyond"]')!.textContent).toBe("Search everywhere: “boiler”");
    act(() => menu.querySelector<HTMLButtonElement>('[data-testid="app-menu-search-beyond"]')!.click());
    expect(found).toEqual(["boiler"]);
  });

  it("puts the host's buttons in the host's part, or among the app's items where the host has no part", async () => {
    barAs(1440);
    const sent = vi.fn();
    bar({ faces, menu: cloudMenu(), actions: [{ label: "Send feedback", onSelect: sent }] });
    let menu = await opened();
    expect(menu.querySelector('[data-menu-part="host"] [data-testid="host-bar-action"]')!.textContent).toBe("Send feedback");
    act(() => menu.querySelector<HTMLButtonElement>('[data-testid="host-bar-action"]')!.click());
    expect(sent).toHaveBeenCalledTimes(1);
    act(() => root!.unmount());
    document.body.innerHTML = "";
    bar({ faces, actions: [{ label: "Send feedback", onSelect: sent }] });
    menu = await opened();
    expect(partsOf(menu)).toEqual(["app"]);
    expect(menu.querySelector('[data-menu-part="app"] [data-testid="host-bar-action"]')).not.toBeNull();
  });

  it("puts the face's rows for the host's part — its support chat — last in it, below the host's items and buttons, never among the app's", async () => {
    barAs(1440);
    const opened_ = vi.fn();
    bar({ faces, menu: cloudMenu(), actions: [{ label: "Send feedback", onSelect: () => undefined }], hostItems: [{ label: "Chat with support", onSelect: opened_ }] });
    const menu = await opened();
    const rest = menu.querySelector('[data-menu-part="host"] [data-testid="app-menu-host-part-items"]')!;
    expect(words(rest, "button, a")).toEqual(["Graverse", "Account settings", "Send feedback", "Search", "Search everywhere", "Chat with support"]);
    expect(words(menu.querySelector('[data-menu-part="app"]')!, "button, a")).not.toContain("Chat with support");
    act(() => rest.querySelector<HTMLButtonElement>('[data-testid="app-menu-host-foot"] [data-testid="app-menu-item"]')!.click());
    expect(opened_).toHaveBeenCalledTimes(1);
    expect(menu.hidden).toBe(true);
  });

  it("draws the host's part for the support row alone, where the host hands no part of its own", async () => {
    barAs(1440);
    bar({ faces, hostItems: [{ label: "Chat with support", onSelect: () => undefined }] });
    const menu = await opened();
    expect(partsOf(menu)).toEqual(["app", "host"]);
    expect(words(menu.querySelector('[data-menu-part="host"]')!, "button, a")).toEqual(["Chat with support"]);
    const result = await axe.run(menu, { rules: { region: { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("stands Search where the host says among its items (search.index), the support row still the foot", async () => {
    barAs(1440);
    bar({ faces, menu: { ...cloudMenu(), search: { at: "host", index: 1, label: "Search everywhere", onSearch: () => undefined } }, hostItems: [{ label: "Chat with support", onSelect: () => undefined }] });
    const menu = await opened();
    const rest = menu.querySelector('[data-menu-part="host"] [data-testid="app-menu-host-part-items"]')!;
    expect(words(rest, "button, a")).toEqual(["Graverse", "Search", "Search everywhere", "Account settings", "Chat with support"]);
  });

  it("draws an item's own items under it as a group it opens and closes, the keyboard walking into them once open", async () => {
    barAs(1440);
    const renamed = vi.fn();
    bar({ faces, menu: { ...cloudMenu(), app: [{ label: "App settings", items: [{ label: "Rename", onSelect: renamed }, { label: "Move", href: "/move" }] }] } });
    const menu = await opened();
    const settings = [...menu.querySelectorAll<HTMLButtonElement>('[data-menu-part="app"] [data-has-items]')].find((one) => one.textContent?.includes("App settings"))!;
    const group = document.getElementById(settings.getAttribute("aria-controls")!)!;
    expect(settings.getAttribute("aria-expanded")).toBe("false");
    expect(group.hidden).toBe(true);
    expect(group.getAttribute("role")).toBe("group");
    expect(group.getAttribute("aria-label")).toBe("App settings");
    act(() => settings.click());
    expect(settings.getAttribute("aria-expanded")).toBe("true");
    expect(group.hidden).toBe(false);
    expect(menu.hidden).toBe(false);
    expect(words(group, "button, a")).toEqual(["Rename", "Move"]);
    // The next stops of the keyboard after the item: its own items, in the document's order.
    const stops = [...menu.querySelectorAll<HTMLElement>("button:not([hidden]), a")].filter((one) => !one.closest("[hidden]"));
    expect(stops[stops.indexOf(settings) + 1]!.textContent).toBe("Rename");
    act(() => group.querySelector<HTMLButtonElement>("button")!.click());
    expect(renamed).toHaveBeenCalledTimes(1);
    expect(menu.hidden).toBe(true);
    const result = await axe.run(document.body, { rules: { region: { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("puts the framework's own items where the host names them, and leaves out the ones it omits", async () => {
    barAs(1440);
    bar({ faces, menu: { ...cloudMenu(), app: [{ builtIn: "faces" }, { label: "Sharing", href: "/sharing" }, { builtIn: "history" }, { label: "App settings", items: [{ label: "Rename", onSelect: () => undefined }] }], omit: ["display"] } });
    act(() => $('[data-testid="app-menu-open"]')!.click());
    await settled(() => expect($('[data-testid="app-menu"] [data-testid="app-face-scene"]')).not.toBeNull());
    const menu = $('[data-testid="app-menu"]')!;
    const grid = menu.querySelector('[data-menu-part="app"] [data-testid="app-menu-items"]')!;
    const said = words(grid, ":scope > button, :scope > a, :scope > * > button, :scope > * > a").filter((one) => one !== "");
    expect(said.slice(0, 6)).toEqual(["Scene", "Pages", "Sharing", "History", "Activity", "App settings"]);
    expect(menu.querySelector('[data-testid="app-menu-display"]')).toBeNull();
  });

  it("says a visitor the host offers a way in is not signed in, the way in open under the head", async () => {
    barAs(1440);
    const run = vi.fn();
    bar({ principal: { kind: "human", id: "anonymous", name: "A visitor" }, signIn: { label: "Sign in to make changes", run } });
    const control = $('[data-testid="app-menu-open"]')!;
    expect(control.getAttribute("aria-label")).toBe("Not signed in — menu: Homeflow");
    expect(control.getAttribute("aria-label")).not.toMatch(/A visitor|anonymous/);
    // The indicator's tile is empty for somebody not signed in.
    expect(control.querySelector('[data-testid="profile-mark"] svg text')).toBeNull();
    const menu = await opened();
    expect(menu.querySelector<HTMLElement>('[data-testid="app-menu-person"]')!.hidden).toBe(false);
    await settled(() => expect(menu.querySelector('[data-testid="profile-sign-in"]')).not.toBeNull());
    expect(menu.textContent).not.toContain("Signed in as");
    act(() => menu.querySelector<HTMLButtonElement>('[data-testid="profile-sign-in"]')!.click());
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("is the same card in the same order on a phone's bar", async () => {
    barAs(390);
    bar({ faces, menu: cloudMenu() });
    const menu = await opened();
    expect(menu.hasAttribute("data-sheet")).toBe(true);
    expect(partsOf(menu)).toEqual(["app", "card", "host"]);
    expect($$('[data-testid="app-menu-open"]')).toHaveLength(1);
  });

  it("asks for no image of the app's logo while it is closed: the bar's own mark is the page's one image of it", async () => {
    barAs(1440);
    const logo = "/graview/assets/logo.png";
    draw(<AppBar brand={{ name: "Homeflow", logo } as never} name="Homeflow" home={{ href: "/", current: true }} places={[]} current={null} reach={{}} find findBox={<input aria-label="Find anything" data-testid="find-box" />} tools={null} menu={cloudMenu()} />);
    const images = () => $$("img").filter((image) => image.getAttribute("src") === logo).map((image) => image.dataset["testid"]);
    expect(images()).toEqual(["app-mark"]);
    act(() => $('[data-testid="app-menu-open"]')!.click());
    await settled(() => expect(images()).toEqual(["app-mark", "app-menu-mark"]));
  });

  it("is closed by Escape, the keyboard back on its control", async () => {
    barAs(1440);
    bar({ faces, menu: cloudMenu() });
    const menu = await opened();
    const control = $('[data-testid="app-menu-open"]')!;
    expect(control.getAttribute("aria-expanded")).toBe("true");
    menu.querySelector<HTMLElement>('[data-testid="app-menu-display"]')!.focus();
    act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(menu.hidden).toBe(true);
    expect(document.activeElement).toBe(control);
  });

  it("opens Notifications beside the menu's control, not inside the closed menu, and Escape gives the keyboard back to the control", async () => {
    barAs(1440);
    // As a browser does and jsdom does not: nothing inside a hidden element takes the keyboard.
    const focus = HTMLElement.prototype.focus;
    vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (this: HTMLElement, options?: FocusOptions) {
      if (!this.closest("[hidden]")) focus.call(this, options);
    });
    const notifications: readonly HostNotification[] = [{ id: "n1", title: "Sam invited you to Homeflow" }];
    draw(
      <GraviewProvider store={new Store({ schema, mutations: [], invariants: [] })} principal={ada} notifications={notifications} views={registerDefaultViews(schema, createViews(schema))} initialView={{ ...EMPTY_VIEW, overview: true }}>
        <AppBar brand={undefined} name="Homeflow" home={{ href: "/", current: true }} places={[]} current={null} reach={{}} find={false} tools={<Inbox />} />
      </GraviewProvider>,
    );
    const control = $('[data-testid="app-menu-open"]')!;
    await settled(() => expect($('[data-testid="app-menu"] [data-testid="inbox-button"]')).not.toBeNull());
    act(() => control.click());
    const bell = $('[data-testid="app-menu"] [data-testid="inbox-button"]')!;
    act(() => bell.click());
    await settled(() => expect($('[data-testid="inbox"]')).not.toBeNull());
    const pane = $('[data-testid="inbox"]')!;
    expect(pane.closest('[data-testid="app-menu"]')).toBeNull();
    expect(pane.closest(".graview-bar-menu-at")).toBe(control.closest(".graview-bar-menu-at"));
    expect($('[data-testid="app-menu"]')!.hidden).toBe(true);
    const inside = pane.querySelector<HTMLElement>("button, a, [tabindex]")!;
    inside.focus();
    act(() => void inside.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await settled(() => expect(document.activeElement).toBe(control));
    expect($('[data-testid="inbox"]')?.hidden ?? true).toBe(true);
  });
});
