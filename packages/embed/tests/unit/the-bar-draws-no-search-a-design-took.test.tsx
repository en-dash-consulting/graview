// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, Store, z } from "@graview/core";
import { createPageRegistry, PageFind, type PageContext } from "@graview/pages";
import { act, type ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { mount, preload, type EmbedHandle, type EmbedOptions } from "../../src/index.js";

beforeAll(() => preload());

/**
 * AN EMBED'S BAR DRAWS NO SEARCH A DESIGN TOOK (Graview HQ
 * feature:f-search-box-beside-the-indicator): where the app's own shell goes
 * without Find, or places it itself, there is nothing for the bar to hold —
 * and no gap, shortcut or magnifier that opens nothing. Its inbox stays.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const schema = createSchema([note]);
const app = defineApp({ name: "Field notes", schema, mutations: [] });
const snapshot = { nodes: [{ id: "n1", kind: "note", label: "First" }], edges: [] } as never;

let handle: EmbedHandle | undefined;
let host: HTMLElement;
afterEach(async () => {
  await act(async () => handle?.unmount());
  host.remove();
  sessionStorage.clear();
});
async function embed(Shell: (props: { readonly context: PageContext<typeof schema>; readonly children: ReactNode }) => ReactNode, without?: readonly "find"[]) {
  host = document.createElement("div");
  document.body.append(host);
  const pages = createPageRegistry(schema).surface("shell", Shell as never, (without ? { without } : undefined) as never);
  await act(async () => {
    handle = mount(host, { sceneUnderPages: false, app, fonts: false, face: "pages", pages, store: new Store({ schema, mutations: [], invariants: [], snapshot }) } as unknown as EmbedOptions);
  });
  for (let turn = 0; turn < 200 && !host.querySelector("main[data-design]"); turn++) await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
  const bar = host.querySelector('[data-testid="app-bar"]')!;
  return { magnifier: bar.querySelector('[data-testid="app-find-open"]') !== null, keys: bar.querySelector('[data-testid="app-find-keys"]') !== null, room: bar.querySelector('[data-testid="app-find"]:not([hidden])') !== null };
}
const none = { magnifier: false, keys: false, room: false };

describe("an embed's bar", () => {
  it("draws no search where the shell goes without Find", async () => {
    expect(await embed(({ children }) => <main data-design="">{children}</main>, ["find"])).toEqual(none);
  });
  it("draws no search where the shell places Find itself", async () => {
    expect(await embed(({ context, children }) => <main data-design=""><PageFind context={context} />{children}</main>)).toEqual(none);
    expect(host.querySelectorAll('[data-testid="nav-find"]')).toHaveLength(1);
  });
  it("draws its search where the shell says nothing of Find", async () => {
    expect(await embed(({ children }) => <main data-design="">{children}</main>)).toEqual({ magnifier: true, keys: true, room: true });
    expect(host.querySelector('[data-testid="app-find"] input')).not.toBeNull();
  });
});
