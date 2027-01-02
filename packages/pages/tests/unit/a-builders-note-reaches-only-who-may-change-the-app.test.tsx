// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import "@graview/core/serving";
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp, type PageContext } from "../../src/index.js";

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
});
