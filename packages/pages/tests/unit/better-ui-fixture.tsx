// A Graview app's Features list drawn by PagesApp with a host lending a change to the app, for Better UI's tests.
import { createSchema, defineNode, Store, z } from "@graview/core";
import type { HostAi } from "@graview/tools/frame";
import { createViews } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach } from "vitest";
import { PagesApp, type PageContext } from "../../src/index.js";

const feature = defineNode("feature", {
  fields: z.object({ name: z.string().min(1) }),
  plural: "Features",
  label: (node: { name: string }) => node.name,
});
const schema = createSchema([feature]);


let cleanup: (() => Promise<void>) | undefined;
afterEach(async () => {
  await cleanup?.();
  cleanup = undefined;
});

export async function rendered(ai: HostAi) {
  const store = new Store({ schema, mutations: [], snapshot: { nodes: [{ id: "feature:f-quiet", kind: "feature", name: "Quiet outline" }] as never, edges: [] } });
  const context: PageContext<typeof schema> = {
    store,
    views: createViews(schema),
    ai,
    onProposeChange: (async () => ({ applied: false })) as never,
    composeChange: (() => ({ ok: false, problems: [] })) as never,
  };
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={context} initialPath="/features" />));
  await wait(60);
  cleanup = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return host;
}

export const wait = (ms: number) => act(async () => new Promise((done) => setTimeout(done, ms)));
export async function until(ready: () => boolean, turns = 80) {
  for (let turn = 0; turn < turns && !ready(); turn += 1) await wait(50);
}
export const menu = () => document.querySelector<HTMLElement>('[data-testid="context-menu"]');
export const betterButton = () => menu()?.querySelector<HTMLButtonElement>('[data-menu-mode="better"]') ?? null;
export const outline = () => document.querySelector('[data-testid="section-outline"]');
export const promptPanel = () => document.querySelector<HTMLElement>('[data-testid="better-prompt-panel"]');
export const pointer = (type: string) => Object.assign(new MouseEvent(type, { bubbles: type !== "pointerenter" && type !== "pointerleave", cancelable: true }), { pointerType: "mouse", isPrimary: true });
const ground = (host: HTMLElement) => host.querySelector<HTMLElement>("[data-graview-page-title]")!;
export async function rightClick(host: HTMLElement) {
  const at = ground(host);
  await act(async () => void at.dispatchEvent(Object.assign(new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 2, clientX: 40, clientY: 20 }), { pointerType: "mouse", isPrimary: true })));
  await act(async () => void at.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 40, clientY: 20 })));
  await until(() => menu() !== null);
}
/* Better UI's part of the menu arrives with the first right-click: the menu is opened again until it is drawn. */
export async function openMenuOnTheList(host: HTMLElement) {
  for (let tries = 0; tries < 20 && !betterButton(); tries += 1) {
    await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    await wait(30);
    await rightClick(host);
    await wait(80);
  }
}

