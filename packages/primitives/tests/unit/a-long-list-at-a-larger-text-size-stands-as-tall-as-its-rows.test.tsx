// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { act, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FAR_STYLE, NearRows, type Near, type RowBlockSaid } from "../../src/near-rows.js";

/**
 * A LONG LIST AT A LARGER TEXT SIZE STANDS AS TALL AS ITS ROWS (Graview HQ
 * feature:f-zoomed-talks-page-measures-huge).
 *
 * A long list draws the rows near the window and each other block of rows
 * as one empty item, as tall as its rows were measured. The rows are set
 * in rem, so a person who doubles the text size doubles every row at once;
 * the empty items stood at the height measured before until the next
 * scroll, and that scroll, measuring again, grew the list under the
 * window: the gauntlet's Talks scrolled to its end at a 32px root had its
 * last row 226,000 pixels below the screen. The list now measures again
 * when its rows change size (a `ResizeObserver`), forgets what it measured
 * at the old size, and stands as tall as its rows before anybody scrolls.
 *
 * jsdom lays nothing out and has no ResizeObserver, so the page is laid
 * out by hand — a row 40 pixels at a 16px root and twice that at 32, an
 * empty item its own height, from the top of a window 768 tall — and the
 * observer is one the test calls when the rows change size, as a browser
 * does.
 */
const MANY = 600;
const BLOCK = 8;
const WINDOW = 768;
const root = () => Number.parseFloat(document.documentElement.style.fontSize || "16");
const row = () => 40 * (root() / 16);
let scrolled = 0;

const layoutOf = (list: Element) => {
  const boxes = new Map<Element, { top: number; height: number }>();
  let y = 0;
  for (const element of list.querySelectorAll("li")) {
    const height = element.hasAttribute("data-graview-far") ? Number.parseFloat((element as HTMLElement).style.height) || 0 : row();
    boxes.set(element, { top: y, height });
    y += height;
  }
  return { boxes, height: y };
};
const boxOf = (element: Element): { top: number; height: number } | undefined => {
  const list = element.closest('[data-testid="long-list"]');
  if (!list) return undefined;
  const { boxes, height } = layoutOf(list);
  return element === list ? { top: 0, height } : boxes.get(element);
};
const rect = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 390, width: 390, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
const real = {
  rect: Element.prototype.getBoundingClientRect,
  top: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetTop")!,
  height: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")!,
  inner: Object.getOwnPropertyDescriptor(window, "innerHeight")!,
};

/* The observers the list made, called as a browser calls them when what they watch changes size. */
const observers: { readonly callback: ResizeObserverCallback; readonly watched: Set<Element> }[] = [];
class HandResizeObserver {
  private readonly own: { readonly callback: ResizeObserverCallback; readonly watched: Set<Element> };
  constructor(callback: ResizeObserverCallback) {
    this.own = { callback, watched: new Set() };
    observers.push(this.own);
  }
  observe(element: Element) {
    this.own.watched.add(element);
  }
  unobserve(element: Element) {
    this.own.watched.delete(element);
  }
  disconnect() {
    this.own.watched.clear();
  }
}
const resized = () =>
  act(async () => {
    for (const one of observers) if (one.watched.size > 0) one.callback([], one as unknown as ResizeObserver);
  });

let frames: FrameRequestCallback[] = [];
const raf = window.requestAnimationFrame;
beforeEach(() => {
  frames = [];
  scrolled = 0;
  observers.length = 0;
  document.documentElement.style.fontSize = "16px";
  window.requestAnimationFrame = (callback) => frames.push(callback);
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = HandResizeObserver;
  Object.defineProperty(window, "innerHeight", { configurable: true, value: WINDOW });
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const at = boxOf(this);
    return at ? rect(at.top - scrolled, at.height) : rect(0, 0);
  };
  Object.defineProperty(HTMLElement.prototype, "offsetTop", { configurable: true, get(this: HTMLElement) { return boxOf(this)?.top ?? 0; } });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get(this: HTMLElement) { return boxOf(this)?.height ?? 0; } });
});
afterEach(() => {
  window.requestAnimationFrame = raf;
  delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
  document.documentElement.style.fontSize = "";
  Element.prototype.getBoundingClientRect = real.rect;
  Object.defineProperty(HTMLElement.prototype, "offsetTop", real.top);
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", real.height);
  Object.defineProperty(window, "innerHeight", real.inner);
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

const ids = Array.from({ length: MANY }, (_, at) => `r${at}`);
const blocks: readonly RowBlockSaid[] = Array.from({ length: MANY / BLOCK }, (_, at) => ({ key: `all|${at * BLOCK}`, ids: ids.slice(at * BLOCK, (at + 1) * BLOCK) }));

function LongList() {
  const draw = useCallback(
    (near: Near) =>
      blocks.flatMap((block) =>
        near.drawn(block.key)
          ? block.ids.map((id) => <li key={id} data-graview-record={id}>{id}</li>)
          : [<li key={`far ${block.key}`} aria-hidden="true" data-graview-far={block.key} style={{ ...FAR_STYLE, height: near.height(block.key, block.ids.length) }} />],
      ),
    [],
  );
  return (
    <NearRows blocks={blocks} windowed growing="all" draw={draw}>
      {(rows, hands) => (
        <ul data-testid="long-list" ref={hands.ref}>
          {rows}
        </ul>
      )}
    </NearRows>
  );
}

async function open() {
  const host = document.createElement("div");
  document.body.append(host);
  const reactRoot = createRoot(host);
  await act(async () => reactRoot.render(<LongList />));
  await someFrames();
  return { host, unmount: async () => { await act(async () => reactRoot.unmount()); host.remove(); } };
}
const list = (host: HTMLElement) => host.querySelector<HTMLElement>('[data-testid="long-list"]')!;
const tall = (host: HTMLElement) => list(host).getBoundingClientRect().height;

describe("a long list at a larger text size", { timeout: 60_000 }, () => {
  it("stands as tall as its rows once the text is doubled, before anybody scrolls", async () => {
    const { host, unmount } = await open();
    expect(tall(host)).toBe(MANY * 40);
    // A person doubles the text size: every row is twice as tall, and the browser says the list changed size.
    document.documentElement.style.fontSize = "32px";
    await resized();
    await someFrames();
    expect(tall(host)).toBe(MANY * 80);
    await unmount();
  });

  it("scrolled to its end at the doubled size, has its last row on the screen", async () => {
    const { host, unmount } = await open();
    document.documentElement.style.fontSize = "32px";
    await resized();
    await someFrames();
    // To the end of the page as it stands, as a person flicks to the bottom.
    scrolled = tall(host) - WINDOW;
    await act(async () => {
      window.dispatchEvent(new Event("scroll"));
    });
    await someFrames();
    const last = host.querySelector(`[data-graview-record="r${MANY - 1}"]`);
    expect(last).not.toBeNull();
    expect(last!.getBoundingClientRect().bottom).toBeLessThanOrEqual(WINDOW);
    expect(tall(host)).toBe(MANY * 80);
    await unmount();
  });

  it("forgets every block it measured at the old size, and stands as tall as its rows at the new one", async () => {
    const { host, unmount } = await open();
    // Every block measured at 16, the window carried down the whole list.
    for (let y = 0; y < MANY * 40; y += WINDOW) {
      scrolled = y;
      await act(async () => {
        window.dispatchEvent(new Event("scroll"));
      });
      await someFrames(2);
    }
    scrolled = 0;
    await act(async () => {
      window.dispatchEvent(new Event("scroll"));
    });
    await someFrames();
    document.documentElement.style.fontSize = "32px";
    await resized();
    await someFrames();
    expect(tall(host)).toBe(MANY * 80);
    await unmount();
  });
});
