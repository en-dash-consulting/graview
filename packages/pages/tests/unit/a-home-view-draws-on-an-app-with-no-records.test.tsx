// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { declaredViews, fetchDeclaredLenses, fetchHomeView } from "@graview/primitives";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, describe, expect, it } from "vitest";
import { PagesApp } from "../../src/index.js";

/**
 * A HOME VIEW DRAWS ON AN APP WITH NO RECORDS (Graview HQ
 * feature:f-home-view-draws-on-an-empty-app).
 *
 * A view the host keeps of the home is applied and is the home's body
 * whether or not there are records: the view says its own empty state. The
 * way in on an empty app stays the blocks home's alone (a home of blocks
 * about records that do not exist yet is a page of dashes). The "Original"
 * link under a host's home view is for a seat that may change the app.
 */
const fixtures = resolve(import.meta.dirname, "../../../core/tests/document/fixtures");
// The tasks fixture opens on its board; here the app opens on its home.
const { pages: _opensOnTheBoard, ...tasks } = JSON.parse(readFileSync(resolve(fixtures, "tasks.gdd.json"), "utf8"));
const compiled = compileDocument(tasks, { today: () => "2026-10-06" });
if (!compiled.ok) throw new Error("tasks did not compile");
const app = compiled.app as GraviewApp<AnySchema>;
const OWNER: Principal = { kind: "human", id: "p1", roles: ["owner"] };
const VIEWER: Principal = { kind: "human", id: "p2", roles: ["viewer"] };
const EMPTY = { nodes: [], edges: [] };
const SEED = { nodes: [{ id: "t1", kind: "task", label: "Write the brief", status: "todo" }, { id: "p1", kind: "person", label: "Ada" }, { id: "p2", kind: "person", label: "Grace" }], edges: [] };

function FrontPage() {
  return <p data-testid="front-page">Our own front page.</p>;
}

beforeAll(() => Promise.all([fetchDeclaredLenses(), fetchHomeView()]));

async function rendered(principal: Principal, snapshot: unknown) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, snapshot: snapshot as never });
  const views = declaredViews(app);
  views.home?.(FrontPage as never, { name: "front" });
  await act(async () => root.render(<PagesApp context={{ store, views, principal }} initialPath="/" />));
  await act(async () => new Promise((done) => setTimeout(done, 30)));
  const done = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return { host, done };
}

describe("a home view the host keeps", () => {
  it("draws on an app with no records, in place of the way in", async () => {
    const { host, done } = await rendered(OWNER, EMPTY);
    expect(host.querySelector('[data-testid="home-view"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="front-page"]')?.textContent).toBe("Our own front page.");
    expect(host.textContent).not.toContain("Nothing here yet.");
    await done();
  });

  it("draws once there are records too", async () => {
    const { host, done } = await rendered(OWNER, SEED);
    expect(host.querySelector('[data-testid="front-page"]')).not.toBeNull();
    await done();
  });

  it("offers the original home to a seat that may change the app, and not to one that may not", async () => {
    const owner = await rendered(OWNER, SEED);
    expect(owner.host.querySelector('[data-testid="built-in-home"]')).not.toBeNull();
    await owner.done();
    const viewer = await rendered(VIEWER, SEED);
    expect(viewer.host.querySelector('[data-testid="front-page"]')).not.toBeNull();
    expect(viewer.host.querySelector('[data-testid="built-in-home"]')).toBeNull();
    await viewer.done();
  });
});
