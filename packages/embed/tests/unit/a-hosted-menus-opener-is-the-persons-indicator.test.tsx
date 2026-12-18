// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, z, type Principal } from "@graview/core";
import { act } from "react";
import { beforeAll, describe, expect, it } from "vitest";
import { mount, type EmbedHandle, type EmbedOptions, preload } from "../../src/index.js";
import { mount as mountPages } from "../../src/pages.js";
import { openAppMenu } from "../support/the-app-menu.js";

beforeAll(() => preload());

/**
 * A HOSTED MENU'S OPENER IS THE PERSON'S INDICATOR (Graview HQ
 * feature:f-one-menu-as-drawn). Graview Cloud mounts an app with its own
 * `menu` — its `mark` and the account's `avatar` — for a person the app's
 * graph does not hold. The opener at the bar's top right is the shortened
 * Graview symbol with the person in its tile, their picture or their
 * initials, never the host's mark; the mark heads the host's part; the
 * card's corner shows the person, as the opener does.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const app = defineApp({ name: "Field notes", schema: createSchema([note]), mutations: [] });
const CLOUD_MARK = '<svg viewBox="0 0 16 16" data-cloud-mark=""><circle cx="8" cy="8" r="6"/></svg>';
const AVATAR = "https://example.test/avatars/nick.png";
const nick: Principal = { kind: "human", id: "account:nick", name: "Nick Daniel" };

async function opened(mounter: typeof mount, options: Partial<EmbedOptions>, run: (host: HTMLElement) => Promise<void> | void) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  let handle: EmbedHandle | undefined;
  await act(async () => {
    handle = mounter(host, { app, fonts: false, ...options } as EmbedOptions) as EmbedHandle;
  });
  for (let tries = 0; tries < 40 && !host.querySelector('[data-testid="app-menu-open"]'); tries += 1) await act(async () => new Promise((wait) => setTimeout(wait, 25)));
  try {
    await run(host);
  } finally {
    await act(async () => handle!.unmount());
    host.remove();
  }
}

const tileOf = (at: Element | null) => {
  const svg = at?.querySelector("svg[data-graview-indicator]");
  return { indicator: svg !== null && svg !== undefined, picture: svg?.querySelector("image")?.getAttribute("href") ?? null, initials: svg?.querySelector("text")?.textContent ?? null, mark: at?.querySelector("[data-cloud-mark]") !== null };
};

const faces = [
  ["the embed's pages", mount, { face: "pages" as const }],
  ["the embed's scene", mount, { face: "graview" as const }],
  ["the pages alone", mountPages as unknown as typeof mount, {}],
] as const;

describe("a hosted menu's opener", () => {
  it.each(faces)("is the person's indicator holding the host's picture of them on %s, the mark heading the host's part only", async (_, mounter, face) => {
    await opened(mounter, { ...face, principal: nick, menu: { mark: { icon: CLOUD_MARK, label: "Graview" }, avatar: AVATAR, host: { items: [{ label: "Graverse", href: "/graverse" }] } } } as Partial<EmbedOptions>, async (host) => {
      const opener = host.querySelector('[data-testid="app-menu-open"]');
      expect(tileOf(opener)).toEqual({ indicator: true, picture: AVATAR, initials: "ND", mark: false });
      const menu = await openAppMenu(host);
      expect(tileOf(menu.querySelector('[data-testid="profile-open"]'))).toEqual({ indicator: true, picture: AVATAR, initials: "ND", mark: false });
      expect(menu.querySelector('[data-menu-part="host"] [data-cloud-mark]')).not.toBeNull();
    });
  });

  it.each(faces)("holds the person's initials where the host gives no picture, on %s, for a person the app's graph does not hold", async (_, mounter, face) => {
    await opened(mounter, { ...face, principal: nick, menu: { mark: { icon: CLOUD_MARK, label: "Graview" }, host: { items: [{ label: "Graverse", href: "/graverse" }] } } } as Partial<EmbedOptions>, async (host) => {
      expect(tileOf(host.querySelector('[data-testid="app-menu-open"]'))).toMatchObject({ indicator: true, picture: null, initials: "ND", mark: false });
    });
  });
});
