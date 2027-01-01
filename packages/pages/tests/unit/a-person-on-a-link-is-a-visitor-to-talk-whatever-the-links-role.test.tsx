// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import "@graview/core/serving";
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp } from "../../src/index.js";

/*
 * A PERSON ON A LINK IS A VISITOR TO TALK, WHATEVER THE LINK'S ROLE (Graview
 * HQ feature:f-talk-link-visitor-kept-out-of-owners-room). On the room page
 * and in the Talk panel, somebody on a link who has not joined the app
 * (`Principal.linkVisitor`) is shown their own requests to the owners and the
 * owners' answers in them, as a visitor is, even where the link gives them
 * the owners' role. A member holding that role is shown every conversation.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const person = defineNode("person", { fields: z.object({ label: z.string() }), plural: "People", people: true } as never);
const app = defineApp({
  name: "household",
  schema: createSchema([task, person]),
  mutations: [],
  rooms: { household: { title: "Household" } },
  // Keepers may do everything: the app's owners, who answer what is said to them.
  policy: { grants: [{ roles: ["keeper"], mutations: "*" }, { roles: "*", mutations: [] }] },
});
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam", roles: ["member"] };
const nora: Principal = { kind: "human", id: "p-nora", name: "Nora", roles: ["member", "keeper"] };
const omar: Principal = { kind: "human", id: "p-omar", name: "Omar", roles: ["keeper"], linkVisitor: true };
const omarJoined: Principal = { kind: "human", id: "p-omar", name: "Omar", roles: ["keeper"] };

function talked() {
  let clock = 0;
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    now: () => `2026-12-03T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [{ id: "t-van", kind: "task", label: "Book the van" }, { id: "p-sam", kind: "person", label: "Sam" }, { id: "p-nora", kind: "person", label: "Nora" }, { id: "p-omar", kind: "person", label: "Omar" }], edges: [] } as never,
    talk: { visitors: "limited" },
  });
  const post = (who: Principal, args: Record<string, unknown>) => store.apply({ name: "post-message", args: { room: "owners", intent: "request", ...args } }, { author: who });
  const said = () => store.graph.nodesOfKind("message" as never) as unknown as readonly { readonly id: string; readonly body: string }[];
  post(sam, { body: "Sam asks for a van field" });
  post(nora, { body: "Nora answers Sam", replyTo: said().find((one) => one.body === "Sam asks for a van field")!.id });
  post(omar, { body: "Omar asks for a map" });
  post(nora, { body: "Nora answers Omar", replyTo: said().find((one) => one.body === "Omar asks for a map")!.id });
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
  for (let tries = 0; tries < 40; tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
};
async function draw(store: Store<AnySchema>, path: string, principal: Principal): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<PagesApp context={{ store, principal }} initialPath={path} />));
  await settle();
  return host;
}
const press = async (el: Element | null) => {
  expect(el).not.toBeNull();
  await act(async () => (el as HTMLElement).click());
  await settle();
};
/** Each thread drawn: the message it began with, and how many replies it says it has. */
const bodiesIn = (within: ParentNode) => [...within.querySelectorAll('[data-testid="thread"]')].map((one) => `${one.querySelector('[data-testid="message-body"]')?.textContent} (${one.getAttribute("data-replies")})`);

/** The store as a host hands a page the whole graph: every seat is served all of it, and the page alone keeps to who may read what. */
function whole(store: Store<AnySchema>): Store<AnySchema> {
  const handed: Store<AnySchema> = new Proxy(store, {
    get(target, key) {
      if (key === "seenBy") return () => handed;
      const value = Reflect.get(target, key, target) as unknown;
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
  return handed;
}

for (const [handed, given] of [["served the seat's view", (store: Store<AnySchema>) => store], ["handed the whole graph", whole]] as const) {
  describe(`the room to the owners' page, ${handed}`, () => {
    it("shows a person on a link with the owners' role only their own requests and the answers in them", async () => {
      const page = await draw(given(talked()), "/~rooms/owners", omar);
      expect(bodiesIn(page)).toEqual(["Omar asks for a map (1)"]);
    }, 20_000);

    it("shows a member with the same role every conversation", async () => {
      const page = await draw(given(talked()), "/~rooms/owners", omarJoined);
      expect(bodiesIn(page)).toEqual(["Sam asks for a van field (1)", "Omar asks for a map (1)"]);
    }, 20_000);
  });

  describe(`the Talk panel, ${handed}`, () => {
    it("shows a person on a link with the owners' role only their own requests and the answers in them", async () => {
      const face = await draw(given(talked()), "/tasks", omar);
      await press(face.querySelector('[data-testid="talk-open"]'));
      await press(document.querySelector('[data-testid="talk-conversation"][data-key="owners"]'));
      expect(bodiesIn(document.querySelector('[data-testid="talk-panel"]')!)).toEqual(["Omar asks for a map (1)"]);
    }, 20_000);
  });

  describe(`a record's page, ${handed}`, () => {
    it("lists a request to the owners that named it for a member with the owners' role, and not for a person on a link with it", async () => {
      const store = talked();
      store.apply({ name: "post-message", args: { room: "owners", intent: "request", body: "Sam asks: @Book the van needs a plate" } }, { author: sam });
      const conversations = (face: HTMLElement) => [...face.querySelectorAll('[data-testid="touched-by"]')].map((one) => one.getAttribute("data-conversation") ?? "");
      expect(conversations(await draw(given(store), "/tasks/t-van", omarJoined)).some((one) => one.startsWith("owners"))).toBe(true);
      await act(async () => root?.unmount());
      host?.remove();
      expect(conversations(await draw(given(store), "/tasks/t-van", omar)).some((one) => one.startsWith("owners"))).toBe(false);
    }, 20_000);
  });
}
