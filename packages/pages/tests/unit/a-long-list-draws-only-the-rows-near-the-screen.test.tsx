// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { bindSchema, createSchema, defineNode, nodeRef, Store, z } from "@graview/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PagesApp } from "../../src/index.js";
import { DRAWN_AT_ONCE } from "../../src/page-list.js";

/**
 * A LONG LIST DRAWS ONLY THE ROWS NEAR THE SCREEN (Graview HQ
 * feature:f-long-list-draws-near-the-screen).
 *
 * HQ's Briefs, three hundred long records, lagged: every row was drawn a
 * frame at a time and kept however far it was scrolled past. A long list
 * draws the rows within a screen of the window, and each other block of
 * rows as one empty item as tall as its rows, so the scroll is the whole
 * list's; as the window moves, so do the rows drawn. What reaches a row
 * still reaches every one: a key that goes past what is drawn draws its
 * row first, choosing all reads the list, finding in the page and
 * printing draw the whole list, and each row says its place in the whole.
 *
 * jsdom lays nothing out, so the page here is laid out by hand: each row
 * 40 pixels tall, each empty item as tall as it says, the list 200 pixels
 * down a window 768 tall.
 */
const task = defineNode("task", { fields: z.object({ label: z.string(), done: z.boolean().default(false) }), plural: "Tasks", label: (node: { label: string }) => node.label });
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const finish = defineMutation("finish", {
  title: "Mark it done",
  subject: { kinds: ["task"], arg: "taskId" },
  writes: ["done"],
  input: z.object({ taskId: nodeRef(["task"]) }),
  apply: (ctx, args) => ctx.patchNode(args.taskId, { done: true }),
});
const MANY = 600;
const add = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ id: z.string(), label: z.string() }),
  apply: (ctx, args) => ctx.addNode({ id: args.id, kind: "task", label: args.label, done: false } as never),
});
const store = (count = MANY) =>
  new Store({
    schema,
    mutations: [finish, add],
    snapshot: { nodes: Array.from({ length: count }, (_, at) => ({ id: `t${at}`, kind: "task", label: `Task ${String(at).padStart(4, "0")}`, done: false })) as never, edges: [] },
  });

/* THE PAGE, LAID OUT BY HAND: a row is 40 pixels, an empty item its own height, a heading 30, from 200 pixels down. */
const ROW = 40;
const LIST_TOP = 200;
let scrolled = 0;
const layoutOf = (list: Element) => {
  const boxes = new Map<Element, { top: number; height: number }>();
  let y = LIST_TOP;
  for (const element of list.querySelectorAll("li, h2")) {
    const height = element.hasAttribute("data-graview-far") ? Number.parseFloat((element as HTMLElement).style.height) || 0 : element.hasAttribute("data-graview-record") ? ROW : element.tagName === "H2" ? 30 : 0;
    boxes.set(element, { top: y, height });
    y += height;
  }
  return { boxes, height: y - LIST_TOP };
};
const boxOf = (element: Element): { top: number; height: number } | undefined => {
  const list = element.closest(".graview-list");
  if (!list) return undefined;
  const { boxes, height } = layoutOf(list);
  return element === list ? { top: LIST_TOP, height } : boxes.get(element);
};
const rect = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 800, width: 800, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
const real = { rect: Element.prototype.getBoundingClientRect, top: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetTop")!, height: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")! };

/* The frames are ours to give: each one asked for waits until the test says a frame has passed. */
let frames: FrameRequestCallback[] = [];
const raf = window.requestAnimationFrame;
beforeEach(() => {
  frames = [];
  scrolled = 0;
  window.requestAnimationFrame = (callback) => frames.push(callback);
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const at = boxOf(this);
    return at ? rect(at.top - scrolled, at.height) : rect(0, 0);
  };
  Object.defineProperty(HTMLElement.prototype, "offsetTop", { configurable: true, get(this: HTMLElement) { return boxOf(this)?.top ?? 0; } });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get(this: HTMLElement) { return boxOf(this)?.height ?? 0; } });
});
afterEach(() => {
  window.requestAnimationFrame = raf;
  Element.prototype.getBoundingClientRect = real.rect;
  Object.defineProperty(HTMLElement.prototype, "offsetTop", real.top);
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", real.height);
});
const aFrame = () =>
  act(async () => {
    const now = frames;
    frames = [];
    for (const callback of now) callback(performance.now());
    await new Promise<void>((done) => setTimeout(done, 5));
  });
const someFrames = async (count = 8) => {
  for (let at = 0; at < count; at++) await aFrame();
};
/** Scroll the window to `y` and let the frames after it pass. */
const scrollTo = async (y: number) => {
  scrolled = y;
  await act(async () => {
    window.dispatchEvent(new Event("scroll"));
  });
  await someFrames();
};

async function open(path: string, held = store()) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={{ store: held }} initialPath={path} />));
  await act(async () => new Promise<void>((done) => setTimeout(done, 20)));
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
}

const rows = (host: HTMLElement) => host.querySelectorAll("[data-graview-record]").length;
const drawn = (host: HTMLElement, id: string) => host.querySelector(`[data-graview-record="${id}"]`) !== null;
const list = (host: HTMLElement) => host.querySelector<HTMLElement>(".graview-list")!;
/** A screen (768) and a screen either side, in rows of 40, and a block of rows at each end. */
const NEAR_MOST = Math.ceil((3 * 768) / ROW) + 2 * 16;
const keyOn = (element: Element, key: string, more: KeyboardEventInit = {}) =>
  act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more }));
  });

/* A minute each: a loaded runner's shard takes several seconds to draw six hundred rows in jsdom. */
describe("a long list", { timeout: 60_000 }, () => {
  it("draws only the rows near the window, and the scroll stays the whole list's", async () => {
    const { host, unmount } = await open("/tasks?sort=");
    await someFrames();
    expect(host.querySelector("[data-graview-page-title]")?.textContent).toMatch(/Tasks/);
    expect(rows(host)).toBeGreaterThan(0);
    expect(rows(host)).toBeLessThanOrEqual(NEAR_MOST);
    expect(drawn(host, "t0")).toBe(true);
    // The rows not drawn hold their height: the list is as tall as every row.
    expect(list(host).getBoundingClientRect().height).toBe(MANY * ROW);
    // Nothing says it is busy: the page is drawn.
    expect(list(host).hasAttribute("aria-busy")).toBe(false);
    await unmount();
  });

  it("draws the rows the window has moved to, and lets go of the ones it left", async () => {
    const { host, unmount } = await open("/tasks?sort=");
    await someFrames();
    await scrollTo(300 * ROW);
    expect(drawn(host, "t300")).toBe(true);
    expect(drawn(host, "t0")).toBe(false);
    expect(rows(host)).toBeLessThanOrEqual(NEAR_MOST);
    expect(list(host).getBoundingClientRect().height).toBe(MANY * ROW);
    await scrollTo(MANY * ROW);
    expect(drawn(host, `t${MANY - 1}`)).toBe(true);
    expect(rows(host)).toBeLessThanOrEqual(NEAR_MOST);
    await unmount();
  });

  it("draws no more rows however long the list grows", async () => {
    const { host, unmount } = await open("/tasks?sort=", store(MANY * 4));
    await someFrames();
    expect(rows(host)).toBeLessThanOrEqual(NEAR_MOST);
    await scrollTo(1200 * ROW);
    expect(drawn(host, "t1200")).toBe(true);
    expect(rows(host)).toBeLessThanOrEqual(NEAR_MOST);
    await unmount();
  });

  it("says each row's place in the whole list", async () => {
    const { host, unmount } = await open("/tasks?sort=");
    await scrollTo(300 * ROW);
    const row = host.querySelector('[data-graview-record="t300"]')!;
    expect(row.getAttribute("aria-posinset")).toBe("301");
    expect(row.getAttribute("aria-setsize")).toBe(String(MANY));
    await unmount();
  });

  it("draws near the window when the records arrive after the page", async () => {
    const held = store(0);
    const { host, unmount } = await open("/tasks?sort=", held);
    expect(rows(host)).toBe(0);
    await act(async () => {
      held.applyAll(Array.from({ length: MANY }, (_, at) => ({ name: "add-task", args: { id: `n${at}`, label: `New ${String(at).padStart(4, "0")}` } })));
    });
    await someFrames();
    expect(rows(host)).toBeGreaterThan(0);
    expect(rows(host)).toBeLessThanOrEqual(NEAR_MOST);
    await unmount();
  });

  it("draws a short list whole at once", async () => {
    const { host, unmount } = await open("/tasks?sort=", store(DRAWN_AT_ONCE));
    expect(rows(host)).toBe(DRAWN_AT_ONCE);
    expect(host.querySelector("[data-graview-far]")).toBeNull();
    await unmount();
  });

  it("keeps the row the keyboard is on, and its neighbors, drawn when the window moves away", async () => {
    const { host, unmount } = await open("/tasks?sort=");
    await someFrames();
    const first = host.querySelector<HTMLInputElement>('[data-graview-choose-box="t0"]')!;
    await act(async () => first.focus());
    await scrollTo(400 * ROW);
    expect(drawn(host, "t0")).toBe(true);
    // The next block, where an arrow or Tab goes next.
    expect(drawn(host, "t16")).toBe(true);
    expect(drawn(host, "t200")).toBe(false);
    await unmount();
  });

  it("draws the last row before End goes to it", async () => {
    const { host, unmount } = await open("/tasks?sort=");
    await someFrames();
    expect(drawn(host, `t${MANY - 1}`)).toBe(false);
    const first = host.querySelector<HTMLInputElement>('[data-graview-choose-box="t0"]')!;
    await act(async () => first.focus());
    await keyOn(first, "End");
    expect(document.activeElement?.getAttribute("data-graview-choose-box")).toBe(`t${MANY - 1}`);
    await unmount();
  });

  it("draws the next row before an arrow goes past the rows drawn", async () => {
    const { host, unmount } = await open("/tasks?sort=");
    await someFrames();
    const first = host.querySelector<HTMLInputElement>('[data-graview-choose-box="t0"]')!;
    await act(async () => first.focus());
    await keyOn(first, "End");
    const last = host.querySelector<HTMLInputElement>(`[data-graview-choose-box="t${MANY - 1}"]`)!;
    await keyOn(last, "Home");
    // Back at the first, the arrows walk on past every row the window drew.
    for (let at = 1; at < 100; at++) await keyOn(document.activeElement!, "ArrowDown");
    expect(document.activeElement?.getAttribute("data-graview-choose-box")).toBe("t99");
    await unmount();
  });

  it("chooses every record with Cmd-A, and the rows drawn after come chosen", async () => {
    const { host, unmount } = await open("/tasks?sort=");
    await someFrames();
    const first = host.querySelector<HTMLInputElement>('[data-graview-choose-box="t0"]')!;
    await act(async () => first.focus());
    await keyOn(first, "a", { metaKey: true });
    expect(list(host).getAttribute("aria-label")).toBe(`Tasks, ${MANY} chosen`);
    await scrollTo(MANY * ROW);
    expect(host.querySelector<HTMLInputElement>(`[data-graview-choose-box="t${MANY - 1}"]`)?.checked).toBe(true);
    await unmount();
  });

  it("chooses a range with Shift past what is drawn", async () => {
    const { host, unmount } = await open("/tasks?sort=");
    await someFrames();
    const first = host.querySelector<HTMLInputElement>('[data-graview-choose-box="t0"]')!;
    await act(async () => first.click());
    await act(async () => first.focus());
    await keyOn(first, "End", { shiftKey: true });
    expect(list(host).getAttribute("aria-label")).toBe(`Tasks, ${MANY} chosen`);
    expect(host.querySelector<HTMLInputElement>(`[data-graview-choose-box="t${MANY - 1}"]`)?.checked).toBe(true);
    await unmount();
  });

  it("draws every row for finding in the page, and near the window again after a press", async () => {
    const { host, unmount } = await open("/tasks?sort=");
    await someFrames();
    await keyOn(document.body, "f", { ctrlKey: true });
    expect(rows(host)).toBe(MANY);
    await act(async () => {
      document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    await someFrames();
    expect(rows(host)).toBeLessThanOrEqual(NEAR_MOST);
    await unmount();
  });

  it("draws every row to be printed, and near the window again once printed", async () => {
    const { host, unmount } = await open("/tasks?sort=");
    await someFrames();
    await act(async () => {
      window.dispatchEvent(new Event("beforeprint"));
    });
    expect(rows(host)).toBe(MANY);
    await act(async () => {
      window.dispatchEvent(new Event("afterprint"));
    });
    await someFrames();
    expect(rows(host)).toBeLessThanOrEqual(NEAR_MOST);
    await unmount();
  });
});
