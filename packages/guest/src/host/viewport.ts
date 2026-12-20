import type { GuestViewport } from "../protocol.js";
import { scrollerOf, stuckOver } from "./stuck.js";

/*
 * THE WINDOW A FRAME IS SEEN THROUGH (HQ
 * feature:f-frame-view-window-open-form-file), fetched the first time a
 * frame hears it, or for a frame as tall as the window.
 *
 * A frame as tall as its content is scrolled by the page, so what it draws
 * `position: sticky` pins to nothing: its own window is all of it. The host
 * says which part of it a person sees, in the frame's own pixels, and the
 * frame places by it. Or the frame is the window's height and scrolls
 * inside itself, where `sticky` pins as it does on any page.
 *
 * What is seen is the window — or the box of the page's that scrolls the
 * frame — less what the host holds stuck over its top: the one bar.
 */

export interface WatchViewportOptions {
  readonly iframe: HTMLIFrameElement;
  /** Whether the frame is as tall as what is seen of the window. */
  readonly fits: boolean;
  /** Where the frame hears it: undefined while its guest does not ask, or is off the page. */
  readonly tell: () => ((viewport: GuestViewport) => void) | undefined;
}

export interface WatchedViewport {
  /** Say it again, whether or not it moved: to a guest that has just asked. */
  again(): void;
  dispose(): void;
}

/** The least a frame as tall as the window stands: a window shorter than this scrolls the page. */
const LEAST_HEIGHT = 160;
/** Taller than any window: what the frame stands at for the moment its scroller is looked for. */
const TALL = 100_000;

export function watchViewport(window: Window & typeof globalThis, options: WatchViewportOptions): WatchedViewport {
  const { iframe, fits } = options;
  const root = window.document.documentElement;
  let holder: Node | null | undefined;
  let scroller: Element | undefined;
  /*
   * A box of the page's is what scrolls the frame only once the frame is
   * taller than it, and a frame that fits it is not: so it is looked for
   * with the frame made tall, once for each place the frame stands, or its
   * height would go from the box's to the window's and back.
   */
  const scrolledBy = (): Element | undefined => {
    if (!fits) return scrollerOf(window, iframe);
    if (holder === iframe.parentNode && (!scroller || scroller.isConnected)) return scroller;
    holder = iframe.parentNode;
    const { height } = iframe.style;
    iframe.style.height = `${TALL}px`;
    scroller = scrollerOf(window, iframe);
    iframe.style.height = height;
    return scroller;
  };
  /* What of the page is seen, in the window's own pixels. */
  const seen = () => {
    const box = scrolledBy()?.getBoundingClientRect();
    const top = Math.max(0, box?.top ?? 0);
    const bottom = Math.min(window.innerHeight || root.clientHeight, box?.bottom ?? Infinity);
    const left = Math.max(0, box?.left ?? 0);
    const right = Math.min(root.clientWidth || window.innerWidth, box?.right ?? Infinity);
    return { top: Math.min(bottom, stuckOver(window, iframe, top)), bottom, left, right };
  };

  let said = "";
  let due = 0;
  let disposed = false;
  const look = () => {
    due = 0;
    if (disposed || !iframe.isConnected) return;
    const tell = options.tell();
    if (!tell && !fits) return;
    const area = seen();
    /* A frame drawn smaller or larger than it is (a scaled place) is told its own pixels. */
    const scale = iframe.offsetWidth > 0 ? iframe.getBoundingClientRect().width / iframe.offsetWidth || 1 : 1;
    const height = Math.max(0, area.bottom - area.top) / scale;
    if (fits && height > 0) {
      const now = `${Math.max(LEAST_HEIGHT, Math.round(height))}px`;
      if (iframe.style.height !== now) iframe.style.height = now;
    }
    if (!tell) return;
    const box = iframe.getBoundingClientRect();
    /* In sight only: a frame scrolled past is told nothing until it is back. */
    if (box.bottom <= area.top || box.top >= area.bottom || box.right <= area.left || box.left >= area.right) return;
    const viewport = { top: Math.round((area.top - box.top) / scale), height: Math.round(height), width: Math.round((Math.min(area.right, box.right) - Math.max(area.left, box.left)) / scale) };
    const now = `${viewport.top} ${viewport.height} ${viewport.width}`;
    if (now === said) return;
    said = now;
    tell(viewport);
  };
  /* Once an animation frame at most, and none while the page is not drawn. */
  const soon = () => {
    if (due === 0 && !disposed) due = window.requestAnimationFrame(look);
  };
  window.addEventListener("scroll", soon, { capture: true, passive: true });
  window.addEventListener("resize", soon, { passive: true });
  /* What is above it grew, or it did. */
  const sized = typeof window.ResizeObserver === "function" ? new window.ResizeObserver(soon) : undefined;
  sized?.observe(iframe);
  if (window.document.body) sized?.observe(window.document.body);
  if (fits) look();
  else soon();
  return {
    again() {
      said = "";
      soon();
    },
    dispose() {
      disposed = true;
      if (due !== 0) window.cancelAnimationFrame(due);
      sized?.disconnect();
      window.removeEventListener("scroll", soon, { capture: true });
      window.removeEventListener("resize", soon);
    },
  };
}
