// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { aKeyboardIsUp } from "../../src/chat.js";
import { PagesApp } from "../../src/index.js";

/*
 * A KEYBOARD PUT AWAY AFTER A SEND STAYS AWAY (Graview HQ
 * feature:f-composer-keeper-ends-on-put-away). For a few seconds after a
 * send the composer puts a keyboard fallen to the page's body back in the
 * field (`a-comment-sent-by-enter-keeps-the-keyboard-in-the-thread`). A
 * phone's Done or a swipe down lets the field go too, with the keyboard
 * up, and put back it rose again against the person's hand. The browser's
 * half is `scripts/verify-rooms.mjs`'s `aKeyboardPutAwayAfterASendStaysAway`.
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
    now: () => "2027-01-01T10:00:00.000Z",
    snapshot: {
      nodes: [
        { id: "t-van", kind: "task", label: "Book the van" },
        { id: "p-sam", kind: "person", label: "Sam" },
      ] as never,
      edges: [],
    },
  });
}

/* A phone's keyboard, as WebKit brings it: what is seen shrinks by its height, the window does not. */
const KEYBOARD = 313;
let keyboardUp = 0;
function lendAVisualViewport() {
  Object.defineProperty(window, "visualViewport", { configurable: true, value: { get height() { return (document.documentElement.clientHeight || window.innerHeight) - keyboardUp; }, scale: 1, addEventListener() {}, removeEventListener() {} } });
}

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
  keyboardUp = 0;
  delete (window as { visualViewport?: unknown }).visualViewport;
});
async function draw(): Promise<{ thread: Element; field: HTMLTextAreaElement }> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(<PagesApp context={{ store: open(), principal: sam }} initialPath="/tasks/t-van" />));
  const ready = '[data-testid="record-thread"] [data-testid="composer-field"]';
  for (let tries = 0; tries < 100 && !host.querySelector(ready); tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
  const thread = host.querySelector('[data-testid="record-thread"]')!;
  return { thread, field: thread.querySelector<HTMLTextAreaElement>('[data-testid="composer-field"]')! };
}
const frames = async (count: number) => {
  for (let n = 0; n < count; n++) await act(async () => new Promise<void>((done) => requestAnimationFrame(() => done())));
};
async function sendByEnter(field: HTMLTextAreaElement, words: string) {
  field.focus();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, words);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => void field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
}

describe("a keyboard put away after a send stays away", () => {
  it("reads a phone's keyboard as up where what is seen is shorter than the window by a keyboard, a zoom not counted", () => {
    expect(aKeyboardIsUp({ tall: 844, visualViewport: { height: 531, scale: 1 } })).toBe(true);
    expect(aKeyboardIsUp({ tall: 844, visualViewport: { height: 844, scale: 1 } })).toBe(false);
    expect(aKeyboardIsUp({ tall: 900, visualViewport: { height: 885, scale: 1 } })).toBe(false);
    expect(aKeyboardIsUp({ tall: 844, visualViewport: { height: 422, scale: 2 } })).toBe(false);
    expect(aKeyboardIsUp({ tall: 844, visualViewport: { height: 265, scale: 2 } })).toBe(true);
    expect(aKeyboardIsUp({ tall: 844, visualViewport: null, navigator: { virtualKeyboard: { boundingRect: { height: 280 } } } })).toBe(true);
    expect(aKeyboardIsUp({ tall: 844 })).toBe(false);
  });

  it("leaves the field let go with a phone's keyboard up, as Done or a swipe down does", async () => {
    lendAVisualViewport();
    const { thread, field } = await draw();
    keyboardUp = KEYBOARD;
    await sendByEnter(field, "Booked for Saturday.");
    expect(thread.querySelector('[data-testid="message-body"]')?.textContent).toBe("Booked for Saturday.");
    await frames(3);
    expect(document.activeElement).toBe(field);
    // Done: the field let go, and the keyboard going down after it.
    field.blur();
    keyboardUp = 0;
    await frames(8);
    expect(document.activeElement).toBe(document.body);
  });

  it("stops keeping it once the keyboard went down with the field still holding it, as a phone's back gesture does", async () => {
    lendAVisualViewport();
    const { field } = await draw();
    keyboardUp = KEYBOARD;
    await sendByEnter(field, "Then the deposit.");
    await frames(3);
    keyboardUp = 0;
    await frames(2);
    // Whatever lets it fall after, it is not brought back.
    field.blur();
    await frames(8);
    expect(document.activeElement).toBe(document.body);
  });

  it("stops keeping it at Escape", async () => {
    const { field } = await draw();
    await sendByEnter(field, "Keys on Sunday.");
    await frames(2);
    await act(async () => void field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
    field.blur();
    await frames(8);
    expect(document.activeElement).toBe(document.body);
  });

  it("still puts back a keyboard fallen with no keyboard up, as on a desk", async () => {
    lendAVisualViewport();
    const { thread, field } = await draw();
    await sendByEnter(field, "Booked.");
    await frames(2);
    field.blur();
    await frames(4);
    expect(document.activeElement).toBe(thread.querySelector('[data-testid="composer-field"]'));
  });
});
