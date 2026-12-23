// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, Store } from "@graview/core";
import { registerDefaultViews } from "@graview/primitives";
import { createViews } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp, type PageContext } from "../../src/index.js";

/**
 * THE KEYBOARD IS HELD THROUGH A LEVEL MOVE. Headed for the Map, the page
 * is made inert as the move starts, and the keyboard on it fell to the
 * document's body until the move ended and a board took it — a second and
 * more on a slow device (the rooms harness, a comment's composer left for
 * nothing). Through the whole move the keyboard is on something a person
 * can reach: never the body, never inside what the move made inert.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const schema = createSchema([task]);
const store = () => new Store({ schema, mutations: [], snapshot: { nodes: [{ id: "t1", kind: "task", label: "Book the van" }] as never, edges: [] } });
const views = () => registerDefaultViews(schema, createViews(schema));

const turn = (ms = 5) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)));

/** Where the keyboard stood at each turn of a move to the Map, started by `start`. */
async function through(start: (host: HTMLElement) => void) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={{ store: store(), views: views(), sceneUnderPages: true } as PageContext<typeof schema>} initialPath="/tasks" />));
  for (let i = 0; i < 200 && !host.querySelector("[data-graview-one-place] main"); i++) await turn();
  await turn(20);
  const place = host.querySelector<HTMLElement>("[data-graview-one-place]")!;
  // Something of the page's own holds the keyboard, as a comment's composer did.
  const field = document.createElement("textarea");
  field.setAttribute("aria-label", "A comment");
  place.querySelector("main")!.appendChild(field);
  field.focus();
  expect(document.activeElement).toBe(field);
  const stood: { readonly on: string; readonly inert: boolean; readonly level: string | null; readonly quiet: boolean }[] = [];
  const look = () => {
    const active = document.activeElement;
    stood.push({ on: active === document.body || active === null ? "body" : active.getAttribute("data-testid") ?? active.tagName.toLowerCase(), inert: active?.closest("[inert]") != null, level: place.getAttribute("data-graview-one-place"), quiet: active?.hasAttribute("data-graview-held-quiet") === true });
  };
  const seen = new MutationObserver(look);
  seen.observe(host, { attributes: true, subtree: true, childList: true });
  await act(async () => {
    start(host);
  });
  look();
  for (let i = 0; i < 120; i++) {
    await turn(10);
    look();
  }
  seen.disconnect();
  await act(async () => root.unmount());
  host.remove();
  return stood;
}

describe("the keyboard is held through a level move", () => {
  it("is never on the body, nor in what the move made inert, through a move to the Map a press started", async () => {
    const stood = await through((host) => {
      const stop = host.querySelector<HTMLButtonElement>('[data-testid="altitude-stop-2"]')!;
      // A press: the pointer goes down first, and the stop takes no focus from it.
      stop.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      stop.click();
    });
    expect(stood.some((at) => at.level === "2")).toBe(true);
    const lost = stood.filter((at) => at.on === "body" || at.inert);
    expect(lost).toEqual([]);
    // It waits on the Map's own stop, which a press chose: no focus ring there.
    const waiting = stood.filter((at) => at.on === "altitude-stop-2");
    expect(waiting.length).toBeGreaterThan(0);
    expect(waiting.every((at) => at.quiet)).toBe(true);
  });

  it("is never on the body, nor in what the move made inert, through a move to the Map the keyboard started", async () => {
    const stood = await through(() => {
      // The page's own title holds the keyboard, as it does after a move down; 3 is the Map's key.
      const title = document.querySelector<HTMLElement>("[data-graview-one-place] main h1") ?? document.querySelector<HTMLElement>("[data-graview-one-place] main")!;
      title.setAttribute("tabindex", "-1");
      title.focus();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "3", bubbles: true }));
    });
    expect(stood.some((at) => at.level === "2")).toBe(true);
    const lost = stood.filter((at) => at.on === "body" || at.inert);
    expect(lost).toEqual([]);
    // Moved by the keyboard, the stop it waits on shows where the keyboard is.
    const waiting = stood.filter((at) => at.on === "altitude-stop-2");
    expect(waiting.length).toBeGreaterThan(0);
    expect(waiting.some((at) => at.quiet)).toBe(false);
  });
});
