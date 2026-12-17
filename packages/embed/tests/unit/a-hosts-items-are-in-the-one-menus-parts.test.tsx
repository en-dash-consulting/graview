// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, z } from "@graview/core";
import { act } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { mount, type EmbedHandle, type EmbedOptions, preload } from "../../src/index.js";
import { mount as mountPages } from "../../src/pages.js";

beforeAll(() => preload());

/**
 * A PLACE FOR A HOST'S OWN ITEMS (FR-72, Graview HQ feature:f-one-menu-as-drawn).
 *
 * Graview Cloud put "Change the app", "Your apps" and "Report this app" in a
 * `<details>` of its own, fixed over the corner of the scene, because the
 * embed had nowhere for them; then in two menus, then in one long list.
 * They belong in the one menu's card at the bar's right end: about the app
 * among the app's items, about the workspace in the host's nested card,
 * about the person everywhere among the host's own items.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const app = defineApp({ name: "Field notes", schema: createSchema([note]), mutations: [] });
const menu: EmbedOptions["menu"] = {
  mark: { icon: "◆", label: "Cloud" },
  app: [{ label: "Change the app", href: "https://cloud.example/apps/notes/change" }, { label: "Report this app", href: "https://cloud.example/report?app=notes" }],
  host: { card: { label: "This workspace", items: [{ label: "Your apps", href: "https://cloud.example/apps" }] }, items: [{ label: "Account settings", href: "https://cloud.example/account" }] },
};

async function opened(mounter: typeof mount, options: Partial<EmbedOptions>, run: (host: HTMLElement) => void) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  let handle: { unmount(): void } | undefined;
  await act(async () => {
    handle = mounter(host, { app, fonts: false, ...options } as EmbedOptions) as EmbedHandle;
  });
  await act(async () => host.querySelector<HTMLButtonElement>('[data-testid="app-menu-open"]')!.click());
  // What is behind the control is fetched when it is first reached for (FR-131).
  for (let tries = 0; tries < 40 && !host.textContent?.includes("Signed in as"); tries += 1) await act(async () => new Promise((wait) => setTimeout(wait, 25)));
  try {
    run(host);
  } finally {
    await act(async () => handle!.unmount());
    host.remove();
  }
}

const links = (within: Element, selector: string) => [...within.querySelectorAll<HTMLAnchorElement>(`${selector} a[data-testid="app-menu-item"]`)];

describe("a host's own items", () => {
  it.each([
    ["the whole embed", mount],
    ["the pages alone", mountPages as unknown as typeof mount],
  ])("are links in the one menu of %s, each in its part in the order given, each one a stop for the keyboard", async (_, mounter) => {
    await opened(mounter, { face: "pages", menu }, (host) => {
      const pane = host.querySelector('[data-testid="app-menu"]')!;
      expect([...pane.querySelectorAll<HTMLElement>("[data-menu-part]")].map((part) => part.dataset["menuPart"])).toEqual(["app", "card", "host"]);
      const said = (found: HTMLAnchorElement[]) => found.map((link) => [link.textContent, link.getAttribute("href")]);
      expect(said(links(pane, '[data-menu-part="app"]'))).toEqual(menu!.app!.flatMap((item) => ("builtIn" in item ? [] : [[item.label, item.href]])));
      expect(said(links(pane, '[data-testid="app-menu-card"]'))).toEqual([["Your apps", "https://cloud.example/apps"]]);
      expect(said(links(pane, '[data-testid="app-menu-host-part"]'))).toEqual([["Account settings", "https://cloud.example/account"]]);
      for (const link of links(pane, "")) expect(link.tabIndex).toBe(0);
    });
  });

  it("can be a press rather than a link, which closes the menu", async () => {
    const onSelect = vi.fn();
    await opened(mount, { face: "pages", menu: { host: { items: [{ label: "Sign out", onSelect }] } } }, (host) => {
      const button = host.querySelector<HTMLButtonElement>('[data-testid="app-menu"] button[data-testid="app-menu-item"]')!;
      expect(button.textContent).toBe("Sign out");
      act(() => button.click());
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(host.querySelector('[data-testid="app-menu"]')!.hasAttribute("hidden")).toBe(true);
    });
  });

  it("are not there when the host gives none, and a host's part with nothing in it is not drawn", async () => {
    await opened(mount, { face: "pages", menu: { app: [] } }, (host) => {
      expect(host.querySelector('[data-testid="app-menu-item"]')).toBeNull();
      expect(host.querySelector('[data-menu-part="host"]')).toBeNull();
    });
  });
});
