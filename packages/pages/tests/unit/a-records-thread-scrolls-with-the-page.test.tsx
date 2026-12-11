// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp } from "../../src/index.js";

/*
 * A RECORD'S THREAD SCROLLS WITH THE PAGE (Graview HQ
 * feature:f-record-thread-scrolls-with-the-page). The comments drawn at the
 * foot of a page are part of the page: they grow with what is said, and a
 * wheel over them scrolls the page. Only a log that fills a box of its own
 * (a room's page, the Talk panel) scrolls inside itself. The browser's half,
 * the wheel over the thread moving the page, is `scripts/verify-rooms.mjs`'s
 * `aRecordsThreadScrollsWithThePage`.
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

let clock = 0;
function open() {
  clock = 0;
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    now: () => `2026-11-26T10:${String(Math.floor(clock / 60)).padStart(2, "0")}:${String(clock++ % 60).padStart(2, "0")}.000Z`,
    snapshot: {
      nodes: [
        { id: "t-van", kind: "task", label: "Book the van" },
        { id: "p-sam", kind: "person", label: "Sam" },
      ] as never,
      edges: [],
    },
  });
  for (let n = 1; n <= 30; n++) {
    store.apply({ name: "post-message", args: { room: "task-talk", about: "t-van", body: `Box ${n}` } }, { author: sam });
    store.apply({ name: "post-message", args: { room: "household", body: `Line ${n}` } }, { author: sam });
  }
  return store;
}

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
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

describe("a record's thread scrolls with the page", () => {
  it("draws the comments under a record in the page's flow, with no scroll box or height cap of their own", async () => {
    const page = await draw(open(), "/tasks/t-van", '[data-testid="record-thread"] [data-testid="chat-log"] [data-testid="thread"]');
    const log = page.querySelector<HTMLElement>('[data-testid="record-thread"] [data-testid="chat-log"]')!;
    expect(log.querySelectorAll('[data-testid="thread"]')).toHaveLength(30);
    expect(log.style.maxHeight).toBe("");
    const look = getComputedStyle(log);
    expect(look.overflowY).not.toMatch(/auto|scroll|hidden/);
    expect(look.overscrollBehavior ?? "").not.toBe("contain");
  });

  it("keeps a room's page, which fills its box, scrolling inside itself", async () => {
    const page = await draw(open(), "/~rooms/household", '[data-testid="room-page"] [data-testid="chat-log"] [data-testid="thread"]');
    const log = page.querySelector<HTMLElement>('[data-testid="room-page"] [data-testid="chat-log"]')!;
    expect(log.hasAttribute("data-fill")).toBe(true);
    expect(getComputedStyle(log).overflowY).toBe("auto");
  });
});
