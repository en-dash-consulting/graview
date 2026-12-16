// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocumentWithoutCheck } from "@graview/core/document";
import { describe, expect, it, vi } from "vitest";
import { mountGuestView } from "../../src/host/frame.js";
import type { Arrival } from "../../src/host/links.js";
import { createGuestHost } from "../../src/host/session.js";
import { GUEST_PROTOCOL, navigateRequest, type HostHello } from "../../src/protocol.js";

/**
 * A FRAME VIEW'S NAVIGATE LANDS ON NO LIST ITS SEAT'S ROLES KEEP FROM IT
 * (Graview HQ feature:f-kind-list-roles-last-doors). A worker view's links
 * were judged by the lists the seat is drawn; a frame view's `navigate` was
 * judged by the guest session, which had no views to judge by, so a
 * viewer's "tasks" landed on the owners' list. Handed the views, the
 * session sends a viewer nowhere, saying so, and an owner to the list; the
 * viewer's own task, and the people's list, still go. A frame view mounted
 * on a page is handed the views by its host, and judged by it.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../core/tests/document/fixtures/tasks.gdd.json"), "utf8"));
const compiled = compileDocumentWithoutCheck({ ...tasks, views: { ...tasks.views, items: [...(tasks.views?.items ?? []), { id: "tasks", of: "task", draws: "list", roles: ["owner"] }] } });
if (!compiled.ok) throw new Error("tasks did not compile");
const app = compiled.app as GraviewApp<AnySchema>;
const store = new Store<AnySchema>({
  schema: app.schema,
  mutations: app.mutations ?? [],
  ...(app.policy ? { policy: app.policy } : {}),
  snapshot: { nodes: [{ id: "t1", kind: "task", label: "Write the brief", status: "todo", createdBy: "p2" }, { id: "p2", kind: "person", label: "Grace" }], edges: [{ id: "e1", kind: "assigned-to", from: "t1", to: "p2" }] } as never,
});
const OWNER: Principal = { kind: "human", id: "p1", roles: ["owner"] };
const VIEWER: Principal = { kind: "human", id: "p2", roles: ["viewer"] };

/** Where each navigate went, and what was said of those that went nowhere. */
async function navigated(principal: Principal, ...to: Parameters<typeof navigateRequest>[0][]) {
  const arrived: Arrival[] = [];
  const lost: string[] = [];
  const host = createGuestHost({ store, principal, view: "home", nonce: "n", send: () => {}, placesShown: () => [], items: () => app.viewItems, onArrive: (one) => arrived.push(one), onLost: (said) => lost.push(said) });
  for (const one of to) host.receive({ nonce: "n", ...navigateRequest(one) });
  for (let turn = 0; turn < 50 && arrived.length + lost.length < to.length; turn++) await new Promise((done) => setTimeout(done, 5));
  return { arrived, lost };
}

describe("a frame view's navigate to a kind's list said for a role", () => {
  it("goes nowhere for a seat outside the roles, and says so", async () => {
    const { arrived, lost } = await navigated(VIEWER, { place: "tasks" }, { place: "task", where: { status: "todo" } });
    expect(arrived).toEqual([]);
    expect(lost).toHaveLength(2);
  });

  it("still takes that seat to its own task and to a list said for nobody", async () => {
    const { arrived } = await navigated(VIEWER, { record: "t1" }, { place: "people" });
    expect(arrived).toEqual([{ record: "t1" }, { list: "person" }]);
  });

  it("takes a seat in the roles to the list", async () => {
    expect((await navigated(OWNER, { place: "tasks" })).arrived).toEqual([{ list: "task" }]);
  });
});

describe("a frame view mounted with the app's views", () => {
  it("sends a seat outside the list's roles nowhere, and a seat in them to the list", async () => {
    const went = async (principal: Principal) => {
      const element = document.createElement("div");
      document.body.appendChild(element);
      const arrived: Arrival[] = [];
      const lost: string[] = [];
      const frame = mountGuestView(element, { url: "https://cards.example/card.html", view: "home", store, principal, items: () => app.viewItems, onArrive: (one) => arrived.push(one), onLost: (said) => lost.push(said) });
      const posted = vi.spyOn(frame.iframe.contentWindow!, "postMessage");
      window.dispatchEvent(new MessageEvent("message", { data: { graview: "guest-ready", protocol: GUEST_PROTOCOL }, origin: "null", source: frame.iframe.contentWindow }));
      const [hello, , [port]] = posted.mock.calls[0]! as unknown as [HostHello, string, MessagePort[]];
      port!.postMessage({ nonce: hello.nonce, ...navigateRequest({ place: "tasks" }) });
      await vi.waitFor(() => expect(arrived.length + lost.length).toBe(1));
      port!.close();
      frame.dispose();
      element.remove();
      return { arrived, lost };
    };
    const viewer = await went(VIEWER);
    expect(viewer.arrived).toEqual([]);
    expect(viewer.lost).toHaveLength(1);
    expect((await went(OWNER)).arrived).toEqual([{ list: "task" }]);
  });
});
