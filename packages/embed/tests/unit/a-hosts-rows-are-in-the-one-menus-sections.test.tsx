// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, z } from "@graview/core";
import { act } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { mount, type EmbedHandle, type EmbedOptions, preload } from "../../src/index.js";
import { mount as mountPages } from "../../src/pages.js";

beforeAll(() => preload());

/**
 * A PLACE FOR A HOST'S OWN ROWS (FR-72, Graview HQ feature:f-one-menu-top-right).
 *
 * Graview Cloud put "Change the app", "Your apps" and "Report this app" in a
 * `<details>` of its own, fixed over the corner of the scene, because the
 * embed had nowhere for them; then in two menus, the app's and the
 * person's. They belong in the one menu at the bar's right end, each in its
 * section: about the app under This app, about the workspace under This
 * workspace, about the person everywhere under Global.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const app = defineApp({ name: "Field notes", schema: createSchema([note]), mutations: [] });
const menu: EmbedOptions["menu"] = {
  app: { rows: [{ label: "Change the app", href: "https://cloud.example/apps/notes/change" }, { label: "Report this app", href: "https://cloud.example/report?app=notes" }] },
  workspace: { rows: [{ label: "Your apps", href: "https://cloud.example/apps" }] },
  global: { rows: [{ label: "Account settings", href: "https://cloud.example/account" }] },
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

describe("a host's own rows", () => {
  it.each([
    ["the whole embed", mount],
    ["the pages alone", mountPages as unknown as typeof mount],
  ])("are links in the one menu of %s, each in its section in the order given, each one a stop for the keyboard", async (_, mounter) => {
    await opened(mounter, { face: "pages", menu }, (host) => {
      const pane = host.querySelector('[data-testid="app-menu"]')!;
      expect([...pane.querySelectorAll<HTMLElement>("[data-menu-section]")].map((section) => section.dataset["menuSection"])).toEqual(["search", "app", "workspace", "global"]);
      for (const section of ["app", "workspace", "global"] as const) {
        const links = [...pane.querySelectorAll<HTMLAnchorElement>(`[data-menu-section="${section}"] [data-testid="app-menu-row"]`)];
        expect(links.map((link) => [link.textContent, link.getAttribute("href")]), section).toEqual(menu![section]!.rows.map((row) => [row.label, row.href]));
        for (const link of links) expect(link.tabIndex).toBe(0);
      }
    });
  });

  it("can be a press rather than a link, which closes the menu", async () => {
    const onSelect = vi.fn();
    await opened(mount, { face: "pages", menu: { global: { rows: [{ label: "Sign out", onSelect }] } } }, (host) => {
      const button = host.querySelector<HTMLButtonElement>('[data-testid="app-menu"] button[data-testid="app-menu-row"]')!;
      act(() => button.click());
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(host.querySelector('[data-testid="app-menu"]')!.hasAttribute("hidden")).toBe(true);
    });
  });

  it("are not there when the host gives none, and a workspace with none is not drawn", async () => {
    await opened(mount, { face: "pages", menu: { workspace: { rows: [] } } }, (host) => {
      expect(host.querySelector('[data-testid="app-menu-row"]')).toBeNull();
      expect(host.querySelector('[data-menu-section="workspace"]')).toBeNull();
    });
  });
});
