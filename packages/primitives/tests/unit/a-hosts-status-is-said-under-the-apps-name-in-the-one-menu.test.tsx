// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { AppBar, type BarStatus } from "../../src/index.js";

/*
 * A HOST'S STATUS IS SAID UNDER THE APP'S NAME (Roadmap f-bar-status-item,
 * Graview HQ feature:f-one-menu-as-drawn). It stood on the bar's row and
 * folded to its mark on a phone; now it is a line under the app's name at
 * the head of the one menu's app part, the same on every width. Not a
 * press: its sentence is its hover and its accessible description, a link
 * where the host gives an `href`.
 */
let host: HTMLDivElement | undefined;
let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

function bar(status?: BarStatus) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<AppBar brand={undefined} name="Homeflow" home={{ href: "/", current: true }} places={[]} current={null} reach={{}} find={false} tools={null} {...(status ? { status } : {})} />));
  return host;
}

describe("a host's status", () => {
  it("is a line under the app's name in the menu, never on the bar's row, its sentence on hover and as its accessible description", async () => {
    const at = bar({ label: "Only you", icon: "lock", description: "Only you can open this app." });
    const item = at.querySelector<HTMLElement>('[data-testid="app-status"]')!;
    expect(item.closest('[data-testid="app-menu"]')).not.toBeNull();
    expect(item.closest('[data-menu-part="app"]')!.querySelector('[data-testid="app-menu-app-name"]')!.parentElement!.contains(item)).toBe(true);
    expect(item.tagName).toBe("SPAN");
    expect(item.textContent).toBe("Only you");
    expect(item.getAttribute("title")).toBe("Only you can open this app.");
    expect(document.getElementById(item.getAttribute("aria-describedby")!)?.textContent).toBe("Only you can open this app.");
    const result = await axe.run(item, { rules: { region: { enabled: false } } });
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("is a link where the host gives an href", () => {
    const at = bar({ label: "Public", icon: "🌐", description: "Anyone can find and open this app.", href: "/sharing", target: "_top" });
    const item = at.querySelector<HTMLAnchorElement>('[data-testid="app-status"]')!;
    expect(item.tagName).toBe("A");
    expect(item.getAttribute("href")).toBe("/sharing");
    expect(item.getAttribute("target")).toBe("_top");
  });

  it("draws a mark of the host's own beside its word, and none for the named ones", () => {
    const own = bar({ label: "Public", icon: "🌐", description: "Anyone can find and open this app." });
    expect(own.querySelector('[data-testid="app-status-mark"]')?.textContent).toBe("🌐");
    act(() => root?.unmount());
    const named = bar({ label: "Workspace", icon: "people", description: "Everyone in the workspace can open this app." });
    expect(named.querySelector('[data-testid="app-status-mark"]')).toBeNull();
    expect(named.querySelector('[data-testid="app-status"]')!.textContent).toBe("Workspace");
  });

  it("is not drawn when the host gives none", () => {
    expect(bar().querySelector('[data-testid="app-status"]')).toBeNull();
  });
});
