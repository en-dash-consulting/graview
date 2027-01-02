// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import "@graview/core/serving";
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp, Repairs, type PageContext } from "../../src/index.js";
import { withheldToldTo } from "../../src/withheld-acts.js";

/*
 * A BUILDER'S NOTE REACHES ONLY WHO MAY CHANGE THE APP. An act no role can
 * take — "no declared act creates or changes it, so no role can" — is the
 * declaration's own gap: whoever may change the app is told of it on a
 * record's page, and a visitor, who could do nothing of it, is not.
 */

const vendor = defineNode("vendor", { fields: z.object({ label: z.string().min(1) }), plural: "Vendors" });
const app = defineApp({
  name: "wedding",
  schema: createSchema([vendor]),
  mutations: [],
  // Nobody is given the vendors' acts: the gap a builder is told of.
  policy: { grants: [{ roles: ["planner"], mutations: [] }] },
});
const owner: Principal = { kind: "human", id: "p-ana", name: "Ana", roles: ["planner"] };
const visitor: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };

const open = () =>
  new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    snapshot: { nodes: [{ id: "v-florist", kind: "vendor", label: "The florist" }], edges: [] } as never,
  });

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
});
async function draw(context: PageContext<AnySchema>, path: string): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<PagesApp context={context} initialPath={path} />));
  for (let tries = 0; tries < 30; tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
  return host;
}
const NOTE = /no role can/;

describe("a builder's note reaches only who may change the app", () => {
  it("the store marks an act no role can take as the declaration's own gap", () => {
    const verdict = open().permits({ name: "remove-vendor", args: { id: "v-florist" } } as never, visitor);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) {
      expect(verdict.refusal.message).toMatch(NOTE);
      expect(verdict.refusal.noRoleCan).toBe(true);
    }
  });

  it("a refusal where some role could act is no gap of the declaration's", () => {
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: { grants: [{ roles: ["planner"], mutations: "*" }] }, snapshot: { nodes: [{ id: "v-florist", kind: "vendor", label: "The florist" }], edges: [] } as never });
    const verdict = store.permits({ name: "remove-vendor", args: { id: "v-florist" } } as never, visitor);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.refusal.noRoleCan).toBeUndefined();
  });

  it("an owner the declaration lets change the app is told it too", async () => {
    // Every act to the planner but one: whoever is given every act changes the app, and a grant that excepts one does not.
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["planner"], mutations: [] }] }, snapshot: { nodes: [{ id: "v-florist", kind: "vendor", label: "The florist" }], edges: [] } as never });
    const judged = withheldToldTo({ store }, { kind: "human", id: "p-ana", roles: ["owner"] }, [{ refusal: { mutation: "remove-vendor", wouldNeed: [], message: "no role can", noRoleCan: true } }]);
    expect(judged.length).toBe(1);
    expect(withheldToldTo({ store }, { kind: "human", id: "p-bo", roles: ["planner"] }, judged)).toEqual([]);
    expect(withheldToldTo({ store, studio: <span /> }, visitor, judged)).toEqual([]);
  });

  it("a visitor's record page carries no declaration finding", async () => {
    const page = await draw({ store: open(), principal: visitor }, "/vendors/v-florist");
    expect(page.querySelector('[data-testid="record-actions"]')).toBeNull();
    expect(page.textContent).toContain("The florist");
    expect(page.textContent).not.toMatch(NOTE);
  });

  it("a member who may not change the app is not told it either", async () => {
    const page = await draw({ store: open(), principal: { kind: "human", id: "p-bo", roles: ["planner"] } }, "/vendors/v-florist");
    expect(page.textContent).toContain("The florist");
    expect(page.textContent).not.toMatch(NOTE);
  });

  it("an owner's record page still does", async () => {
    // The host hands whoever keeps the app the studio's door.
    const page = await draw({ store: open(), principal: owner, studio: <span data-testid="studio-door" /> }, "/vendors/v-florist");
    expect(page.querySelector('[data-testid="record-actions"]')?.textContent).toMatch(NOTE);
  });

  it("a problem's repair no role can take is said to no visitor, and a struck repair names a visitor no role", async () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const repair = { mutation: "remove-vendor", args: { id: "v-florist" }, label: "Remove the florist" };
    await act(async () => root!.render(<Repairs store={open()} repairs={[repair]} principal={visitor} />));
    expect(host.textContent).not.toMatch(NOTE);
    const kept = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: { grants: [{ roles: ["planner"], mutations: "*" }] }, snapshot: { nodes: [{ id: "v-florist", kind: "vendor", label: "The florist" }], edges: [] } as never });
    await act(async () => root!.render(<Repairs store={kept} repairs={[repair]} principal={visitor} />));
    expect(host.querySelector('[data-testid="withheld"]')?.getAttribute("data-withheld")).toBe("members");
    expect(host.textContent).not.toMatch(/planner/);
    await act(async () => root!.render(<Repairs store={kept} repairs={[repair]} principal={{ kind: "human", id: "p-bo", roles: [] }} />));
    expect(host.querySelector('[data-testid="withheld"]')?.getAttribute("data-withheld")).toBe("planner");
    expect(host.textContent).toMatch(/planner can/);
  });
});
