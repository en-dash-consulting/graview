// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { watchViewport, type WatchedViewport } from "../../src/host/viewport.js";
import type { GuestViewport } from "../../src/protocol.js";

/**
 * A FRAME HEARS THE WINDOW IT IS SEEN THROUGH (HQ
 * feature:f-frame-view-window-open-form-file): in its own pixels, at most
 * once an animation frame, and only while it is in sight. Laid out for
 * real, in three engines, by `scripts/guest-sandbox.mjs`.
 */
let drawn: (() => void)[] = [];
let watched: WatchedViewport | undefined;
afterEach(() => {
  watched?.dispose();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

function page(options: { readonly fits?: boolean; readonly hears?: boolean } = {}) {
  const iframe = document.body.appendChild(document.createElement("iframe"));
  let top = 100;
  const tall = 7_000;
  vi.spyOn(iframe, "getBoundingClientRect").mockImplementation(() => ({ top, bottom: top + tall, left: 0, right: 1_024, width: 1_024, height: tall }) as DOMRect);
  Object.defineProperty(iframe, "offsetWidth", { value: 1_024 });
  Object.defineProperty(document.documentElement, "clientWidth", { value: 1_024, configurable: true });
  drawn = [];
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((run) => drawn.push(() => run(0)));
  const told: GuestViewport[] = [];
  const hears = { now: options.hears ?? true };
  watched = watchViewport(window as never, { iframe, fits: options.fits ?? false, tell: () => (hears.now ? (one) => told.push(one) : undefined) });
  const frame = () => drawn.splice(0).forEach((run) => run());
  return { iframe, told, frame, hears, scroll: (to: number) => ((top = to), window.dispatchEvent(new Event("scroll"))) };
}

describe("the window a frame is told of", () => {
  it("is where what a person sees falls in the frame, below zero while the frame starts lower", () => {
    const { told, frame, scroll } = page();
    frame();
    scroll(-2_400);
    frame();
    expect(told).toEqual([
      { top: -100, height: window.innerHeight, width: 1_024 },
      { top: 2_400, height: window.innerHeight, width: 1_024 },
    ]);
  });

  it("is said once a frame however often the page scrolls, and not again where nothing moved", () => {
    const { told, frame, scroll } = page();
    frame();
    for (let at = 0; at < 50; at += 1) scroll(-at);
    expect(drawn).toHaveLength(1);
    frame();
    scroll(-49);
    frame();
    expect(told).toHaveLength(2);
  });

  it("is said to no frame scrolled out of sight, nor to one that does not listen", () => {
    const { told, frame, scroll, hears } = page();
    frame();
    scroll(-7_100);
    frame();
    scroll(5_000);
    frame();
    expect(told).toHaveLength(1);
    hears.now = false;
    scroll(-300);
    frame();
    expect(told).toHaveLength(1);
  });

  it("is the height of a frame that fits it, and the frame is said it starts at its own top", () => {
    const { iframe } = page({ fits: true, hears: false });
    expect(iframe.style.height).toBe(`${window.innerHeight}px`);
  });
});
