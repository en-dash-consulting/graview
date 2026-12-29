// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { act, useRef } from "react";
import { createRoot } from "react-dom/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { inTopLayer, keepTopLayerAcross, TOP_LAYER_KEPT, TOP_LAYER_LOST, usePopover, useTopLayer } from "../../src/popover.js";

/**
 * WHAT STOOD OPEN STANDS OPEN AFTER ITS PAGE MOVES. The routed page moves
 * into the one face's sheet when its part arrives, and a browser without
 * `moveBefore` takes it out of the page and puts it back: the app menu
 * open in its bar left the top layer, its mark still said open, and the
 * keyboard fell to <body>. jsdom has no top layer, so this one is the
 * browser's as far as it matters: shown and hidden by the popover API, a
 * dialog shown modal, and both closed — with no event at all — when the
 * element they are in is taken out of the page.
 */
const shown = new Set<Element>();
const modal = new Set<Element>();
const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
const dialogProto = HTMLDialogElement.prototype as unknown as Record<string, unknown>;
const matches = Element.prototype.matches;
const appendChild = Node.prototype.appendChild;
const toggled = (element: Element, newState: "open" | "closed") => setTimeout(() => element.dispatchEvent(Object.assign(new Event("toggle"), { newState })), 0);

beforeAll(() => {
  proto["showPopover"] = function (this: HTMLElement) {
    if (!this.isConnected || shown.has(this)) throw new DOMException("not shown", "InvalidStateError");
    shown.add(this);
    toggled(this, "open");
  };
  proto["hidePopover"] = function (this: HTMLElement) {
    if (shown.delete(this)) toggled(this, "closed");
  };
  dialogProto["showModal"] = function (this: HTMLDialogElement) {
    if (this.open) throw new DOMException("open already", "InvalidStateError");
    this.setAttribute("open", "");
    modal.add(this);
  };
  dialogProto["close"] = function (this: HTMLDialogElement) {
    if (!this.open) return;
    this.removeAttribute("open");
    modal.delete(this);
    this.dispatchEvent(new Event("close"));
  };
  Element.prototype.matches = function (this: Element, selector: string) {
    if (selector === ":popover-open") return shown.has(this);
    if (selector === ":modal") return modal.has(this);
    return matches.call(this, selector);
  };
  // Taken out of the page, as the browser takes it: what stood in the top layer under it leaves it.
  Node.prototype.appendChild = function <T extends Node>(this: Node, node: T): T {
    if (node.isConnected && node instanceof Element) {
      for (const one of [node, ...node.querySelectorAll("*")]) {
        shown.delete(one);
        modal.delete(one);
      }
    }
    return appendChild.call(this, node) as T;
  };
});

afterAll(() => {
  delete proto["showPopover"];
  delete proto["hidePopover"];
  delete dialogProto["showModal"];
  delete dialogProto["close"];
  Element.prototype.matches = matches;
  Node.prototype.appendChild = appendChild;
});

afterEach(() => {
  document.body.innerHTML = "";
  shown.clear();
  modal.clear();
});

const turn = () => act(async () => new Promise((resolve) => setTimeout(resolve, 5)));

function aPage() {
  const from = document.createElement("div");
  const to = document.createElement("div");
  const host = document.createElement("div");
  const menu = document.createElement("section");
  menu.setAttribute("popover", "manual");
  const row = document.createElement("button");
  menu.append(row);
  host.append(menu);
  from.append(host);
  document.body.append(from, to);
  return { to, host, menu, row };
}

describe("what stood open stands open after its page moves", () => {
  it("is closed by the move where nothing keeps it, as the browser closes it", () => {
    const { to, host, menu } = aPage();
    menu.showPopover();
    to.appendChild(host);
    expect(inTopLayer(menu)).toBe(false);
  });

  it("shows a popover open under the moved element again after the move", () => {
    const { to, host, menu } = aPage();
    menu.showPopover();
    keepTopLayerAcross(host, () => to.appendChild(host));
    expect(host.parentNode).toBe(to);
    expect(inTopLayer(menu)).toBe(true);
  });

  it("tells what it showed again, for its pane to be placed from where its anchor now stands", () => {
    const { to, host, menu } = aPage();
    menu.showPopover();
    let told = 0;
    menu.addEventListener(TOP_LAYER_KEPT, () => (told += 1));
    keepTopLayerAcross(host, () => to.appendChild(host));
    expect(told).toBe(1);
  });

  it("closes a dialog it could not show modal again, by its own close", () => {
    const { host } = aPage();
    const dialog = document.createElement("dialog");
    host.append(dialog);
    dialog.showModal();
    let closed = 0;
    dialog.addEventListener("close", () => (closed += 1));
    keepTopLayerAcross(host, () => document.createElement("div").appendChild(host));
    expect(dialog.open).toBe(false);
    expect(closed).toBe(1);
  });

  it("shows the moved element itself again where it is the popover", () => {
    const { to, menu } = aPage();
    menu.showPopover();
    keepTopLayerAcross(menu, () => to.appendChild(menu));
    expect(inTopLayer(menu)).toBe(true);
  });

  it("leaves a popover that was closed before the move closed", () => {
    const { to, host, menu } = aPage();
    keepTopLayerAcross(host, () => to.appendChild(host));
    expect(inTopLayer(menu)).toBe(false);
  });

  it("shows a dialog that stood modal under it modal again", () => {
    const { to, host } = aPage();
    const dialog = document.createElement("dialog");
    host.append(dialog);
    dialog.showModal();
    keepTopLayerAcross(host, () => to.appendChild(host));
    expect(dialog.matches(":modal")).toBe(true);
    expect(dialog.open).toBe(true);
  });

  it("tells what it could not show again, moved out of the page", () => {
    const { host, menu } = aPage();
    menu.showPopover();
    let told = 0;
    menu.addEventListener(TOP_LAYER_LOST, () => (told += 1));
    const away = document.createElement("div");
    keepTopLayerAcross(host, () => away.appendChild(host));
    expect(inTopLayer(menu)).toBe(false);
    expect(told).toBe(1);
  });

  it("leaves what stood open outside the moved element alone", () => {
    const { to, host } = aPage();
    const toast = document.createElement("div");
    toast.setAttribute("popover", "manual");
    document.body.append(toast);
    toast.showPopover();
    keepTopLayerAcross(host, () => to.appendChild(host));
    expect(inTopLayer(toast)).toBe(true);
  });
});

function Pane({ open }: { readonly open: boolean }) {
  const pane = useRef<HTMLDivElement | null>(null);
  const anchor = useRef<HTMLButtonElement | null>(null);
  useTopLayer(pane, open, anchor);
  return (
    <div data-testid="bar">
      <button ref={anchor}>Menu</button>
      <div ref={pane} popover="manual" data-testid="pane" />
    </div>
  );
}

function Menu() {
  const popover = usePopover("app-menu");
  return (
    <div data-testid="bar">
      <button {...popover.trigger} data-testid="mark" onClick={popover.toggle}>
        Menu
      </button>
      <section {...popover.pane} data-testid="menu">
        <button>History</button>
      </section>
    </div>
  );
}

describe("a menu that could not be shown again is closed and says so", () => {
  it("is closed by its owner once the move left it out of the page, its mark's aria-expanded false", async () => {
    const root = document.createElement("div");
    document.body.append(root);
    const react = createRoot(root);
    await act(async () => react.render(<Menu />));
    const mark = root.querySelector<HTMLButtonElement>('[data-testid="mark"]')!;
    await act(async () => mark.click());
    const menu = root.querySelector<HTMLElement>('[data-testid="menu"]')!;
    expect(mark.getAttribute("aria-expanded")).toBe("true");
    expect(inTopLayer(menu)).toBe(true);
    // The bar moved out of the page, where nothing can be shown again.
    await act(async () => keepTopLayerAcross(root, () => document.createElement("div").appendChild(root)));
    expect(mark.getAttribute("aria-expanded")).toBe("false");
    expect(inTopLayer(menu)).toBe(false);
    await act(async () => react.unmount());
  });
});

describe("a pane the browser closed while its owner says open is shown again", () => {
  async function mounted(open: boolean) {
    const root = document.createElement("div");
    const elsewhere = document.createElement("div");
    document.body.append(root, elsewhere);
    const react = createRoot(root);
    await act(async () => react.render(<Pane open={open} />));
    return { root, elsewhere, react, pane: root.querySelector<HTMLElement>('[data-testid="pane"]')! };
  }

  it("is shown again once it is in the page again, moved by no helper and told by no event", async () => {
    const { root, elsewhere, react, pane } = await mounted(true);
    expect(inTopLayer(pane)).toBe(true);
    elsewhere.appendChild(root);
    expect(inTopLayer(pane)).toBe(false);
    await turn();
    expect(inTopLayer(pane)).toBe(true);
    await act(async () => react.unmount());
  });

  it("puts the keyboard back on what had it in the pane, where it was left nowhere", async () => {
    const { root, elsewhere, react, pane } = await mounted(true);
    const row = document.createElement("button");
    pane.append(row);
    row.focus();
    expect(document.activeElement).toBe(row);
    elsewhere.appendChild(root);
    row.blur();
    expect(document.activeElement).toBe(document.body);
    await turn();
    expect(inTopLayer(pane)).toBe(true);
    expect(document.activeElement).toBe(row);
    await act(async () => react.unmount());
  });

  it("does not put the keyboard back where the person had gone on from the pane", async () => {
    const { root, elsewhere, react, pane } = await mounted(true);
    const row = document.createElement("button");
    pane.append(row);
    const field = document.createElement("input");
    document.body.append(field);
    row.focus();
    field.focus();
    elsewhere.appendChild(root);
    field.blur();
    await turn();
    expect(inTopLayer(pane)).toBe(true);
    expect(document.activeElement).toBe(document.body);
    await act(async () => react.unmount());
  });

  it("is not shown again once its owner has closed it", async () => {
    const { root, elsewhere, react, pane } = await mounted(true);
    await act(async () => react.render(<Pane open={false} />));
    expect(inTopLayer(pane)).toBe(false);
    // The page's tree changes after it, as a move changes it.
    elsewhere.appendChild(root);
    await turn();
    expect(inTopLayer(pane)).toBe(false);
    await act(async () => react.unmount());
  });
});
