// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, Store } from "@graview/core";
import { createViews, type ViewComponent } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp, type PageContext } from "../../src/index.js";

/*
 * THE ONE FACE CARRIES THE HOST'S ROWS (Graview HQ feature:f-pages-app-host-actions). Seedbed's "Start
 * empty" and "Load the example garden" were host actions only the Scene's own face drew, in its person menu;
 * the one face at `/` took none, so the garden it opens on had no way to empty it. `PagesApp` takes
 * `menu` and draws its rows in the one menu, each in its section (Graview HQ feature:f-one-menu-top-right).
 */
const plot = defineNode("plot", { fields: z.object({ label: z.string() }), plural: "Plots" });
const schema = createSchema([plot]);
const Shelf: ViewComponent<typeof schema> = ({ nodes }) => <div>{nodes?.length ?? 0}</div>;

async function menu(given?: PageContext<typeof schema>["menu"]) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const context = {
    store: new Store({ schema, mutations: [], snapshot: { nodes: [{ id: "p1", kind: "plot", label: "North bed" }] as never, edges: [] } }),
    views: createViews(schema).register("plot", { cardinality: "many", fidelity: "full" }, Shelf),
    ...(given ? { menu: given } : {}),
  } as PageContext<typeof schema>;
  await act(async () => root.render(<PagesApp context={context} initialPath="/" />));
  await act(async () => host.querySelector<HTMLElement>('[data-testid="app-menu-open"]')!.click());
  // The menu's rows are drawn by a part fetched on first open: wait for it, as a person does.
  for (let tries = 0; tries < 100 && !document.querySelector('[data-testid="profile-who"], [data-testid="profile-signed-out"]'); tries += 1) {
    await act(async () => new Promise((done) => setTimeout(done, 20)));
  }
  await act(async () => new Promise((done) => setTimeout(done, 50)));
  const rows = () => [...document.querySelectorAll<HTMLElement>('[data-testid="app-menu-row"]')];
  const done = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return { rows, done };
}

describe("the one face's one menu", () => {
  it("draws each of the host's rows under This app, and a press is told to the host", async () => {
    const pressed: string[] = [];
    const { rows, done } = await menu({
      app: {
        rows: [
          { label: "Start empty", onSelect: () => pressed.push("empty") },
          { label: "Load the example garden", onSelect: () => pressed.push("example") },
        ],
      },
    });
    expect(rows().map((row) => row.textContent?.trim())).toEqual(["Start empty", "Load the example garden"]);
    expect(rows().every((row) => row.closest("[data-menu-section]")?.getAttribute("data-menu-section") === "app")).toBe(true);
    await act(async () => rows()[0]!.click());
    expect(pressed).toEqual(["empty"]);
    await done();
  });

  it("draws none where the host gave none", async () => {
    const { rows, done } = await menu();
    expect(rows()).toEqual([]);
    await done();
  });
});
