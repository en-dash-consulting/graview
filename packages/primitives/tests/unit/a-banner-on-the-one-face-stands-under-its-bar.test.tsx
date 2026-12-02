// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createNoticeBoard, fetchNotices, Notices } from "../../src/frame.js";
import { placeAtTheTop } from "../../src/pages.js";

beforeAll(() => fetchNotices());

/**
 * A BANNER ON THE ONE FACE STANDS UNDER ITS BAR (Graview HQ
 * feature:f-banner-notices-under-bar).
 *
 * On the one face the bar is fixed at the window's top — under a host's
 * strip where the host keeps one (feature:f-host-top-inset) — over a page in
 * the window's flow, so the picture a banner is placed over starts at the
 * window's top, under the bar. Placed at that picture's top, Graview
 * Cloud's offline and held banners covered the bar and its places. A banner
 * stands under the bar's foot; on a face with no such bar it stands where
 * it always did. The browser harness (`pnpm verify embed-one-face`) holds
 * it at 390 and 1280; this holds where it is put, with the boxes a browser
 * would report.
 */
type Rect = { left: number; top: number; width: number; height: number };
const boxes = new Map<Element, Rect>();
const original = HTMLElement.prototype.getBoundingClientRect;

function rectOf(element: Element): DOMRect {
  const set = boxes.get(element) ?? (element.getAttribute("data-testid") === "notices-banners" ? { left: 0, top: 0, width: 480, height: 44 } : { left: 0, top: 0, width: 0, height: 0 });
  return { ...set, x: set.left, y: set.top, right: set.left + set.width, bottom: set.top + set.height, toJSON: () => ({}) } as DOMRect;
}

function screen(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: height });
  Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, value: width });
}

let root: Root | undefined;
beforeEach(() => {
  HTMLElement.prototype.getBoundingClientRect = function () {
    return rectOf(this);
  };
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  HTMLElement.prototype.getBoundingClientRect = original;
  boxes.clear();
  document.body.innerHTML = "";
});

/** An embed's content on the one face: the page in the window's flow from the window's top, the bar's slot inside it, fixed. */
function oneFace(bar: Rect | null, picture: Rect) {
  const content = document.createElement("div");
  content.setAttribute("data-embed-content", "");
  document.body.appendChild(content);
  boxes.set(content, picture);
  if (bar) {
    const slot = document.createElement("div");
    slot.setAttribute("data-graview-one-face-bar", "");
    content.appendChild(slot);
    boxes.set(slot, bar);
  }
  return content;
}

async function banner(anchor: HTMLElement) {
  const board = createNoticeBoard();
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<Notices board={board} anchor={() => anchor} />));
  await act(async () => void board.notify({ kind: "banner", sentence: "You're offline. Changes will be sent when you reconnect.", tone: "warn" }));
  return document.querySelector<HTMLElement>('[data-testid="notices-banners"]')!;
}

const px = (value: string) => Number.parseFloat(value);

describe("a banner on the one face", () => {
  it("stands under the bar and its places on a desk, never over them", async () => {
    screen(1280, 800);
    const content = oneFace({ left: 0, top: 0, width: 1280, height: 96 }, { left: 0, top: 0, width: 1280, height: 2400 });
    const stack = await banner(content);
    expect(px(stack.style.top)).toBeGreaterThanOrEqual(96);
    expect(px(stack.style.top)).toBe(104);
    expect(px(stack.style.left)).toBe(400);
  });

  it("stands under the bar on a phone, with the page scrolled under the bar", async () => {
    screen(390, 844);
    // The page scrolled: its top is far above the window, the bar where it always is.
    const content = oneFace({ left: 0, top: 0, width: 390, height: 112 }, { left: 0, top: -1200, width: 390, height: 3000 });
    const stack = await banner(content);
    expect(px(stack.style.top)).toBe(120);
  });

  it("stands under a host's strip as well as the bar, where the host keeps one", async () => {
    screen(1280, 800);
    // A host's strip of 48 above the bar: the bar stands at its foot.
    const content = oneFace({ left: 0, top: 48, width: 1280, height: 56 }, { left: 0, top: 0, width: 1280, height: 2400 });
    const stack = await banner(content);
    expect(px(stack.style.top)).toBe(48 + 56 + 8);
  });

  it("follows the bar when the host's strip goes", () => {
    screen(1280, 800);
    const content = oneFace({ left: 0, top: 48, width: 1280, height: 56 }, { left: 0, top: 0, width: 1280, height: 2400 });
    const element = document.createElement("div");
    boxes.set(element, { left: 0, top: 0, width: 480, height: 44 });
    placeAtTheTop(element, content);
    expect(px(element.style.top)).toBe(112);
    boxes.set(content.querySelector("[data-graview-one-face-bar]")!, { left: 0, top: 0, width: 1280, height: 56 });
    placeAtTheTop(element, content);
    expect(px(element.style.top)).toBe(64);
  });
});

describe("a banner on any other face", () => {
  it("keeps its place at the top of its picture, directly under the bar above it", async () => {
    screen(1280, 800);
    const picture = oneFace(null, { left: 0, top: 56, width: 1280, height: 744 });
    const stack = await banner(picture);
    expect(px(stack.style.top)).toBe(64);
    expect(px(stack.style.left)).toBe(400);
  });

  it("is not moved by a one face's bar somewhere else on the page", async () => {
    screen(1280, 800);
    oneFace({ left: 0, top: 0, width: 1280, height: 200 }, { left: 0, top: 0, width: 1280, height: 600 });
    const picture = document.createElement("div");
    document.body.appendChild(picture);
    boxes.set(picture, { left: 0, top: 56, width: 1280, height: 744 });
    const stack = await banner(picture);
    expect(px(stack.style.top)).toBe(64);
  });
});
