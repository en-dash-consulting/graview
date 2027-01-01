// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import "@graview/core/serving";
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal, type RequestAction, type RequestAsked } from "@graview/core";
import { answersRequests } from "@graview/core/rooms";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { MemoryRouter } from "react-router";
import type { PageContext } from "../../src/page-context.js";
import { createTalkDock } from "../../src/talk-door.js";
import { TalkPanel } from "../../src/talk-panel.js";

/*
 * A HOST LENDS THE OWNERS AN ACTION ON A REQUEST (Graview HQ
 * feature:f-talk-host-request-actions). `requestActions` on the routed
 * face's context (and `mount`'s, `<Embed>`'s) draws each action beside
 * where a request to the owners stands, to the app's owners and the host's
 * own seat alone — never a visitor, a person on a link or a member who is
 * no owner — and says what it answered in place.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const person = defineNode("person", { fields: z.object({ label: z.string() }), plural: "People", people: true } as never);
const app = defineApp({
  name: "household",
  schema: createSchema([task, person]),
  mutations: [],
  rooms: { household: { title: "Household" } },
  policy: { grants: [{ roles: ["keeper"], mutations: "*" }, { roles: "*", mutations: [] }] },
});
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam", roles: ["member"] };
const nora: Principal = { kind: "human", id: "p-nora", name: "Nora", roles: ["member", "keeper"] };
// The host's own seat, as a page draws it: reading the room to the owners takes a role that may (`mayReadToOwners`).
const hostSeat: Principal = { kind: "system", id: "host", name: "The host", roles: ["keeper"] };
const omarOnALink: Principal = { kind: "human", id: "p-omar", name: "Omar", roles: ["keeper"], linkVisitor: true };
const stranger: Principal = { kind: "visitor", id: "v-1", visitorKey: "v-1" };

function asked() {
  let clock = 0;
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    now: () => `2026-12-04T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [{ id: "t-van", kind: "task", label: "Book the van" }, { id: "p-sam", kind: "person", label: "Sam" }, { id: "p-nora", kind: "person", label: "Nora" }, { id: "p-omar", kind: "person", label: "Omar" }], edges: [] } as never,
    talk: { visitors: "limited" },
  });
  for (const who of [sam, omarOnALink, stranger]) store.apply({ name: "post-message", args: { room: "owners", intent: "request", body: `${who.name ?? "A visitor"} asks for a map` } }, { author: who });
  return store;
}

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
});
const settle = async () => {
  for (let tries = 0; tries < 30; tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
};
async function ownersRoom(store: Store<AnySchema>, principal: Principal, requestActions: readonly RequestAction[]): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  // The panel as the face docks it, opened from the bar: drawn here alone, beside no face.
  const dock = createTalkDock();
  dock.open();
  const context = { store, principal, requestActions } as PageContext<AnySchema>;
  await act(async () =>
    root!.render(
      <MemoryRouter initialEntries={["/tasks"]}>
        <TalkPanel context={context} dock={dock} />
      </MemoryRouter>,
    ),
  );
  await settle();
  await press(document.querySelector('[data-testid="talk-conversation"][data-room="owners"]'));
  return document.querySelector<HTMLElement>('[data-testid="talk-panel"]')!;
}
const press = async (el: Element | null) => {
  expect(el).not.toBeNull();
  await act(async () => (el as HTMLElement).click());
  await settle();
};
const sendToStaff = (answer: (request: RequestAsked) => Promise<{ said: string } | { refused: string }>): RequestAction => ({ id: "send-to-staff", label: "Send to support", run: answer });

describe("a host's action on a request to the owners", { timeout: 30_000 }, () => {
  it("is drawn beside the request for an owner and for the host's own seat", async () => {
    for (const who of [nora, hostSeat]) {
      const panel = await ownersRoom(asked(), who, [sendToStaff(async () => ({ said: "Sent." }))]);
      expect(panel.querySelectorAll('[data-testid="message"] [data-testid="request-action-send-to-staff"]').length).toBeGreaterThan(0);
      expect(panel.querySelector('[data-testid="request-action-send-to-staff"]')?.textContent).toBe("Send to support");
      await act(async () => root?.unmount());
      host?.remove();
    }
  }, 20_000);

  it("is never drawn for a member who is no owner, a person on a link with the owners' role, or a visitor", async () => {
    for (const who of [sam, omarOnALink, stranger]) {
      const panel = await ownersRoom(asked(), who, [sendToStaff(async () => ({ said: "Sent." }))]);
      // Each sees their own request in the room, and no action on it.
      expect(panel.querySelector('[data-testid="message"]')).not.toBeNull();
      expect(panel.querySelector('[data-testid="request-actions"]')).toBeNull();
      await act(async () => root?.unmount());
      host?.remove();
    }
  }, 20_000);

  it("is handed the request and says what it did in place", async () => {
    const handed: RequestAsked[] = [];
    const panel = await ownersRoom(asked(), nora, [sendToStaff(async (request) => (handed.push(request), { said: "Sent to support." }))]);
    const message = [...panel.querySelectorAll('[data-testid="message"]')].find((one) => one.querySelector('[data-testid="message-body"]')?.textContent === "Sam asks for a map")!;
    await press(message.querySelector('[data-testid="request-action-send-to-staff"]'));
    expect(handed).toHaveLength(1);
    expect(handed[0]).toMatchObject({ messageId: message.getAttribute("data-message-id"), said: "Sam asks for a map", askerName: "Sam", intent: "request", room: "owners" });
    const said = message.querySelector('[data-testid="request-action-said"]')!;
    expect(said.textContent).toBe("Sent to support.");
    expect(said.getAttribute("data-result")).toBe("said");
  });

  it("says why not where the host refused, or its action failed", async () => {
    for (const [action, words] of [
      [sendToStaff(async () => ({ refused: "Support is closed today." })), "Support is closed today."],
      [sendToStaff(async () => Promise.reject(new Error("Support could not be reached."))), "Support could not be reached."],
    ] as const) {
      const panel = await ownersRoom(asked(), nora, [action]);
      const message = panel.querySelector('[data-testid="message"]')!;
      await press(message.querySelector('[data-testid="request-action-send-to-staff"]'));
      const said = message.querySelector('[data-testid="request-action-said"]')!;
      expect(said.textContent).toBe(words);
      expect(said.getAttribute("data-result")).toBe("refused");
      await act(async () => root?.unmount());
      host?.remove();
    }
  }, 20_000);
});

describe("who answers the app's requests", { timeout: 30_000 }, () => {
  it("is the host's own seat and the owners who joined, as the request's status is", () => {
    expect(answersRequests(nora, app.policy)).toBe(true);
    expect(answersRequests(hostSeat, app.policy)).toBe(true);
    expect(answersRequests({ kind: "system", id: "host" }, app.policy)).toBe(true);
    expect(answersRequests(sam, app.policy)).toBe(false);
    expect(answersRequests(omarOnALink, app.policy)).toBe(false);
    expect(answersRequests(stranger, app.policy)).toBe(false);
    expect(answersRequests(undefined, app.policy)).toBe(false);
    // An agent acting for the host is not the host, and an agent holding the owners' role for a member who is no owner is no owner.
    expect(answersRequests({ kind: "system", onBehalfOf: sam }, app.policy)).toBe(false);
    expect(answersRequests({ kind: "agent", id: "a-1", roles: ["keeper"], onBehalfOf: sam }, app.policy)).toBe(false);
    expect(answersRequests({ kind: "agent", id: "a-2", roles: ["keeper"], onBehalfOf: nora }, app.policy)).toBe(true);
  });

  it("reads a store's policy as the app's own, the framework's grants set aside", () => {
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, talk: { visitors: "limited" } });
    expect(answersRequests(nora, store.policy)).toBe(true);
    expect(answersRequests(sam, store.policy)).toBe(false);
    // An app that names no policy: everybody who joined answers its requests, as the act lets them.
    const open = defineApp({ name: "open", schema: createSchema([task, person]), mutations: [] });
    const folded = new Store<AnySchema>({ schema: open.schema, mutations: open.mutations as never, talk: { visitors: "limited" } });
    expect(answersRequests(sam, folded.policy)).toBe(true);
    expect(answersRequests(stranger, folded.policy)).toBe(false);
  });
});
