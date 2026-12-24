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
 * A PLACEMENT AT THE MAP NEVER TAKES THE KEYBOARD FROM A FIELD THE PERSON
 * OPENED. Chat opened at the Map docks beside the face, and the city refits
 * to the narrower window: a camera move that starts and ends at the Map.
 * When it ended, the face put the keyboard on the record's board, about 0.7
 * seconds after the person was typing in Chat's field (Graview HQ
 * feature:f-talk-field-keeps-the-keyboard-at-the-map). At the Map the face
 * places the keyboard only where it has fallen to nothing or was on the page
 * the move made inert.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const schema = createSchema([task]);
const store = () => new Store({ schema, mutations: [], snapshot: { nodes: [{ id: "t1", kind: "task", label: "Book the van" }] as never, edges: [] } });
const views = () => registerDefaultViews(schema, createViews(schema));

const turn = (ms = 5) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)));

async function atTheMap() {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={{ store: store(), views: views(), sceneUnderPages: true } as PageContext<typeof schema>} initialPath="/tasks" />));
  for (let i = 0; i < 200 && !host.querySelector("[data-graview-one-place] main"); i++) await turn();
  await turn(20);
  const place = host.querySelector<HTMLElement>("[data-graview-one-place]")!;
  const stop = host.querySelector<HTMLButtonElement>('[data-testid="altitude-stop-2"]')!;
  stop.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  await act(async () => stop.click());
  for (let i = 0; i < 300 && place.getAttribute("data-graview-one-place") !== "2"; i++) await turn(10);
  // The move to the Map has ended and the face has placed the keyboard.
  await turn(400);
  return {
    place,
    done: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
}

describe("a placement at the Map never takes the keyboard from a field the person opened", () => {
  it("leaves the keyboard in a field beside the face through a camera move that starts and ends at the Map", async () => {
    const { place, done } = await atTheMap();
    expect(place.getAttribute("data-graview-one-place")).toBe("2");
    // A panel beside the face, as Chat's is: outside the page, the boards, the control and the bar.
    const field = document.createElement("textarea");
    field.setAttribute("aria-label", "Message");
    document.body.appendChild(field);
    field.focus();
    expect(document.activeElement).toBe(field);
    // The window narrows as a panel docks: the city refits at the Map, a move that ends there.
    const wide = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: wide - 400 });
    await act(async () => {
      window.dispatchEvent(new Event("resize"));
    });
    const stood: (Element | null)[] = [];
    for (let i = 0; i < 150; i++) {
      await turn(10);
      stood.push(document.activeElement);
    }
    expect(stood.filter((on) => on !== field).map((on) => on?.getAttribute("data-testid") ?? on?.tagName.toLowerCase() ?? "nothing")).toEqual([]);
    field.remove();
    Object.defineProperty(window, "innerWidth", { configurable: true, value: wide });
    await done();
  });
});
