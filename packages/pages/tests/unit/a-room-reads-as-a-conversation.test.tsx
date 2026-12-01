// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, imageField, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { continues, dayWords, initialsOf } from "../../src/chat-message.js";
import { PagesApp } from "../../src/index.js";

/*
 * A ROOM READS AS A CONVERSATION, NOT A FORM (Graview HQ
 * feature:f-room-page-looks-like-chat). A run of messages from one person
 * stands under one picture and name; a day is said once where it changes;
 * Reply, Edit and Remove wait behind a quiet "⋯" until asked; a mention of
 * the reader is marked as theirs; a person's own picture stands for them.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const person = defineNode("person", { fields: z.object({ label: z.string(), photo: imageField().optional() }), plural: "People", people: true } as never);
const app = defineApp({
  name: "household",
  schema: createSchema([task, person]),
  mutations: [],
  rooms: { household: { title: "Household", description: "Anything about the house." } },
});
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam" };
const nora: Principal = { kind: "human", id: "p-nora", name: "Nora Park" };

let now = "2026-11-30T10:00:00.000Z";
function open() {
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    now: () => now,
    snapshot: {
      nodes: [
        { id: "p-sam", kind: "person", label: "Sam", photo: { href: "/files/sam.jpg", name: "sam.jpg", type: "image/jpeg", bytes: 1200 } },
        { id: "p-nora", kind: "person", label: "Nora Park" },
      ] as never,
      edges: [],
    },
  });
}
const post = (store: Store<AnySchema>, who: Principal, at: string, body: string) => {
  now = at;
  store.apply({ name: "post-message", args: { room: "household", body } }, { author: who });
};

let root: Root | null = null;
let host: HTMLElement | null = null;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-30T12:00:00.000Z"));
});
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
  vi.useRealTimers();
  try {
    localStorage.clear();
  } catch {
    // nothing kept
  }
});
async function draw(store: Store<AnySchema>, who: Principal, ready: string): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<PagesApp context={{ store, principal: who }} initialPath="/~rooms/household" />));
  for (let tries = 0; tries < 100 && !host.querySelector(ready); tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
  expect(host.querySelector(ready)).not.toBeNull();
  return host;
}
const rows = (page: HTMLElement) =>
  [...page.querySelectorAll<HTMLElement>('[data-testid="thread"] > [data-testid="message"]')].map((one) => ({
    body: one.querySelector('[data-testid="message-body"]')?.textContent,
    first: one.hasAttribute("data-first"),
    author: one.querySelector('[data-testid="message-author"]')?.textContent ?? null,
  }));

describe("the words a conversation says", () => {
  it("says a day as Today, Yesterday, its weekday this week, and its date before", () => {
    expect(dayWords("2026-11-30", "2026-11-30")).toBe("Today");
    expect(dayWords("2026-11-29", "2026-11-30")).toBe("Yesterday");
    expect(dayWords("2026-11-26", "2026-11-30")).toBe("Thursday");
    expect(dayWords("2026-11-02", "2026-11-30")).toBe("Monday, Nov 2");
    expect(dayWords("2025-12-24", "2026-11-30")).toMatch(/Dec 24, 2025/);
  });

  it("gives a person their two letters", () => {
    expect(initialsOf("Nora Park")).toBe("NP");
    expect(initialsOf("Sam")).toBe("S");
    expect(initialsOf("  jo  van der berg ")).toBe("JB");
    expect(initialsOf("")).toBe("?");
  });

  it("reads one person's messages within five minutes, on one day, as one run", () => {
    const one = (author: string, at: string) => ({ id: at, kind: "message", room: "r", body: "x", author, at }) as never;
    expect(continues(one("a", "2026-11-30T10:00:00Z"), one("a", "2026-11-30T10:04:00Z"), false)).toBe(true);
    expect(continues(one("a", "2026-11-30T10:00:00Z"), one("a", "2026-11-30T10:06:00Z"), false)).toBe(false);
    expect(continues(one("a", "2026-11-30T10:00:00Z"), one("b", "2026-11-30T10:01:00Z"), false)).toBe(false);
    expect(continues(one("a", "2026-11-30T10:00:00Z"), one("a", "2026-11-30T10:01:00Z"), true)).toBe(false);
  });
});

describe("a room", () => {
  it("stands a run from one person under one name, starts another after a pause or another person, and says the day where it changes", async () => {
    const store = open();
    post(store, nora, "2026-11-29T09:00:00.000Z", "Bins go out tonight.");
    post(store, nora, "2026-11-30T08:00:00.000Z", "Plumber on Thursday.");
    post(store, nora, "2026-11-30T08:02:00.000Z", "Somebody has to be home.");
    post(store, nora, "2026-11-30T08:20:00.000Z", "Anyone?");
    post(store, sam, "2026-11-30T08:21:00.000Z", "I will.");
    const page = await draw(store, sam, '[data-testid="message"]');
    expect(rows(page)).toEqual([
      { body: "Bins go out tonight.", first: true, author: "Nora Park" },
      { body: "Plumber on Thursday.", first: true, author: "Nora Park" },
      { body: "Somebody has to be home.", first: false, author: null },
      { body: "Anyone?", first: true, author: "Nora Park" },
      { body: "I will.", first: true, author: "You" },
    ]);
    expect([...page.querySelectorAll('[data-testid="chat-day"]')].map((one) => one.textContent)).toEqual(["Yesterday", "Today"]);
    // A person's picture stands for them; without one, their letters on the app's tint.
    const avatars = [...page.querySelectorAll('[data-testid="message-avatar"]')];
    expect(avatars[0]!.textContent).toBe("NP");
    expect(avatars.at(-1)!.querySelector("img")?.getAttribute("src")).toBe("/files/sam.jpg");
    expect(avatars.at(-1)!.hasAttribute("data-mine")).toBe(true);
  });

  it("keeps Reply, Edit and Remove out of the words until the message's menu is asked for", async () => {
    const store = open();
    post(store, sam, "2026-11-30T08:00:00.000Z", "Who has the van keys?");
    const page = await draw(store, sam, '[data-testid="message"]');
    const message = page.querySelector<HTMLElement>('[data-testid="message"]')!;
    expect(message.hasAttribute("data-editable")).toBe(true);
    expect(page.querySelector('[data-testid="message-edit"], [data-testid="message-remove"], [data-testid="message-menu"]')).toBeNull();
    expect([...message.querySelectorAll("button")].map((one) => one.textContent?.trim())).toEqual(["", ""]);
    const more = message.querySelector<HTMLButtonElement>('[data-testid="message-more"]')!;
    expect(more.getAttribute("aria-label")).toMatch(/^More for your message from \d{1,2}:00/);
    expect(more.getAttribute("aria-haspopup")).toBe("menu");
    await act(async () => more.click());
    const menu = page.querySelector('[data-testid="message-menu"]')!;
    expect(menu.getAttribute("role")).toBe("menu");
    expect([...menu.querySelectorAll('[role="menuitem"]')].map((one) => one.textContent)).toEqual(expect.arrayContaining(["Reply", "Edit", "Remove"]));
    expect(more.getAttribute("aria-expanded")).toBe("true");
    await act(async () => void menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(page.querySelector('[data-testid="message-menu"]')).toBeNull();
  });

  it("marks a mention of the reader as theirs, and a mention of somebody else plainly", async () => {
    const store = open();
    post(store, nora, "2026-11-30T08:00:00.000Z", "@Sam can you take the van?");
    post(store, sam, "2026-11-30T08:10:00.000Z", "@Nora Park yes.");
    const page = await draw(store, sam, '[data-testid="mention"]');
    const [toMe, toNora] = [...page.querySelectorAll<HTMLElement>('[data-testid="message"]')];
    expect(toMe!.hasAttribute("data-mentions-me")).toBe(true);
    expect(toMe!.querySelector('[data-testid="mention"]')!.hasAttribute("data-me")).toBe(true);
    expect(toNora!.hasAttribute("data-mentions-me")).toBe(false);
    expect(toNora!.querySelector('[data-testid="mention"]')!.hasAttribute("data-me")).toBe(false);
  });

  it("is a log a screen reader hears grow, and its composer sends with Enter from one line, Send its icon", async () => {
    const store = open();
    const page = await draw(store, sam, '[data-testid="composer-field"]');
    const log = page.querySelector('[data-testid="chat-log"]')!;
    expect(log.getAttribute("role")).toBe("log");
    expect(log.getAttribute("aria-live")).toBe("polite");
    const field = page.querySelector<HTMLTextAreaElement>('[data-testid="composer-field"]')!;
    expect(field.rows).toBe(1);
    expect(page.querySelector('[data-testid="composer-send"]')!.getAttribute("aria-label")).toBe("Send");
    expect(page.querySelector('[data-testid="composer"] .gv-box')!.contains(page.querySelector('[data-testid="composer-send"]'))).toBe(true);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, "Who has the van keys?");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => void field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(page.querySelector('[data-testid="message-body"]')?.textContent).toBe("Who has the van keys?");
    expect(field.value).toBe("");
  });
});
