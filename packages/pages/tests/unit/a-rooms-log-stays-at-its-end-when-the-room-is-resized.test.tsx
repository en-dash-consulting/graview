// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp } from "../../src/index.js";

/*
 * A ROOM'S LOG STAYS AT ITS END WHEN THE ROOM IS RESIZED (Graview HQ
 * feature:f-room-keyboard-jump-on-phone). The room fits itself to the
 * screen after its log first draws, and shrinks above a phone's keyboard.
 * A browser says a scroll when the log's height changes under it, and the
 * log read that as the reader scrolling back: it stopped following the
 * newest, and the last messages stood hidden below the box. A scroll that
 * comes with a new height and leaves the scroll where it was keeps a log at
 * its end at its end; one the reader makes still lets go.
 */
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const app = defineApp({ name: "household", schema: createSchema([task]), mutations: [], rooms: { household: { title: "Household" } } });
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam" };

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
});

/** The log with a height and a scroll of its own, as a browser lays it out. */
function laidOut(log: HTMLElement, scrollHeight: number) {
  let height = 0;
  let top = 0;
  Object.defineProperty(log, "scrollHeight", { configurable: true, get: () => scrollHeight });
  Object.defineProperty(log, "clientHeight", { configurable: true, get: () => height });
  Object.defineProperty(log, "scrollTop", { configurable: true, get: () => top, set: (to: number) => void (top = Math.max(0, Math.min(to, scrollHeight - height))) });
  const scroll = (to: { height?: number; top?: number }) => {
    if (to.height !== undefined) height = to.height;
    if (to.top !== undefined) top = to.top;
    log.dispatchEvent(new Event("scroll"));
  };
  return { scroll, end: () => scrollHeight - top - height };
}

describe("a room's log when the room is resized", () => {
  it("stays at its end when its height changes, and lets go when the reader scrolls back", async () => {
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, snapshot: { nodes: [], edges: [] } });
    for (let n = 0; n < 12; n++) store.apply({ name: "post-message", args: { room: "household", body: `Message ${n}` } }, { author: sam });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root!.render(<PagesApp context={{ store, principal: sam }} initialPath="/~rooms/household" />));
    for (let tries = 0; tries < 100 && !host.querySelector('[data-testid="chat-log"] [data-testid="message"]'); tries++) await act(async () => new Promise((done) => setTimeout(done, 20)));
    const log = host.querySelector<HTMLElement>('[data-testid="chat-log"]')!;
    const page = laidOut(log, 903);
    // At its end, 677 tall.
    page.scroll({ height: 677, top: 903 - 677 });
    expect(page.end()).toBe(0);
    // The room fitted (or a keyboard came up): 535 tall, the scroll where it was.
    page.scroll({ height: 535 });
    expect(page.end()).toBe(0);
    // The reader scrolls back as the height changes too: their scroll is theirs, never taken back to the end.
    page.scroll({ height: 500, top: 300 });
    expect(page.end()).toBe(903 - 300 - 500);
    page.scroll({ height: 535 });
    expect(page.end()).toBe(903 - 300 - 535);
    // At the end again, then scrolled back at the same height: it waits where they left it.
    page.scroll({ top: 903 - 535 });
    expect(page.end()).toBe(0);
    page.scroll({ top: 100 });
    expect(page.end()).toBe(903 - 100 - 535);
    page.scroll({ height: 600 });
    expect(page.end()).toBe(903 - 100 - 600);
  });
});
