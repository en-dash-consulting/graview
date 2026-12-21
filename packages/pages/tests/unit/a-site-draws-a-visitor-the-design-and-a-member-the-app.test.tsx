// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { bindSchema, createSchema, defineApp, defineNode, nodeRef, Store, type Principal } from "@graview/core";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createPageRegistry, PagesApp, type PageComponent, type PageContext } from "../../src/index.js";
import { visitorContext } from "../../src/site-face.js";

/**
 * Graview HQ feature:f-site-starter-and-site-mode. A site's visitor is drawn
 * the design alone: no bar, no Find, no way back, no trail, and nothing that
 * is a member's (the seat, the studio). A member is drawn the app as it
 * always was, bar and all, over the same store.
 */
const item = defineNode("item", { fields: z.object({ label: z.string() }), plural: "Items" });
const schema = createSchema([item]);
const { defineMutation } = bindSchema(schema);
const rename = defineMutation("rename-item", {
  title: "Rename",
  subject: { kinds: ["item"], arg: "id" },
  writes: ["label"],
  input: z.object({ id: nodeRef(["item"]), label: z.string().min(1) }),
  describe: (args) => `Rename to "${args.label}"`,
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label });
  },
});
type S = typeof schema;
const site = defineApp({ name: "Harbor Homes", schema, mutations: [rename], pages: { site: { desk: "/desk", mark: true } } });
const plain = defineApp({ name: "Harbor Homes", schema, mutations: [rename] });

const owner: Principal = { kind: "human", id: "owner", roles: ["owner"] };
const visitor: Principal = { kind: "visitor", id: "visitor", roles: ["visitor"] };

const fresh = () => new Store({ schema, mutations: [rename], invariants: [], snapshot: { nodes: [{ id: "i1", kind: "item", label: "The harbor house" }] as never, edges: [] } });

let unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of unmounts) await unmount();
  unmounts = [];
  document.body.innerHTML = "";
});

async function face(store: Store<S>, principal: Principal, options: { app?: typeof site; path?: string; registry?: ReturnType<typeof createPageRegistry<S, PageComponent<S>>>; seat?: boolean } = {}) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const context: PageContext<S> = { store, principal, app: (options.app ?? site) as never, ...(options.seat ? { seat: () => <div data-testid="the-seat" />, studio: <div data-testid="the-studio" /> } : {}) };
  await act(async () => root.render(<PagesApp context={context} {...(options.registry ? { registry: options.registry } : {})} initialPath={options.path ?? "/"} />));
  unmounts.push(() => act(async () => root.unmount()));
  return host;
}

const bar = (host: Element) => host.querySelector('[data-testid="app-bar"]');
const finds = (host: Element) => host.querySelectorAll('input[type="search"]');
const trail = (host: Element) => host.querySelector('[data-testid="page-trail"]');
const undo = (host: Element) => host.querySelector('[data-testid="page-undo"]');

describe("a site's visitor", () => {
  it("is drawn no bar, no Find, no way back and no trail", async () => {
    for (const path of ["/"]) {
      const store = fresh();
      const host = await face(store, visitor, { path });
      // A change somebody could take back, which a member is offered and a visitor is not.
      await act(async () => void store.apply({ name: "rename-item", args: { id: "i1", label: "The harbor house, renovated" } }, { author: visitor }));
      // The way back is fetched with the first change (FR-152).
      await act(async () => vi.dynamicImportSettled());
      expect(bar(host)).toBeNull();
      expect(finds(host)).toHaveLength(0);
      expect(trail(host)).toBeNull();
      expect(undo(host)).toBeNull();
      expect(host.querySelector('main[data-graview-site="visitor"]')).not.toBeNull();
      expect(host.textContent).toContain("The harbor house, renovated");
    }
  });

  it("is routed the home and the app's own routes alone: a record's page, the problems, Find's page and the rooms land home", async () => {
    const Own = () => <p data-testid="own-route">Our open house</p>;
    const registry = createPageRegistry<S, PageComponent<S>>(schema).route("/open-house", Own);
    for (const path of ["/items/i1", "/items", "/problems", "/search", "/places", "/~rooms", "/~jobs/today"]) {
      const host = await face(fresh(), visitor, { path, registry });
      // The home is drawn, and nothing of the page the address names.
      expect(host.querySelector('[data-testid="gallery"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="record-actions"], [data-testid="records"], [data-testid="problems-count"], [data-testid="search-heading"], [data-testid="places"], [data-testid="job-page"]')).toBeNull();
      expect(trail(host)).toBeNull();
      expect(host.querySelector('main[data-graview-site="visitor"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="own-route"]')).toBeNull();
    }
    const own = await face(fresh(), visitor, { path: "/open-house", registry });
    expect(own.querySelector('[data-testid="own-route"]')).not.toBeNull();
  });

  it("is handed none of what a host puts on one context for everybody: the AI, the people, who is here, exports", () => {
    const store = fresh();
    const everybody = { store, principal: visitor, app: site, ai: {}, people: [], presence: {}, onExport: () => {}, files: {}, seat: () => null, studio: null, subscriptions: {} } as unknown as PageContext<S>;
    const handed = visitorContext(everybody);
    expect(Object.keys(handed).sort()).toEqual(["app", "principal", "quickAsk", "sceneUnderPages", "store"]);
  });

  it("is drawn the one small mark linking to the desk, and none of a member's seat or studio", async () => {
    const host = await face(fresh(), visitor, { seat: true });
    const mark = host.querySelector<HTMLAnchorElement>("[data-graview-site-mark]");
    expect(mark?.getAttribute("href")).toBe("/desk");
    expect(host.querySelector('[data-testid="the-seat"]')).toBeNull();
    expect(host.querySelector('[data-testid="the-studio"]')).toBeNull();
  });

  it("keeps the design's own shell, which owns the window", async () => {
    const Shell = ({ children }: { context: PageContext<S>; children: ReactNode }) => <div data-testid="the-design"><main>{children}</main></div>;
    const host = await face(fresh(), visitor, { registry: createPageRegistry<S, PageComponent<S>>(schema).surface("shell", Shell) });
    expect(host.querySelector('[data-testid="the-design"]')).not.toBeNull();
    expect(bar(host)).toBeNull();
    expect(finds(host)).toHaveLength(0);
  });
});

describe("a site's member", () => {
  it("keeps the bar, Find, the trail and the way back", async () => {
    const store = fresh();
    const host = await face(store, owner, { path: "/items/i1" });
    await act(async () => void store.apply({ name: "rename-item", args: { id: "i1", label: "The harbor house, renovated" } }, { author: owner }));
    await act(async () => vi.dynamicImportSettled());
    expect(bar(host)).not.toBeNull();
    expect(finds(host).length).toBeGreaterThan(0);
    expect(trail(host)).not.toBeNull();
    expect(undo(host)).not.toBeNull();
    expect(host.querySelector("[data-graview-site-mark]")).toBeNull();
  });
});

describe("an app that declares no site", () => {
  it("draws a visitor the app's face as it always did", async () => {
    const host = await face(fresh(), visitor, { app: plain as never });
    expect(bar(host)).not.toBeNull();
  });
});
