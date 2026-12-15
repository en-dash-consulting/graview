/*
 * A VIEW'S LONG LIST, DRAWN NEAR THE SCREEN (Graview HQ
 * feature:f-long-list-draws-near-the-screen). HQ's Changelog, a worker view
 * drawing every release, lagged: three hundred releases' notes, every one
 * laid out and painted however far it was scrolled past.
 *
 * A view marks the element that holds its rows `data-window` — `<ol
 * data-window>` — and the host draws only the rows near the screen: each
 * child of that element within a screen of the window holds what the view
 * drew in it, and each other child is kept in the page empty, as tall as
 * it was when it was last drawn (`data-graview-far`, the region's rule) —
 * or, never drawn, as tall as a row has been — so the list's count, its
 * order and its scroll are the whole list's. What the view drew in a far
 * row is kept aside, whole, and changes as the view changes it; nothing
 * of the view's own changes, and it is told nothing.
 *
 * What a person reaches rows by still reaches every one: the row the
 * keyboard is in, and two either side, are always drawn, so Tab goes row
 * to row; Cmd/Ctrl-F draws every row for the browser's Find, and a press in
 * the page after draws near the screen again; printing draws every row.
 */

/** From how many rows a list draws near the screen: fewer are drawn as they are. */
export const WINDOWED_FROM = 60;
/** The rows a new list draws before the window has been asked where it is. */
const FIRST_ROWS = 30;
/** Rows either side of the one the keyboard is in that stay drawn. */
const AROUND_FOCUS = 2;
/** A row's height before any row of the list has been measured. */
const ROW_GUESS = 80;

/** The attribute a view marks its long list with. */
export const WINDOW_ATTRIBUTE = "data-window";
/** What a far row wears while it stands empty: the region's rule holds it to its height. */
export const FAR_ATTRIBUTE = "data-graview-far";

/** The region's rule for a far row: as tall as it was, whatever the view's own rules say. */
export const NEAR_WINDOW_CSS = `[data-graview-view-root] [${FAR_ATTRIBUTE}] { box-sizing: border-box !important; height: var(--graview-far-height, ${ROW_GUESS}px) !important; min-height: 0 !important; max-height: none !important; overflow-anchor: none !important; }`;

export interface NearWindow {
  /** An attribute the view gave an element was drawn or taken away: `data-window` watched or not, a far row's height kept through its `style`. */
  attribute(element: Element, name: string): void;
  /** Where a child the view puts in `parent` goes: what a far row's drawing is kept in, while it is far. */
  holderOf(parent: Node): Node;
  dispose(): void;
}

/** The long lists of one view's region, drawn in `shadow`. */
export function createNearWindow(shadow: ShadowRoot): NearWindow {
  const focused = () => shadow.activeElement;
  const kept = new Map<Element, { readonly observed: MutationObserver; heights: number; measured: number }>();
  /* A far row's drawing, aside. */
  const aside = new WeakMap<Element, DocumentFragment>();
  /* The height each far row holds. */
  const held = new WeakMap<Element, number>();
  /* Drawn whole on demand: finding in the page, printing. */
  let whole = false;
  const supported = typeof IntersectionObserver === "function" && typeof MutationObserver === "function";

  /* The row the keyboard is in, or one of the two either side of it: never emptied, so Tab goes on row by row. */
  const holding = (row: Element) => {
    const at = focused();
    const list = row.parentElement;
    if (at === null || !list || !list.contains(at)) return false;
    let mine: Element | null = at;
    while (mine && mine.parentElement !== list) mine = mine.parentElement;
    if (!mine) return false;
    if (mine === row) return true;
    const rows = list.children;
    const index = Array.prototype.indexOf.call(rows, row) as number;
    const focus = Array.prototype.indexOf.call(rows, mine) as number;
    return Math.abs(index - focus) <= AROUND_FOCUS;
  };
  const hold = (row: Element) => (row as HTMLElement).style?.setProperty("--graview-far-height", `${held.get(row) ?? ROW_GUESS}px`);
  const near = (row: Element) => {
    const drawing = aside.get(row);
    if (!drawing) return;
    aside.delete(row);
    row.appendChild(drawing);
    row.removeAttribute(FAR_ATTRIBUTE);
    (row as HTMLElement).style?.removeProperty("--graview-far-height");
  };
  const far = (row: Element, height: number) => {
    if (aside.has(row) || whole || holding(row)) return;
    const drawing = row.ownerDocument.createDocumentFragment();
    while (row.firstChild) drawing.appendChild(row.firstChild);
    aside.set(row, drawing);
    held.set(row, Math.max(0, Math.round(height)));
    row.setAttribute(FAR_ATTRIBUTE, "");
    hold(row);
  };
  const guess = (list: Element) => {
    const one = kept.get(list);
    return one && one.measured > 0 ? one.heights / one.measured : ROW_GUESS;
  };

  /* Within a screen of the window, above and below: drawn; past it, far. */
  const watcher = supported
    ? new IntersectionObserver(
        (entries) => {
          // Every height read before any row changes: one layout, not one a row.
          const going = entries.filter((entry) => !entry.isIntersecting && !aside.has(entry.target)).map((entry) => ({ row: entry.target, height: (entry.target as HTMLElement).offsetHeight }));
          for (const entry of entries) if (entry.isIntersecting) near(entry.target);
          for (const { row, height } of going) {
            const list = row.parentElement;
            const one = list ? kept.get(list) : undefined;
            if (one && height > 0) {
              one.heights += height;
              one.measured += 1;
            }
            far(row, height);
          }
        },
        { rootMargin: "100% 0px" },
      )
    : undefined;

  const rowsOf = (list: Element) => [...list.children];
  const watch = (list: Element) => {
    if (!watcher || kept.has(list)) return;
    /* Rows the view adds: a long list's new rows past its first stand far until the window is asked, so a first drawing lays out a screen of them, not all. */
    const observed = new MutationObserver((records) => {
      const long = list.childElementCount >= WINDOWED_FROM;
      for (const record of records) {
        for (const node of record.removedNodes) if (node.nodeType === 1) watcher.unobserve(node as Element);
        for (const node of record.addedNodes) {
          if (node.nodeType !== 1 || node.parentNode !== list) continue;
          if (long && !whole && rowsOf(list).indexOf(node as Element) >= FIRST_ROWS) far(node as Element, guess(list));
          watcher.observe(node as Element);
        }
      }
    });
    observed.observe(list, { childList: true });
    kept.set(list, { observed, heights: 0, measured: 0 });
    const long = list.childElementCount >= WINDOWED_FROM;
    rowsOf(list).forEach((row, at) => {
      if (long && at >= FIRST_ROWS) far(row, guess(list));
      watcher.observe(row);
    });
  };
  const unwatch = (list: Element) => {
    const one = kept.get(list);
    if (!one) return;
    one.observed.disconnect();
    kept.delete(list);
    for (const row of rowsOf(list)) {
      watcher?.unobserve(row);
      near(row);
    }
  };
  /* Asked again where every row is: the watcher says each one at once. */
  const askAgain = () => {
    for (const list of kept.keys()) for (const row of rowsOf(list)) {
      watcher?.unobserve(row);
      watcher?.observe(row);
    }
  };
  const drawWhole = () => {
    whole = true;
    for (const list of kept.keys()) for (const row of rowsOf(list)) near(row);
  };
  const drawNear = () => {
    if (!whole) return;
    whole = false;
    askAgain();
  };

  /* The keyboard in a row: it and two either side are drawn, so Tab goes on row by row. */
  const focusIn = (event: Event) => {
    const at = event.composedPath()[0];
    if (!(at instanceof Element)) return;
    for (const [list] of kept) {
      if (!list.contains(at) || list === at) continue;
      let row: Element | null = at;
      while (row && row.parentElement !== list) row = row.parentElement;
      if (!row) continue;
      const rows = rowsOf(list);
      const index = rows.indexOf(row);
      for (let one = Math.max(0, index - AROUND_FOCUS); one <= Math.min(rows.length - 1, index + AROUND_FOCUS); one++) near(rows[one]!);
    }
  };
  const key = (event: KeyboardEvent) => {
    if (kept.size === 0) return;
    const letter = event.key.toLowerCase();
    if ((event.metaKey || event.ctrlKey) && !event.altKey && letter === "f") return drawWhole();
    if (["meta", "control", "shift", "alt", "escape", "f3", "enter"].includes(letter) || ((event.metaKey || event.ctrlKey) && letter === "g")) return;
    drawNear();
  };
  const listening = supported && typeof window !== "undefined";
  if (listening) {
    shadow.addEventListener("focusin", focusIn, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", drawNear, true);
    window.addEventListener("beforeprint", drawWhole);
    window.addEventListener("afterprint", drawNear);
  }

  return {
    attribute(element, name) {
      if (name === WINDOW_ATTRIBUTE) {
        if (element.hasAttribute(WINDOW_ATTRIBUTE)) watch(element);
        else unwatch(element);
      } else if (name === "style" && aside.has(element)) hold(element);
    },
    holderOf: (parent) => (parent.nodeType === 1 ? (aside.get(parent as Element) ?? parent) : parent),
    dispose() {
      for (const list of [...kept.keys()]) unwatch(list);
      watcher?.disconnect();
      if (listening) {
        shadow.removeEventListener("focusin", focusIn, true);
        window.removeEventListener("keydown", key, true);
        window.removeEventListener("pointerdown", drawNear, true);
        window.removeEventListener("beforeprint", drawWhole);
        window.removeEventListener("afterprint", drawNear);
      }
    },
  };
}
