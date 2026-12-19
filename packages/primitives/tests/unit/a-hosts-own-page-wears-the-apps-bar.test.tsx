// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import axe from "axe-core";
import { createSchema, defineNode, Store } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { createViews, GraviewProvider, type HostNotification } from "@graview/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { HostBar, type HostBarProps } from "../../src/host-bar.js";
import { AppBar, Inbox, OneMenu, registerDefaultViews, type BarMenu } from "../../src/index.js";

/**
 * A HOST'S OWN PAGE WEARS THE APP'S BAR (Graview HQ
 * feature:f-host-pages-wear-the-bar): a page with no app and no store — a
 * workspace's list, an account, the Graverse — draws the bar an app draws,
 * the same component: the host's mark and the place's name, its tabs where
 * an app's places stand, search beside the person's indicator, and the
 * indicator opening the one menu. The host hands the menu who is here and
 * its notifications; inside an app both are the app's own.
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

/** jsdom lays nothing out: the bar is this wide, each word on the ruler 60 px, and the end of the row stands at its right. */
function barAs(width: number) {
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(width);
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const on = this.classList;
    const wide = on.contains("graview-bar") || on.contains("graview-bar-row") ? width : this.parentElement?.hasAttribute("data-graview-bar-ruler") ? 60 : on.contains("graview-bar-end") ? 240 : 0;
    const left = on.contains("graview-bar-end") ? width - 240 : on.contains("graview-bar-mid") ? 200 : 0;
    return { x: left, y: 0, left, top: 0, right: left + wide, bottom: 0, width: wide, height: 0, toJSON: () => ({}) } as DOMRect;
  };
}

function draw(node: ReactNode): HTMLDivElement {
  if (!host) {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  }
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
const openMenu = () => act(() => $("[data-testid=app-menu-open]")!.click());

const LOGO = '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>';
const MENU: BarMenu = {
  person: "Ada Lovelace",
  mark: { icon: LOGO, label: "Acme" },
  notifications: { href: "/notifications", unread: 3 },
  host: { card: { label: "Personal", items: [{ label: "Switch workspace", href: "/apps" }] }, items: [{ label: "Account settings", href: "/settings" }] },
};
const PAGE: HostBarProps = {
  name: "Workspaces",
  mark: LOGO,
  home: "/apps",
  tabs: [
    { label: "Apps", href: "/apps", current: true },
    { label: "Members", href: "/members" },
    { label: "Billing", href: "/billing" },
  ],
  menu: MENU,
};

describe("a host's page with no app draws the app's bar", () => {
  it("is the app's own bar: the mark and the place's name as the heading and the way home, the tabs on its row, the one you are on marked", () => {
    barAs(1280);
    draw(<HostBar {...PAGE} />);
    expect($$("[data-graview-app-bar]")).toHaveLength(1);
    expect($("h1")?.textContent).toBe("Workspaces");
    expect($("h1 a")?.getAttribute("href")).toBe("/apps");
    expect($("[data-testid=app-mark] circle")).not.toBeNull();
    const tabs = $$("nav a.graview-bar-at");
    expect(tabs.map((one) => [one.textContent, one.getAttribute("href")])).toEqual([["Apps", "/apps"], ["Members", "/members"], ["Billing", "/billing"]]);
    expect(tabs.map((one) => one.getAttribute("aria-current"))).toEqual(["page", null, null]);
    expect($("nav")?.getAttribute("aria-label")).toBe("Workspaces pages");
  });

  it("on a phone folds the tabs into one control that names the one you are on, and lists them with no heading of an app's", () => {
    barAs(390);
    draw(<HostBar {...PAGE} />);
    const control = $("[data-testid=app-places-open]")!;
    expect(control.textContent).toBe("Apps");
    act(() => control.click());
    const list = $("[data-testid=app-places]")!;
    expect([...list.querySelectorAll("a")].map((one) => one.textContent)).toEqual(["Apps", "Members", "Billing"]);
    expect(list.querySelector("p")).toBeNull();
  });

  it("draws search just left of the indicator where the host has one, hands it the words on Enter, and draws none where it does not", () => {
    barAs(1280);
    const onSearch = vi.fn();
    draw(<HostBar {...PAGE} search={{ label: "Search your apps", onSearch }} />);
    const end = $("[data-testid=app-bar-end]")!;
    const box = end.querySelector<HTMLInputElement>("input[type=search]")!;
    expect(box.getAttribute("aria-label")).toBe("Search your apps");
    expect(box.compareDocumentPosition($("[data-testid=app-menu-open]")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, "  budget ");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => void box.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(onSearch).toHaveBeenCalledExactlyOnceWith("budget");
    // Escape empties it, and the words go no further.
    act(() => void box.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
    expect(box.value).toBe("");
    draw(<HostBar {...PAGE} />);
    expect($("[data-testid=app-bar-end] input")).toBeNull();
    expect($("[data-testid=app-find-open]")).toBeNull();
  });

  it("draws one of two marks where the page dresses the bar, and none of the bar's own colors", () => {
    draw(<HostBar name="Workspaces" mark={{ light: "<svg data-l></svg>", dark: "<svg data-d></svg>" }} scheme="page" />);
    const css = $("[data-graview-host-bar] > style")!.textContent!;
    expect(css).toContain('[data-graview-scheme-only="dark"]{display:none}');
    expect(css).toContain('[data-graview-scheme-only="light"]{display:none}');
    expect(css).not.toContain("--graview-ink:");
  });

  it("keeps the host's notifications where its menu leaves out an app's tools", () => {
    draw(<HostBar {...PAGE} menu={{ ...PAGE.menu, omit: ["tools"], notifications: { href: "/n", unread: 4 } }} />);
    expect($("[data-testid=app-menu-open]")!.getAttribute("aria-label")).toContain("4 unread");
  });

  it("puts the keyboard in its search on / and on the find chord, never while somebody is writing", () => {
    barAs(1280);
    draw(
      <>
        <HostBar {...PAGE} search={{ onSearch: () => undefined }} />
        <textarea id="writing" />
      </>,
    );
    const box = $("[data-testid=app-bar-end] input")!;
    const press = (at: Element, init: KeyboardEventInit) => act(() => void at.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })));
    const writing = $("#writing")!;
    writing.focus();
    press(writing, { key: "/" });
    expect(document.activeElement).toBe(writing);
    press(document.body, { key: "k", metaKey: true });
    expect(document.activeElement).toBe(box);
  });

  it("opens the one menu from the indicator: the workspace's card, then the host's part, and nothing of an app's", async () => {
    barAs(1280);
    draw(<HostBar {...PAGE} />);
    openMenu();
    await settled(() => expect($$("[data-testid=app-menu-item]").map((one) => one.textContent)).toEqual(["Switch workspace", "Account settings"]));
    expect($("[data-testid=app-menu-part-app]")).toBeNull();
    expect($("[data-testid=app-menu-part-host]")?.getAttribute("aria-label")).toBe("Acme");
    const said = await axe.run(host!, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(said.violations.map((one) => one.id)).toEqual([]);
  });

  it("wears its own tokens, in the scheme it is told, and the page's where it is told the page has them", () => {
    barAs(1280);
    draw(<HostBar {...PAGE} scheme="dark" />);
    const sheet = () => [...document.querySelectorAll("style")].map((one) => one.textContent).join("\n");
    expect(sheet()).toContain("color-scheme:dark");
    draw(<HostBar {...PAGE} scheme="system" />);
    expect(sheet()).toContain("prefers-color-scheme:dark");
    draw(<HostBar {...PAGE} scheme="page" />);
    expect(sheet()).not.toContain("--graview-ink:");
  });
});

describe("a host's notifications on a page with no store", () => {
  it("are one row in the host's part, a link with its count, and the indicator says the person and the count and wears the badge", async () => {
    barAs(1280);
    draw(<HostBar {...PAGE} />);
    const control = $("[data-testid=app-menu-open]")!;
    expect(control.getAttribute("aria-label")).toBe("Ada Lovelace — menu, 3 unread notifications: Workspaces and Acme");
    expect(control.dataset["unread"]).toBe("3");
    expect(control.querySelector("text")?.textContent).toBe("AL");
    openMenu();
    await settled(() => expect($$("[data-testid=app-menu-notifications]")).toHaveLength(1));
    const row = $("[data-testid=app-menu-notifications]")!;
    expect(row.closest("[data-menu-part]")?.getAttribute("data-menu-part")).toBe("host");
    expect(row.getAttribute("href")).toBe("/notifications");
    expect(row.getAttribute("aria-label")).toBe("Notifications, 3 unread");
    expect(row.querySelector("[data-testid=app-menu-notifications-count]")?.textContent).toBe("3");
  });

  it("with none unread keep the row and drop the badge; one is said as one", async () => {
    barAs(1280);
    draw(<HostBar {...PAGE} menu={{ ...MENU, notifications: { href: "/notifications", unread: 0 } }} />);
    const control = $("[data-testid=app-menu-open]")!;
    expect(control.getAttribute("aria-label")).toBe("Ada Lovelace — menu: Workspaces and Acme");
    expect(control.hasAttribute("data-unread")).toBe(false);
    openMenu();
    await settled(() => expect($("[data-testid=app-menu-notifications]")?.textContent).toBe("Notifications"));
    draw(<HostBar {...PAGE} menu={{ ...MENU, notifications: { href: "/notifications", unread: 1 } }} />);
    expect($("[data-testid=app-menu-open]")!.getAttribute("aria-label")).toContain("1 unread notification:");
  });

  it("stand in the app's part where the host hands no part of its own", async () => {
    barAs(1280);
    draw(<OneMenu name="Inbox zero" brand={undefined} menu={{ notifications: { href: "/n", unread: 2 } }} />);
    openMenu();
    await settled(() => expect($$("[data-testid=app-menu-notifications]")).toHaveLength(1));
    expect($("[data-testid=app-menu-notifications]")!.closest("[data-menu-part]")?.getAttribute("data-menu-part")).toBe("app");
  });
});

describe("inside an app", () => {
  it("the host's row and the app's own are never both drawn, and the person is who sits at the app", async () => {
    barAs(1280);
    const schema = createSchema([defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" })]);
    const mine: readonly HostNotification[] = [{ id: "n1", title: "A change was made" }];
    draw(
      <GraviewProvider store={new Store({ schema, mutations: [], invariants: [] })} views={registerDefaultViews(schema, createViews(schema))} initialView={{ ...EMPTY_VIEW, overview: true }} principal={{ kind: "human", id: "nora", name: "Nora" }} notifications={mine}>
        <AppBar brand={undefined} name="Todo" home={{ current: true }} places={[]} current={null} reach={{}} tools={<Inbox />} menu={MENU} />
      </GraviewProvider>,
    );
    openMenu();
    await settled(() => expect($$("[data-testid=app-menu-item]").length).toBeGreaterThan(0));
    expect($("[data-testid=app-menu-notifications]")).toBeNull();
    expect($$("[data-testid=inbox-button]")).toHaveLength(1);
    expect($("[data-testid=app-menu-open]")!.getAttribute("aria-label")).not.toContain("Ada");
    expect($("[data-testid=app-menu-open]")!.hasAttribute("data-unread")).toBe(false);
  });
});
