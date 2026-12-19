// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { act, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FAR_STYLE, NearRows, type Near, type RowBlockSaid } from "../../src/near-rows.js";

/**
 * A LONG LIST ENDS WHERE ITS ROWS END, its rows of different heights.
 *
 * A block of rows never drawn stands as an empty item at a guess of its
 * height. The guess was the rows' average as last drawn, made again every
 * step, so a step that drew taller rows than the one before made every
 * empty item taller at once: the gauntlet's Talks, scrolled to its end,
 * grew and shrank by thousands of pixels a step and left its last row
 * thousands of pixels from the window, and where the browser does not keep
 * the scroll on a row (WebKit) the steps went round and never ended.
 *
 * jsdom lays nothing out, so the page is laid out by hand: the first rows
 * 40 pixels, the last few blocks by turns 30 and 70, an empty item its own
 * height, and the scroll held to the page's end, with no scroll anchoring.
 */
const MANY = 1600;
const BLOCK = 16;
const WINDOW = 768;
const TALL_FROM = MANY - 10 * BLOCK;
const rowHeight = (at: number) => (at < TALL_FROM ? 40 : Math.floor(at / BLOCK) % 2 === 0 ? 30 : 70);
let scrolled = 0;

const layoutOf = (list: Element) => {
  const boxes = new Map<Element, { top: number; height: number }>();
  let y = 0;
  for (const element of list.querySelectorAll("li")) {
    const height = element.hasAttribute("data-graview-far") ? Number.parseFloat((element as HTMLElement).style.height) || 0 : rowHeight(Number(element.getAttribute("data-graview-record")!.slice(1)));
    boxes.set(element, { top: y, height });
    y += height;
  }
  return { boxes, height: Math.max(y, Number.parseFloat((list as HTMLElement).style.minHeight) || 0), rowsEnd: y };
};
const listOf = (element: Element) => element.closest('[data-testid="long-list"]');
const boxOf = (element: Element) => {
  const list = listOf(element);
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
let frames: FrameRequestCallback[] = [];
const raf = window.requestAnimationFrame;
beforeEach(() => {
  frames = [];
  scrolled = 0;
  window.requestAnimationFrame = (callback) => frames.push(callback);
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
  Element.prototype.getBoundingClientRect = real.rect;
  Object.defineProperty(HTMLElement.prototype, "offsetTop", real.top);
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", real.height);
  Object.defineProperty(window, "innerHeight", real.inner);
});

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

describe("a long list whose last rows are of other heights than its first", { timeout: 60_000 }, () => {
  it("comes to rest once scrolled to its end, near the height it stood at, and its last row can be scrolled onto the screen", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const reactRoot = createRoot(host);
    const list = () => host.querySelector('[data-testid="long-list"]')!;
    const scrollTo = (y: number) =>
      act(async () => {
        scrolled = Math.max(0, Math.min(y, layoutOf(list()).height - WINDOW));
        window.dispatchEvent(new Event("scroll"));
      });
    /* A frame, the scroll held to the page's end as a browser holds it. */
    const aFrame = async () => {
      await act(async () => {
        const now = frames;
        frames = [];
        for (const callback of now) callback(performance.now());
        await new Promise<void>((done) => setTimeout(done, 5));
      });
      const end = Math.max(0, layoutOf(list()).height - WINDOW);
      if (scrolled > end) await scrollTo(end);
    };
    /* The frames until nothing more is asked: at most sixty, where a round would never end. */
    const atRest = async () => {
      let count = 0;
      for (; count < 60 && frames.length > 0; count++) await aFrame();
      return count;
    };
    await act(async () => reactRoot.render(<LongList />));
    await atRest();
    const opened = layoutOf(list()).rowsEnd;
    expect(opened).toBe(MANY * 40);

    await scrollTo(Infinity);
    expect(await atRest()).toBeLessThan(60);
    // Only the blocks drawn have changed height: a window and its margins of them, not the whole list.
    expect(Math.abs(layoutOf(list()).rowsEnd - opened)).toBeLessThan(2 * WINDOW);

    // Whatever the last blocks grew by is one more scroll to the end, and there the list is as long as its rows.
    await scrollTo(Infinity);
    expect(await atRest()).toBeLessThan(60);
    const last = host.querySelector(`[data-graview-record="r${MANY - 1}"]`);
    expect(last).not.toBeNull();
    expect(Math.round(last!.getBoundingClientRect().bottom)).toBe(WINDOW);
    expect(layoutOf(list()).height).toBe(layoutOf(list()).rowsEnd);

    await act(async () => reactRoot.unmount());
    host.remove();
  });
});
