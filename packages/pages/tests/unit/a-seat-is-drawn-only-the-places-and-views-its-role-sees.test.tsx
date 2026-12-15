// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { declaredViews, fetchDeclaredLenses } from "@graview/primitives";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, describe, expect, it } from "vitest";
import { PagesApp } from "../../src/index.js";
import { renderPlace, renderSite } from "../../src/static.js";
import { theOneFaceHasCome, thePageIn } from "./on-the-one-face.js";

/**
 * A SEAT IS DRAWN ONLY THE PLACES AND VIEWS ITS ROLE SEES (Graview HQ
 * feature:f-places-and-views-by-role).
 *
 * The tasks app's board is the team's: `"roles": ["owner"]`. Its welcome
 * is the clients': `["viewer", "visitor"]`. On the pages face a viewer is
 * not drawn the board, is not offered it in the bar, the gallery or
 * anywhere on the page, and the board's address lands as an address the
 * app does not have; the owner is drawn the board and offered no welcome.
 * The static page holds the same.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../core/tests/document/fixtures/tasks.gdd.json"), "utf8"));
const compiled = compileDocument(
  {
    ...tasks,
    pages: {},
    views: {
      ...tasks.views,
      items: [
        { ...tasks.views.items[0], roles: ["owner"] },
        { id: "the-welcome", title: "The welcome", of: "task", draws: "blocks", options: { blocks: [{ headline: "Welcome, client" }] }, roles: ["viewer", "visitor"] },
      ],
    },
  },
  { today: () => "2026-10-06" },
);
if (!compiled.ok) throw new Error("tasks with roles did not compile");
const app = compiled.app as GraviewApp<AnySchema>;

const OWNER: Principal = { kind: "human", id: "p1", roles: ["owner"] };
const VIEWER: Principal = { kind: "human", id: "p2", roles: ["viewer"] };
const seed = {
  nodes: [
    { id: "t1", kind: "task", label: "Write the brief", status: "todo" },
    { id: "p1", kind: "person", label: "Ada" },
    { id: "p2", kind: "person", label: "Grace" },
  ],
  edges: [{ id: "e1", kind: "assigned-to", from: "t1", to: "p2" }],
};
const storeOf = () => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), snapshot: seed as never });

beforeAll(() => fetchDeclaredLenses());

async function drawn(principal: Principal, path: string) {
  const frame = document.createElement("div");
  document.body.appendChild(frame);
  const root = createRoot(frame);
  await act(async () => root.render(<PagesApp context={{ store: storeOf(), views: declaredViews(app), principal }} initialPath={path} />));
  await act(async () => new Promise((done) => setTimeout(done, 20)));
  await theOneFaceHasCome(frame);
  const text = frame.textContent ?? "";
  const page = thePageIn(frame) as HTMLElement;
  const links = [...frame.querySelectorAll("a[href]")].map((one) => one.getAttribute("href") ?? "");
  const out = { text, page, links, board: page.querySelector("[data-graview-column]") !== null };
  await act(async () => root.unmount());
  frame.remove();
  return out;
}

describe("a seat on the pages face", () => {
  it("in the role is drawn the place and offered it, and is offered none said for other roles", async () => {
    const home = await drawn(OWNER, "/");
    expect(home.text).toContain("The board");
    expect(home.links).toContain("/places/the-board");
    expect(home.text).not.toContain("The welcome");
    expect(home.links).not.toContain("/places/the-welcome");
    const board = await drawn(OWNER, "/places/the-board");
    expect(board.board).toBe(true);
  });

  it("outside the role is not drawn the place, not offered it, and told nothing of it", async () => {
    const home = await drawn(VIEWER, "/");
    expect(home.text).not.toContain("The board");
    expect(home.links).not.toContain("/places/the-board");
    expect(home.text).toContain("The welcome");
    const board = await drawn(VIEWER, "/places/the-board");
    expect(board.board).toBe(false);
    expect(board.text).not.toContain("The board");
  });
});

describe("a seat on the static page", () => {
  it("is written only the places its role sees", () => {
    const owner = renderSite(storeOf(), app, { viewer: OWNER, today: "2026-10-06" });
    const viewer = renderSite(storeOf(), app, { viewer: VIEWER, today: "2026-10-06" });
    expect(owner.pages.map((page) => page.address)).toContain("/places/the-board");
    expect(owner.html).not.toContain("Welcome, client");
    expect(viewer.pages.map((page) => page.address)).not.toContain("/places/the-board");
    expect(viewer.html).not.toContain("The board");
    expect(viewer.html).toContain("Welcome, client");
    expect(renderPlace(storeOf(), app, "the-board", { viewer: VIEWER }).found).toBe(false);
    expect(renderPlace(storeOf(), app, "the-board", { viewer: OWNER }).found).toBe(true);
  });
});
