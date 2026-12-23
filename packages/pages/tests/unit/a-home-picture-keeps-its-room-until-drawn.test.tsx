// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, Store, z } from "@graview/core";
import { createViews, type ViewComponent } from "@graview/react";
import { registerDefaultViews } from "@graview/primitives";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { PagesApp, placePath, type PageContext } from "../../src/index.js";

/*
 * A HOME PICTURE KEEPS ITS ROOM UNTIL IT IS DRAWN. A picture is drawn once
 * it comes near the window, and one not drawn yet stood no height at all:
 * a home left at its foot came back by Back in WebKit to a page too short
 * for the place it was left (verify-pages' aNewPageOpensAtItsTop, 1,925
 * left and 297 come back to). Until it is drawn, it holds the window's
 * room; once drawn, its own height, cut between two whole lines.
 */
class NeverNear {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
(globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = NeverNear;

const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const schema = createSchema([task]);
const Board: ViewComponent<typeof schema> = ({ nodes }) => <div data-testid="board-lens">{nodes?.length ?? 0} on the board</div>;

describe("a home picture not drawn yet", () => {
  it("is marked waiting and holds the window's room, and nothing is drawn in it", () => {
    const context: PageContext<typeof schema> = {
      store: new Store({ schema, mutations: [], snapshot: { nodes: [{ id: "t1", kind: "task", label: "Pay the deposit" }] as never, edges: [] } }),
      views: registerDefaultViews(schema, createViews(schema)).register("task", { cardinality: "many", fidelity: "full" }, Board, { title: "The board" }),
    };
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(<PagesApp context={context} initialPath="/" />));
    const picture = host.querySelector<HTMLElement>('[data-testid="place-picture"]');
    expect(picture, "the picture's window is on the home").not.toBeNull();
    expect(picture!.hasAttribute("data-graview-waiting")).toBe(true);
    expect(host.querySelector('[data-testid="board-lens"]')).toBeNull();
    const sheets = [...document.querySelectorAll("style")].map((style) => style.textContent ?? "").join("\n");
    expect(sheets).toContain(".graview-home-picture[data-graview-waiting]{height:22rem}");
    act(() => root.unmount());
    host.remove();
  });

  it("never waits on a place's own page: its lens is drawn at once, where nothing has scrolled to it", () => {
    const context: PageContext<typeof schema> = {
      store: new Store({ schema, mutations: [], snapshot: { nodes: [{ id: "t1", kind: "task", label: "Pay the deposit" }] as never, edges: [] } }),
      views: registerDefaultViews(schema, createViews(schema)).register("task", { cardinality: "many", fidelity: "full" }, Board, { title: "The board" }),
    };
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(<PagesApp context={context} initialPath={placePath("the-board")} />));
    const lens = host.querySelector('[data-testid="place-lens"]');
    expect(lens, "the place's page draws its lens").not.toBeNull();
    expect(lens!.querySelector('[data-testid="board-lens"]')?.textContent).toBe("1 on the board");
    expect(host.querySelector("[data-graview-waiting]")).toBeNull();
    act(() => root.unmount());
    host.remove();
  });
});
