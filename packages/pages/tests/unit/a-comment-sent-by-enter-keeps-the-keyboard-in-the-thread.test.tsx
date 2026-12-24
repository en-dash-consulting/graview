// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp } from "../../src/index.js";

/*
 * A COMMENT SENT BY ENTER KEEPS THE KEYBOARD IN THE THREAD (Graview HQ
 * feature:f-thread-composer-keeps-the-keyboard). Seen in the `rooms`
 * harness: Enter in "Comment on Book the van" left the keyboard on the
 * page's body. Whatever the send redraws around the field — the thread's
 * first message, the page the record is drawn on — the keyboard is in the
 * field on every frame after, ready for the next comment. The browser's
 * half is `scripts/verify-rooms.mjs`'s `aCommentSentByEnterKeepsTheKeyboard`.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const person = defineNode("person", { fields: z.object({ label: z.string() }), plural: "People", people: true } as never);
const app = defineApp({
  name: "household",
  schema: createSchema([task, person]),
  mutations: [],
  rooms: { "task-talk": { title: "Comments", about: "task" } },
});
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam" };

function open() {
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    now: () => "2026-12-23T10:00:00.000Z",
    snapshot: {
      nodes: [
        { id: "t-van", kind: "task", label: "Book the van" },
        { id: "p-sam", kind: "person", label: "Sam" },
      ] as never,
      edges: [],
    },
  });
}

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
});
async function draw(store: Store<AnySchema>): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<PagesApp context={{ store, principal: sam }} initialPath="/tasks/t-van" />));
  const ready = '[data-testid="record-thread"] [data-testid="composer-field"]';
  for (let tries = 0; tries < 100 && !host.querySelector(ready); tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
  expect(host.querySelector(ready)).not.toBeNull();
  return host;
}
const frame = () => act(async () => new Promise<void>((done) => requestAnimationFrame(() => done())));
/** Where the keyboard is on each of the next frames, as whether it is in the record's thread. */
async function framesAfter(thread: Element, count: number): Promise<boolean[]> {
  const seen: boolean[] = [];
  for (let n = 0; n < count; n++) {
    await frame();
    seen.push(thread.contains(document.activeElement));
  }
  return seen;
}
async function sendByEnter(field: HTMLTextAreaElement, words: string) {
  field.focus();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, words);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => void field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
}

describe("a comment sent by Enter keeps the keyboard in the thread", () => {
  it("keeps it in the field on every frame after the thread's first comment", async () => {
    const page = await draw(open());
    const thread = page.querySelector('[data-testid="record-thread"]')!;
    const field = thread.querySelector<HTMLTextAreaElement>('[data-testid="composer-field"]')!;
    await sendByEnter(field, "Booked for Saturday.");
    expect(thread.querySelector('[data-testid="message-body"]')?.textContent).toBe("Booked for Saturday.");
    expect(await framesAfter(thread, 12)).toEqual(Array(12).fill(true));
    expect(document.activeElement).toBe(thread.querySelector('[data-testid="composer-field"]'));
  });

  it("takes it back to the field when something the send redrew let it fall to the page's body", async () => {
    const store = open();
    const page = await draw(store);
    const thread = page.querySelector('[data-testid="record-thread"]')!;
    const field = thread.querySelector<HTMLTextAreaElement>('[data-testid="composer-field"]')!;
    // A part of the page drawn anew by the change, taking the keyboard with it as it goes.
    store.subscribe(() => queueMicrotask(() => (document.activeElement as HTMLElement | null)?.blur()));
    await sendByEnter(field, "Then the deposit.");
    expect(thread.querySelector('[data-testid="message-body"]')?.textContent).toBe("Then the deposit.");
    expect(await framesAfter(thread, 12)).toEqual(Array(12).fill(true));
  });

  it("leaves it where a press moved it next", async () => {
    const page = await draw(open());
    const thread = page.querySelector('[data-testid="record-thread"]')!;
    const field = thread.querySelector<HTMLTextAreaElement>('[data-testid="composer-field"]')!;
    const elsewhere = document.createElement("button");
    host!.append(elsewhere);
    await sendByEnter(field, "Booked.");
    elsewhere.focus();
    await framesAfter(thread, 6);
    expect(document.activeElement).toBe(elsewhere);
    // And a press on nothing that can hold the keyboard leaves it on nothing: the person chose that.
    field.focus();
    await sendByEnter(field, "Again.");
    document.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    field.blur();
    await framesAfter(thread, 6);
    expect(document.activeElement).toBe(document.body);
  });
});
