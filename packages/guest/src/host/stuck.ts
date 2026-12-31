/*
 * WHAT SCROLLS A VIEW, AND HOW MUCH OF ITS TOP THE HOST HOLDS: read by a
 * view's sections (sections.ts) and by the window a frame is told it is
 * seen through (viewport.ts).
 */

const STUCK = new Set(["fixed", "sticky"]);

/**
 * HOW MUCH OF THE TOP OF WHAT SCROLLS THE HOST HOLDS: the bottom of whatever
 * stays put over it — a fixed or sticky element of the page's, outside the
 * view's region: the one bar, a face's sticky header — from `top`, where
 * what scrolls begins on the screen (0 for the window). Found by what is
 * drawn there, a few points across the region, so a bar of any face counts
 * and the view's own sticky header (inside its region) does not.
 */
export function stuckOver(window: Window, region: Element, top = 0, options: StuckOverOptions = {}): number {
  if (!options.throughNoPointer) return stuckOverTaking(window, region, top);
  const taken = takePointer(window, region);
  try {
    return stuckOverTaking(window, region, top);
  } finally {
    taken();
  }
}

export interface StuckOverOptions {
  /**
   * Read it as well while the page holding the region takes no pointer.
   * A point's hits leave out what takes none, and a page that moves takes
   * none while it moves (Nearby's panel sliding into place): the region and
   * what holds it would be missing from what is drawn there, and the city
   * fixed beneath the panel read as held over its top. So what gives the
   * region none takes the pointer for the moment it is looked at, and is
   * put back as it stood. A frame's window asks it (viewport.ts); a view's
   * sections do not, since a view the scene draws takes none on purpose.
   */
  readonly throughNoPointer?: boolean;
}

/** Make what gives the region `pointer-events: none` give it the pointer, outermost first, and say how to put each back; nothing is written while it takes one. */
function takePointer(window: Window, region: Element): () => void {
  const none = (one: Element) => window.getComputedStyle(one).pointerEvents === "none";
  const above = (one: Element): Element | null => one.parentElement ?? ((one.getRootNode() as ShadowRoot).host ?? null);
  const undo: (() => void)[] = [];
  /* Each write ends where none begins, or the loop stops: a value it cannot reach (`inert`, a shadow root's own `!important`) is not written at again. */
  for (let tries = 0; tries < 8 && none(region); tries += 1) {
    /* Where none begins: the outermost of the region and what holds it that takes none, below one that takes the pointer. */
    let from = region;
    for (let at = above(region); at && none(at); at = above(at)) from = at;
    const style = (from as HTMLElement).style as CSSStyleDeclaration | undefined;
    if (!style) break;
    const had = from.hasAttribute("style");
    const value = style.getPropertyValue("pointer-events");
    const priority = style.getPropertyPriority("pointer-events");
    style.setProperty("pointer-events", "auto", "important");
    undo.push(() => {
      if (value) style.setProperty("pointer-events", value, priority);
      else style.removeProperty("pointer-events");
      if (!had && from.getAttribute("style") === "") from.removeAttribute("style");
    });
    /* The write moved nothing: where none begins did not take it, so no other write will. */
    if (none(from)) break;
  }
  return () => {
    for (const one of undo.reverse()) one();
  };
}

function stuckOverTaking(window: Window, region: Element, top: number): number {
  const document = window.document;
  const box = region.getBoundingClientRect();
  const left = Math.max(0, box.left);
  const right = Math.min(window.innerWidth || document.documentElement.clientWidth, box.right);
  let bottom = top;
  for (let pass = 0; pass < 3; pass += 1) {
    let found = bottom;
    for (const x of [0.2, 0.5, 0.8].map((at) => left + (right - left) * at)) {
      const hits = typeof document.elementsFromPoint === "function" ? document.elementsFromPoint(x, bottom + 1) : [];
      /*
       * Drawn topmost first, and only the topmost that stays put counts:
       * from the region, or what holds it, on, everything is beneath it —
       * the city behind Nearby's panel — and holds none of its top; and
       * what is under the one bar is the bar's to cover.
       */
      hits: for (const hit of hits) {
        if (hit === region || region.contains(hit) || hit.contains(region)) break;
        for (let on: Element | null = hit; on && on !== document.documentElement; on = on.parentElement) {
          if (on.contains(region)) break;
          if (!STUCK.has(window.getComputedStyle(on).position)) continue;
          const rect = on.getBoundingClientRect();
          if (rect.top <= bottom + 1 && rect.bottom > found) found = rect.bottom;
          break hits;
        }
      }
    }
    if (found <= bottom) break;
    bottom = found;
  }
  return Math.min(bottom, top + (window.innerHeight || 0) / 2);
}

/** The nearest box at or above an element that scrolls, crossing the region's shadow; the window's when none does. */
export function scrollerOf(window: Window, element: Element): Element | undefined {
  return scrollersOf(window, element).find((on) => on.scrollHeight > on.clientHeight + 1);
}

/** Every box at or above an element that would scroll what it holds were it taller than itself, nearest first, crossing the region's shadow: below the page's own. */
export function scrollersOf(window: Window, element: Element): readonly Element[] {
  const boxes: Element[] = [];
  for (let at: Node | null = element.parentNode; at; at = at.nodeType === 11 && (at as ShadowRoot).host ? (at as ShadowRoot).host : at.parentNode) {
    if (at.nodeType !== 1) continue;
    const on = at as Element;
    if (on === window.document.documentElement || on === window.document.body) break;
    if (/(auto|scroll)/.test(window.getComputedStyle(on).overflowY)) boxes.push(on);
  }
  return boxes;
}

/** Taller than any window: what a frame stands at for the moment what scrolls it is looked for. */
const TALL = 100_000;

/**
 * WHAT SCROLLS A FRAME (Graview HQ feature:f-frame-told-its-panels-height):
 * the nearest box of the page's that would scroll it, or the window's. A box
 * scrolls a frame only once the frame is taller than it, and a frame that
 * fits it — one sized to what it is told of the window, in Nearby's panel —
 * is not: so it is looked for with the frame made tall for the moment, and
 * put back as it stood. A box that grows with what it holds does not bound
 * it, and is passed by.
 */
export function frameScrollerOf(window: Window, iframe: HTMLElement): Element | undefined {
  const { height } = iframe.style;
  iframe.style.height = `${TALL}px`;
  try {
    return scrollerOf(window, iframe);
  } finally {
    iframe.style.height = height;
  }
}
