// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { mountHostBar, type HostBarHandle } from "../../src/host-bar.js";

/*
 * A HOST'S BAR, MOUNTED (Graview HQ feature:f-host-pages-wear-the-bar): an
 * element of a page with no React of its own is handed over, what the bar
 * holds is changed in place, and it goes when the host says.
 */
let at: HTMLElement;
let bar: HostBarHandle | null = null;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  at = document.body.appendChild(document.createElement("div"));
});
afterEach(() => {
  act(() => bar?.destroy());
  bar = null;
  at.remove();
});
const indicator = () => at.querySelector<HTMLElement>("[data-testid=app-menu-open]")!;

it("draws the bar, changes what it is told and keeps the rest, the indicator the same control", () => {
  act(() => void (bar = mountHostBar(at, { name: "Workspaces", menu: { person: "Ada Lovelace", notifications: { href: "/n", unread: 2 } } })));
  const before = indicator();
  expect(at.querySelector("h1")!.textContent).toBe("Workspaces");
  expect(before.getAttribute("aria-label")).toContain("2 unread");
  act(() => bar!.set({ menu: { person: "Ada Lovelace", notifications: { href: "/n", unread: 0 } } }));
  expect(indicator()).toBe(before);
  expect(indicator().getAttribute("aria-label")).not.toContain("unread");
  expect(at.querySelector("h1")!.textContent).toBe("Workspaces");
});

it("leaves the element empty and nothing in the page's head once it is destroyed", () => {
  const head = document.head.innerHTML;
  act(() => void (bar = mountHostBar(at, { name: "Workspaces" })));
  expect(document.head.innerHTML).toBe(head);
  act(() => bar!.destroy());
  bar = null;
  expect(at.innerHTML).toBe("");
});

it("takes a change that arrives after it is gone as nothing to do", () => {
  act(() => void (bar = mountHostBar(at, { name: "Workspaces" })));
  act(() => bar!.destroy());
  expect(() => bar!.set({ name: "Late" })).not.toThrow();
  expect(at.innerHTML).toBe("");
});

it("keeps the keyboard in the search when the page says what it was searched for", () => {
  const search = { label: "Search", onSearch: () => undefined };
  act(() => void (bar = mountHostBar(at, { name: "Workspaces", search })));
  const box = at.querySelector<HTMLInputElement>("input[type=search]")!;
  box.focus();
  act(() => bar!.set({ search: { ...search, words: "kitchen" } }));
  expect(box.isConnected && document.activeElement === box).toBe(true);
  expect(box.value).toBe("kitchen");
});
