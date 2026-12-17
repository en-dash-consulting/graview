// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppBar, type BarAction } from "../../src/index.js";

/**
 * A HOST'S BUTTONS ARE ITEMS OF THE ONE MENU (FR-227, Roadmap
 * f-host-buttons-in-the-app-bar, Graview HQ feature:f-one-menu-as-drawn).
 *
 * Graview Cloud's "Send feedback" could sit only in the person's menu
 * (`hostActions`) or the right-click menu, two taps from a reader, and a
 * host may float nothing over an app (FR-72). `barActions` stood on the
 * bar, folding into a control of their own on a phone. Now the bar's row
 * holds only the app and its places, and a host's presses are items of the
 * one menu — in the host's part where it has one, else among the app's —
 * the same on every width. Each is a button named by its label, its icon
 * hidden from the reader, and none is drawn when the host gives none.
 */
let host: HTMLDivElement | undefined;
let root: Root | undefined;
const realRect = Element.prototype.getBoundingClientRect;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  host = undefined;
  Element.prototype.getBoundingClientRect = realRect;
  vi.restoreAllMocks();
});

/** The bar as wide as a desk, or as a phone: jsdom lays nothing out, so the bar's box is said for it. */
function barAs(width: number) {
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const wide = this.classList.contains("graview-bar") ? width : 0;
    return { x: 0, y: 0, left: 0, top: 0, right: wide, bottom: 0, width: wide, height: 0, toJSON: () => ({}) } as DOMRect;
  };
}

function drawn(actions: readonly BarAction[] | undefined) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <AppBar
        brand={undefined}
        name="Field notes"
        home={{ href: "/", current: true }}
        places={[]}
        current={null}
        reach={{}}
        find={false}
        tools={<span data-testid="standing">All rules hold</span>}
        {...(actions ? { actions } : {})}
      />,
    ),
  );
  return host;
}

const feedback = vi.fn();
const share = vi.fn();
const actions: readonly BarAction[] = [
  { label: "Send feedback", icon: "✉", onSelect: feedback },
  { label: "Share", onSelect: share },
];

async function opened(bar: HTMLElement): Promise<HTMLElement> {
  act(() => bar.querySelector<HTMLButtonElement>('[data-testid="app-menu-open"]')!.click());
  for (const end = Date.now() + 4000; !bar.querySelector('[data-testid="app-menu"] [data-testid="host-bar-action"]'); ) {
    if (Date.now() > end) throw new Error("the host's buttons were never drawn in the menu");
    await act(async () => {
      await vi.dynamicImportSettled();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
  return bar.querySelector<HTMLElement>('[data-testid="app-menu"]')!;
}

describe("a host's buttons (FR-227)", () => {
  it.each([1440, 320])("are items of the one menu at %i px, in the order given, each named by its label with its icon hidden, and run their onSelect", async (width) => {
    barAs(width);
    feedback.mockClear();
    share.mockClear();
    const bar = drawn(actions);
    // Nothing stands on the bar's row, and nothing folds them there.
    for (const one of bar.querySelectorAll('[data-testid="host-bar-action"]')) expect(one.closest('[data-testid="app-menu"]')).not.toBeNull();
    expect(bar.querySelector('[data-testid="host-bar-actions-open"]')).toBeNull();
    const menu = await opened(bar);
    const buttons = [...menu.querySelectorAll<HTMLButtonElement>('[data-testid="host-bar-action"]')];
    expect(buttons.map((button) => button.textContent)).toEqual(["✉Send feedback", "Share"]);
    // The accessible name is the label alone: the mark is hidden from the reader.
    expect(buttons.map((button) => [...button.querySelectorAll("span:not([aria-hidden])")].map((span) => span.textContent).join(""))).toEqual(["Send feedback", "Share"]);
    expect(buttons[0]!.querySelector("[aria-hidden]")?.textContent).toBe("✉");
    for (const button of buttons) expect(button.tabIndex).toBe(0);
    const result = await axe.run(menu, { rules: { region: { enabled: false } } });
    expect(result.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`)).toEqual([]);
    // Pressed, it runs and the menu is put away.
    act(() => buttons[0]!.click());
    expect(feedback).toHaveBeenCalledTimes(1);
    expect(share).not.toHaveBeenCalled();
    expect(menu.hidden).toBe(true);
  });

  it("are not there when the host gives none", () => {
    barAs(1440);
    const bar = drawn(undefined);
    expect(bar.querySelector('[data-testid="host-bar-action"]')).toBeNull();
    expect(bar.querySelector('[data-testid="host-bar-actions-open"]')).toBeNull();
    expect(bar.querySelector('[data-testid="host-bar-actions"]')).toBeNull();
  });
});
