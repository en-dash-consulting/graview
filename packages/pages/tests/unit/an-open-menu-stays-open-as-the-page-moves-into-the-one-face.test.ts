// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { moveInto } from "../../src/held-element.js";

/**
 * AN OPEN MENU STAYS OPEN AS THE PAGE MOVES INTO THE ONE FACE. The routed
 * page, its bar included, is drawn into an element of its own that moves
 * (`moveInto`) when the one face's part arrives. Where the browser has no
 * `moveBefore` the move takes it out of the page and back, and the app
 * menu open in the bar left the top layer: its mark still said open, its
 * pane was nowhere and the keyboard fell to <body>, so a person's first
 * press did nothing. After the move the menu is open and the keyboard on
 * the row it was on. jsdom has no top layer: this one closes what stood in
 * it under an element taken out of the page, and takes no keyboard into a
 * pane that is not shown, as a browser does.
 */
const shown = new Set<Element>();
const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
const matches = Element.prototype.matches;
const appendChild = Node.prototype.appendChild;
const focus = HTMLElement.prototype.focus;

beforeAll(() => {
  proto["showPopover"] = function (this: HTMLElement) {
    if (!this.isConnected || shown.has(this)) throw new DOMException("not shown", "InvalidStateError");
    shown.add(this);
  };
  proto["hidePopover"] = function (this: HTMLElement) {
    shown.delete(this);
  };
  Element.prototype.matches = function (this: Element, selector: string) {
    if (selector === ":popover-open") return shown.has(this);
    return matches.call(this, selector);
  };
  Node.prototype.appendChild = function <T extends Node>(this: Node, node: T): T {
    if (node.isConnected && node instanceof Element) {
      const active = document.activeElement;
      for (const one of [node, ...node.querySelectorAll("*")]) shown.delete(one);
      if (active instanceof HTMLElement && node.contains(active)) active.blur();
    }
    return appendChild.call(this, node) as T;
  };
  HTMLElement.prototype.focus = function (this: HTMLElement, options?: FocusOptions) {
    const pane = this.closest("[popover]");
    if (pane && !shown.has(pane)) return;
    focus.call(this, options);
  };
});

afterAll(() => {
  delete proto["showPopover"];
  delete proto["hidePopover"];
  Element.prototype.matches = matches;
  Node.prototype.appendChild = appendChild;
  HTMLElement.prototype.focus = focus;
});

afterEach(() => {
  document.body.innerHTML = "";
  shown.clear();
});

describe("an open menu stays open as the page moves into the one face", () => {
  it("is open after the move, the keyboard on the row it was on", () => {
    const arriving = document.createElement("div");
    const sheet = document.createElement("div");
    const host = document.createElement("div");
    const mark = document.createElement("button");
    const menu = document.createElement("section");
    menu.setAttribute("popover", "manual");
    const row = document.createElement("button");
    row.textContent = "History";
    menu.append(row);
    host.append(mark, menu);
    arriving.append(host);
    document.body.append(arriving, sheet);
    menu.showPopover();
    row.focus();
    expect(document.activeElement).toBe(row);

    moveInto(sheet, host);

    expect(host.parentNode).toBe(sheet);
    expect(menu.matches(":popover-open")).toBe(true);
    expect(document.activeElement).toBe(row);
  });

  it("keeps a menu that was closed closed, and the keyboard where it was", () => {
    const sheet = document.createElement("div");
    const host = document.createElement("div");
    const mark = document.createElement("button");
    const menu = document.createElement("section");
    menu.setAttribute("popover", "manual");
    host.append(mark, menu);
    document.body.append(host, sheet);
    mark.focus();

    moveInto(sheet, host);

    expect(menu.matches(":popover-open")).toBe(false);
    expect(document.activeElement).toBe(mark);
  });
});
