// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, Store, z } from "@graview/core";
import { createPageRegistry } from "@graview/pages";
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, type EmbedHandle, type EmbedOptions } from "../../src/index.js";

/**
 * AN EMBED'S BAR KEEPS NO SEARCH IT WILL NOT HOLD (Graview HQ
 * feature:f-bar-search-corner-cases). A design that goes without Find left
 * the embed's bar a room for one until the pages chunk arrived to say so;
 * and the box opened over a narrow bar stayed over the row when the embed
 * changed face.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const schema = createSchema([note]);
const app = defineApp({ name: "Field notes", schema, mutations: [] });
const store = () => new Store({ schema, mutations: [], invariants: [], snapshot: { nodes: [{ id: "n1", kind: "note", label: "First" }], edges: [] } as never });

let done: (() => Promise<void>) | undefined;
afterEach(async () => {
  await done?.();
  done = undefined;
  vi.restoreAllMocks();
});

function mounted(options: Partial<EmbedOptions>, sync = false) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  let handle: EmbedHandle | undefined;
  const opened = () => {
    handle = mount(host, { sceneUnderPages: false, app, fonts: false, store: store(), ...options } as unknown as EmbedOptions);
  };
  done = async () => {
    await act(async () => handle!.unmount());
    host.remove();
    sessionStorage.clear();
  };
  return { host, handle: () => handle!, open: sync ? () => act(opened) : () => act(async () => opened()) };
}
const turns = async (count = 40) => {
  for (let turn = 0; turn < count; turn++) await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
};

describe("an embed's bar", () => {
  it("keeps no room for Find where the design goes without it, before the pages chunk arrives", async () => {
    const Plain = ({ children }: { readonly children: ReactNode }) => <main>{children}</main>;
    const pages = createPageRegistry(schema).surface("shell", Plain as never, { without: ["find"] } as never);
    const at = mounted({ face: "pages", pages } as never, true);
    at.open();
    const bar = at.host.querySelector('[data-testid="app-bar"]');
    expect(bar).not.toBeNull();
    expect(bar!.querySelector('[data-testid="app-find"]:not([hidden])')).toBeNull();
    expect(bar!.querySelector('[data-testid="app-find-open"]')).toBeNull();
    await turns();
    expect(at.host.querySelector('[data-testid="app-bar"] [data-testid="app-find"]:not([hidden])')).toBeNull();
  });

  it("puts away the box open over a narrow bar when it changes face, the keyboard elsewhere", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const w = this.matches(".graview-bar") ? 390 : 0;
      return { x: 0, y: 0, left: 0, top: 0, right: w, bottom: 48, width: w, height: 48, toJSON: () => ({}) } as DOMRect;
    });
    vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{ width: 1, height: 1 }] as unknown as DOMRectList);
    const at = mounted({ face: "pages" } as never);
    await at.open();
    for (let turn = 0; turn < 200 && !at.host.querySelector('[data-testid="app-find"] [data-testid="nav-find"]'); turn++) await turns(1);
    const bar = () => at.host.querySelector('[data-testid="app-bar"]')!;
    await act(async () => void at.host.querySelector<HTMLElement>('[data-testid="app-find-open"]')!.click());
    await turns(4);
    expect(bar().hasAttribute("data-finding")).toBe(true);
    const input = at.host.querySelector<HTMLInputElement>('[data-testid="nav-find"]')!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "fir");
    await act(async () => void input.dispatchEvent(new Event("input", { bubbles: true })));
    await act(async () => input.blur());
    await turns(4);
    expect(bar().hasAttribute("data-finding")).toBe(true);
    await act(async () => at.handle().setFace("scene"));
    await turns(20);
    expect(bar().hasAttribute("data-finding")).toBe(false);
  });
});
