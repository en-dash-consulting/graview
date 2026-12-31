// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import "@graview/core/serving";
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp } from "../../src/index.js";
import { readsSharedTalk } from "../../src/asker-of-reader.js";
import { talkCountsOf } from "../../src/talk-door.js";

/*
 * A CONVERSATION SHARED WITH THE APP'S EDITORS IS READ BY ITS MEMBERS WHO
 * HOLD AN EDITOR ROLE (Graview HQ
 * feature:f-ai-conversation-shared-with-editors-is-members-only). On the
 * list of conversations, under a record's page and in the counts on a
 * list, somebody on a link who has not joined the app
 * (`Principal.linkVisitor`) is not shown it, whatever role the link gives
 * them; a member holding that role is, and so is whoever asked it.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const person = defineNode("person", { fields: z.object({ label: z.string() }), plural: "People", people: true } as never);
const app = defineApp({
  name: "household",
  schema: createSchema([task, person]),
  mutations: [],
  // Keepers may do everything: the app's editors, whom a conversation is shared with.
  policy: { grants: [{ roles: ["keeper"], mutations: "*" }, { roles: "*", mutations: [] }] },
});
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam", roles: ["keeper"] };
const otto: Principal = { kind: "human", id: "p-otto", name: "Otto", roles: ["keeper"], linkVisitor: true };
const ottoJoined: Principal = { kind: "human", id: "p-otto", name: "Otto", roles: ["keeper"] };

function shared(with_: "editors" | "everyone" = "editors") {
  let clock = 0;
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    now: () => `2026-12-04T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [{ id: "t-van", kind: "task", label: "Book the van" }, { id: "p-sam", kind: "person", label: "Sam" }, { id: "p-otto", kind: "person", label: "Otto" }], edges: [] } as never,
  });
  store.apply({ name: "keep-ai-turn", args: { room: "~asks", about: "t-van", ask: "When is the van booked?", answer: "It is not booked yet.", door: "menu" } }, { author: { kind: "agent", id: "ai", name: "Helper", onBehalfOf: sam } });
  const opener = (store.graph.nodesOfKind("message" as never) as unknown as readonly { readonly id: string; readonly replyTo?: string }[]).find((one) => one.replyTo === undefined)!;
  store.apply({ name: "share-conversation", args: { id: opener.id, with: with_ } }, { author: sam });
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
  await act(async () => root?.unmount());
  host?.remove();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<PagesApp context={{ store, principal }} initialPath={path} />));
  await settle();
  return host;
}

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

const rows = (page: HTMLElement) => [...page.querySelectorAll('[data-testid="conversation"]')].map((one) => one.getAttribute("data-room"));
const thread = (page: HTMLElement) => page.querySelector('[data-testid="record-thread"][data-room="~asks"]');

for (const [handed, given] of [["served the seat's view", (store: Store<AnySchema>) => store], ["handed the whole graph", whole]] as const) {
  describe(`a conversation shared with the app's editors, ${handed}`, () => {
    it("is in the conversations of a member with an editor role and of whoever asked it, and not of a person on a link with that role", async () => {
      expect(rows(await draw(given(shared()), "/~conversations", ottoJoined))).toEqual(["~asks"]);
      expect(rows(await draw(given(shared()), "/~conversations", sam))).toEqual(["~asks"]);
      expect(rows(await draw(given(shared()), "/~conversations", otto))).toEqual([]);
    }, 20_000);

    it("is under its record's page for a member with an editor role, and not for a person on a link with it", async () => {
      expect(thread(await draw(given(shared()), "/tasks/t-van", ottoJoined))?.textContent).toContain("When is the van booked?");
      const page = await draw(given(shared()), "/tasks/t-van", otto);
      expect(thread(page)).toBeNull();
      expect(page.textContent).not.toContain("When is the van booked?");
    }, 20_000);

    it("is counted on its record for a member with an editor role, and not for a person on a link with it", () => {
      expect(talkCountsOf(given(shared()), ottoJoined.roles, ottoJoined.id, ottoJoined).get("t-van")).toBe(2);
      expect(talkCountsOf(given(shared()), otto.roles, otto.id, otto).get("t-van")).toBeUndefined();
    });
  });
}

describe("a conversation shared with everybody", () => {
  it("is shown to a person on a link as before", async () => {
    expect(rows(await draw(whole(shared("everyone")), "/~conversations", otto))).toEqual(["~asks"]);
    expect(talkCountsOf(whole(shared("everyone")), otto.roles, otto.id, otto).get("t-van")).toBe(2);
  }, 20_000);
});

describe("whom a page shows a shared conversation", () => {
  it("is everybody for one shared with everybody, and a reader who joined the app for one shared with the editors", () => {
    expect(readsSharedTalk("everyone", otto)).toBe(true);
    expect(readsSharedTalk("editors", ottoJoined)).toBe(true);
    expect(readsSharedTalk("editors", otto)).toBe(false);
    expect(readsSharedTalk("editors", { kind: "agent", id: "claude", roles: ["keeper"], onBehalfOf: otto })).toBe(false);
    expect(readsSharedTalk("editors", { kind: "visitor", id: "visitor", roles: ["keeper"] })).toBe(false);
    expect(readsSharedTalk(undefined, ottoJoined)).toBe(false);
  });
});
