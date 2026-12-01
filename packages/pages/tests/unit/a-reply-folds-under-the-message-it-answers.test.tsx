// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp } from "../../src/index.js";

/*
 * A REPLY FOLDS UNDER THE MESSAGE IT ANSWERS, AND THE WORDS ARE PLAIN
 * (Graview HQ feature:f-chat-threads-and-plain-words,
 * feature:f-conversations-in-the-graph). A record's thread asks for "a
 * comment", a room's composer is "Message Household"; replies are "2
 * replies" under their message, opened in place, and Reply answers the
 * thread; every conversation is one list, newest first.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const person = defineNode("person", { fields: z.object({ label: z.string() }), plural: "People", people: true } as never);
const app = defineApp({
  name: "household",
  schema: createSchema([task, person]),
  mutations: [],
  rooms: {
    household: { title: "Household" },
    "task-talk": { title: "Comments", about: "task" },
  },
});
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam" };
const nora: Principal = { kind: "human", id: "p-nora", name: "Nora" };

let clock = 0;
function open() {
  clock = 0;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    now: () => `2026-11-26T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: {
      nodes: [
        { id: "t-van", kind: "task", label: "Book the van" },
        { id: "p-sam", kind: "person", label: "Sam" },
        { id: "p-nora", kind: "person", label: "Nora" },
      ] as never,
      edges: [],
    },
  });
}
const post = (store: Store<AnySchema>, who: Principal, args: Record<string, unknown>): string => {
  const messages = () => store.graph.nodesOfKind("message" as never) as unknown as readonly { readonly id: string }[];
  const before = new Set(messages().map((one) => one.id));
  store.apply({ name: "post-message", args }, { author: who });
  return messages().find((one) => !before.has(one.id))!.id;
};

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
  try {
    localStorage.clear();
  } catch {
    // nothing kept
  }
});
async function draw(store: Store<AnySchema>, path: string, ready: string): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<PagesApp context={{ store, principal: sam }} initialPath={path} />));
  for (let tries = 0; tries < 100 && !host.querySelector(ready); tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
  expect(host.querySelector(ready)).not.toBeNull();
  return host;
}
const typeInto = async (field: HTMLTextAreaElement, text: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => void field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
};

describe("a record's thread", () => {
  it("asks for a comment in plain words, with no label on the page and one for whoever cannot see it", async () => {
    const page = await draw(open(), "/tasks/t-van", '[data-testid="record-thread"] [data-testid="composer-field"]');
    const thread = page.querySelector('[data-testid="record-thread"]')!;
    const field = thread.querySelector<HTMLTextAreaElement>('[data-testid="composer-field"]')!;
    expect(field.placeholder).toBe("Write a comment…");
    expect(field.getAttribute("aria-label")).toBe("Comment on Book the van");
    expect(thread.querySelector("label")).toBeNull();
    expect(thread.textContent).not.toMatch(/Write about|Talk about it|Nothing said here yet/);
    expect(thread.querySelector('[data-testid="chat-empty"]')?.textContent).toBe("No comments yet.");
    expect(thread.querySelector('[data-testid="composer-hint"]')?.textContent).toBe("Enter to send · @ to mention");
    expect(thread.querySelector("h2")?.textContent).toBe("Comments");
  });

  it("folds replies under the message they answer, a reply to a reply under the same message, and says how many are new", async () => {
    const store = open();
    const first = post(store, nora, { room: "task-talk", about: "t-van", body: "Saturday works for the van." });
    const answer = post(store, nora, { room: "task-talk", about: "t-van", body: "Or Sunday.", replyTo: first });
    post(store, nora, { room: "task-talk", about: "t-van", body: "Sunday after ten.", replyTo: answer });
    const page = await draw(store, "/tasks/t-van", '[data-testid="thread-toggle"]');
    const threads = page.querySelectorAll('[data-testid="record-thread"] [data-testid="thread"]');
    expect(threads).toHaveLength(1);
    const toggle = page.querySelector<HTMLButtonElement>('[data-testid="thread-toggle"]')!;
    expect(toggle.textContent).toBe("2 replies · 2 new");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(page.querySelectorAll('[data-testid="message"][data-reply]')).toHaveLength(0);
    await act(async () => toggle.click());
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect([...page.querySelectorAll('[data-testid="message"][data-reply] [data-testid="message-body"]')].map((one) => one.textContent)).toEqual(["Or Sunday.", "Sunday after ten."]);
  });

  it("replies from Reply, into the thread the message is in, and the reply composer has the keyboard", async () => {
    const store = open();
    const first = post(store, nora, { room: "task-talk", about: "t-van", body: "Saturday works for the van." });
    const page = await draw(store, "/tasks/t-van", '[data-testid="message-reply"]');
    await act(async () => page.querySelector<HTMLButtonElement>(`[data-message-id="${first}"] [data-testid="message-reply"]`)!.click());
    const field = page.querySelector<HTMLTextAreaElement>('[data-testid="reply-composer"] [data-testid="composer-field"]')!;
    expect(document.activeElement).toBe(field);
    expect(field.getAttribute("aria-label")).toBe("Reply to Nora");
    await typeInto(field, "I can drive.");
    const reply = (store.graph.nodesOfKind("message" as never) as unknown as { body: string; replyTo?: string; author: string }[]).find((one) => one.body === "I can drive.");
    expect(reply).toMatchObject({ replyTo: first, author: "p-sam" });
    expect(page.querySelector('[data-testid="thread-toggle"]')?.textContent).toBe("Hide replies");
  });
});

describe("a room", () => {
  it("asks for a message to the room by its name, and says plainly when nothing is said", async () => {
    const page = await draw(open(), "/~rooms/household", '[data-testid="room-page"] [data-testid="composer-field"]');
    const field = page.querySelector<HTMLTextAreaElement>('[data-testid="room-page"] [data-testid="composer-field"]')!;
    expect(field.placeholder).toBe("Message Household");
    expect(page.querySelector('[data-testid="chat-empty"]')?.textContent).toBe("No messages yet. Say the first thing in Household.");
  });
});

describe("the conversations", () => {
  it("are one list of every room and record thread this reader may see, newest first, with what is new", async () => {
    const store = open();
    post(store, nora, { room: "household", body: "Bins go out tonight." });
    post(store, nora, { room: "task-talk", about: "t-van", body: "Saturday works." });
    const page = await draw(store, "/~conversations", '[data-testid="conversation"]');
    const rows = [...page.querySelectorAll('[data-testid="conversation"]')];
    expect(rows.map((one) => one.getAttribute("data-key"))).toEqual(["task-talk@t-van", "household"]);
    expect(rows[0]!.textContent).toContain("Book the van");
    expect(rows[0]!.textContent).toContain("Comments · Nora: Saturday works.");
    expect(rows[0]!.getAttribute("data-unread")).toBe("1");
    expect(rows[0]!.getAttribute("href")).toMatch(/\/tasks\/t-van$/);
    expect(rows[1]!.getAttribute("href")).toMatch(/\/~rooms\/household$/);
  });
});

describe("a conversation with the AI", () => {
  const keep = (store: Store<AnySchema>, who: Principal, ask: string) =>
    store.apply({ name: "keep-ai-turn", args: { room: "~asks", about: "t-van", ask, answer: "It is not booked yet.", door: "menu" } }, { author: { kind: "agent", id: "ai", name: "Helper", onBehalfOf: who } });

  it("is in its asker's conversations by the framework's title, and nobody else's", async () => {
    const store = open();
    keep(store, sam, "When is the van booked?");
    keep(store, nora, "Who drives the van?");
    const page = await draw(store, "/~conversations", '[data-testid="conversation"]');
    const rows = [...page.querySelectorAll('[data-testid="conversation"]')];
    expect(rows.map((one) => one.getAttribute("data-room"))).toEqual(["~asks"]);
    expect(rows[0]!.textContent).toContain("Questions to the AI · ");
    expect(rows[0]!.textContent).toContain("Helper: It is not booked yet.");
    expect(page.textContent).not.toContain("Who drives the van?");
  });

  it("is under its record's page for its asker alone, titled in plain words", async () => {
    const store = open();
    keep(store, nora, "Who drives the van?");
    keep(store, sam, "When is the van booked?");
    const page = await draw(store, "/tasks/t-van", '[data-testid="record-thread"][data-room="~asks"]');
    const thread = page.querySelector('[data-testid="record-thread"][data-room="~asks"]')!;
    expect(thread.querySelector("h2")?.textContent).toBe("Questions to the AI · 2");
    expect(thread.textContent).toContain("When is the van booked?");
    expect(thread.textContent).not.toContain("Who drives the van?");
  });
});
