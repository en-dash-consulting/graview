import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";

/*
 * A LONG LIST DRAWS ONLY THE ROWS NEAR THE SCREEN (Graview HQ
 * feature:f-long-list-draws-near-the-screen). Nick, on HQ: its Briefs —
 * three hundred records, each a long Markdown body — lagged, and so did
 * every long list, because every row was drawn a frame at a time and kept
 * however far it was scrolled past: a thousand boxes in the page to lay out
 * and paint where a screen shows twenty.
 *
 * A list of more than `DRAWN_AT_ONCE` rows draws, in blocks of rows, only
 * the blocks within a screen of the window (`near`), and each other block
 * as one empty item as tall as the block was when it was last drawn — or,
 * never drawn, as its rows at the height a row has been — so the scroll is
 * the list's whole height and nothing jumps as a block comes and goes. A
 * scroll asks again once a frame, and a step draws at most `BLOCKS_A_STEP`
 * blocks more, so no step holds the page. What a person reaches the rows by
 * still reaches every one, drawn as it is asked for:
 *
 *   the keyboard — the row it is on, and a block either side, stay drawn,
 *   so Tab and the arrows go row to row, and a key that goes further (End,
 *   an arrow off the last row drawn) draws its row first (`reveal`);
 *
 *   finding in the page and printing — Cmd/Ctrl-F and `beforeprint` draw
 *   the whole list, and a press after Find, or `afterprint`, draws near the
 *   screen again;
 *
 *   a screen reader — each row says its place in the whole list
 *   (`aria-posinset` of `aria-setsize`), and reading on scrolls the page,
 *   which draws what comes next;
 *
 *   and an index's jump — a list's headings are always drawn, and the rows
 *   under the one jumped to are drawn as it comes into the window.
 *
 * A ROW'S HEIGHT IS MEASURED AT A TYPE SIZE AND A WIDTH (Graview HQ
 * feature:f-zoomed-talks-page-measures-huge). The rows are set in rem, so
 * a larger text size, or another width, makes every row taller or shorter
 * at once, and each empty item stood at the height measured before: the
 * gauntlet's Talks, 2,420 rows, measured 152,000 pixels at a 16px root,
 * stood that tall at 32 until the next scroll, and that scroll, measuring
 * again, grew the list 236,000 pixels under it, so a person scrolled to
 * the end found the last row as far again below. So the list is watched
 * (`ResizeObserver`): when its rows change size it measures again, and
 * when the type size or the width it was measured at has changed, the
 * blocks measured before are forgotten and every empty item is drawn
 * again from rows measured now, before the next paint.
 */

/** Up to how many rows a list draws whole: a short list is drawn as it is. */
export const DRAWN_AT_ONCE = 150;
/*
 * A STATUS BOARD'S COLUMNS TOO (Graview HQ
 * feature:f-status-board-quick-on-a-phone): HQ's stage board, two thousand
 * features, took a phone a second to show and held its scroll, every card
 * drawn. The board draws its columns' cards by the same rows near the
 * screen, each column's cards in blocks, all the columns' blocks one list
 * — so it lives here, below the pages and the lenses both, and says which
 * attribute names a row's record (`rowAttribute`: a list's
 * `data-graview-record`, a board's `data-graview-listed`).
 */

/** How many rows a long list draws with its head, before it knows where the window is: more than a tall screen shows. */
export const FIRST_SCREEN = 60;
/** How many blocks a step may draw that were not drawn: a step's rows are its cost, and this many hold the page well under a long task's 50 ms on a slow phone. */
const BLOCKS_A_STEP = 1;
/** How far past the window, above and below, rows are drawn: a screen, and at least this many pixels. */
const MARGIN_LEAST = 400;
/** A row's height before any row has been measured. */
const ROW_GUESS = 48;

/** A block of a list's rows, in the order drawn: its key, and its records. */
export interface RowBlockSaid {
  readonly key: string;
  readonly ids: readonly string[];
}

/** What the rows are drawn with: whether a block's rows are drawn, and, where not, how tall it stands. */
export interface Near {
  readonly drawn: (key: string) => boolean;
  readonly height: (key: string, rows: number) => number;
}

/** What the list's own element takes from the rows near the screen. */
export interface NearHands {
  /** The list's element, measured against the window. */
  readonly ref: (element: HTMLElement | null) => void;
  /** The keyboard came to a row: it and a block either side stay drawn. */
  readonly onFocus: (event: FocusEvent<HTMLElement>) => void;
  /** Draw the row of this record, now: before a key sends the keyboard to it. */
  readonly reveal: (id: string) => void;
}

/** A row not drawn stands as one empty item, never a stop or a word for anybody, and never what the browser keeps the scroll on. */
export const FAR_STYLE = { gridColumn: "1 / -1", listStyle: "none", margin: 0, padding: 0, border: 0, overflowAnchor: "none" } as const;

const same = (a: ReadonlySet<string> | null, b: ReadonlySet<string>) => a !== null && a.size === b.size && [...b].every((key) => a.has(key));

/** The part of the window the list can be seen through: the window, cut by every box around the list that clips what it holds. */
function seenThrough(element: HTMLElement): { readonly top: number; readonly bottom: number } {
  let top = 0;
  let bottom = window.innerHeight || document.documentElement.clientHeight;
  for (let at = element.parentElement; at && at !== document.body && at !== document.documentElement; at = at.parentElement) {
    if (!/(auto|scroll|hidden|clip)/.test(getComputedStyle(at).overflowY)) continue;
    const box = at.getBoundingClientRect();
    top = Math.max(top, box.top);
    bottom = Math.min(bottom, box.bottom);
  }
  return { top, bottom: Math.max(top, bottom) };
}

/**
 * THE ROWS NEAR THE SCREEN. `blocks` are the list's blocks in the order
 * drawn; `windowed` says the list is long enough to draw near the screen
 * at all; `growing` starts it over at its first screen (another kind,
 * another arrangement). `draw` draws the rows with what `Near` says.
 */
export function NearRows({
  blocks,
  windowed,
  growing,
  draw,
  children,
  rowAttribute = "data-graview-record",
}: {
  /** The attribute a drawn row names its record by. */
  readonly rowAttribute?: string;
  readonly blocks: readonly RowBlockSaid[];
  readonly windowed: boolean;
  readonly growing: string;
  readonly draw: (near: Near) => ReactNode;
  readonly children: (rows: ReactNode, hands: NearHands) => ReactNode;
}) {
  // `sized` counts the type sizes and widths the rows were measured at: each another, every empty item is drawn again.
  const [state, setState] = useState<{ readonly at: string; readonly near: ReadonlySet<string> | null; readonly pin: string | null; readonly sized: number }>(() => ({ at: growing, near: null, pin: null, sized: 0 }));
  if (state.at !== growing) setState({ at: growing, near: null, pin: null, sized: state.sized });
  const sized = state.sized;
  const near = state.at === growing ? state.near : null;
  const pin = state.at === growing ? state.pin : null;
  // Drawn whole on demand: finding in the page, and printing.
  const [whole, setWhole] = useState({ find: false, print: false });
  const all = !windowed || whole.find || whole.print;
  const finding = useRef(false);
  finding.current = whole.find;
  // Each block's height as last drawn, in the page's own pixels, and a row's on average.
  const heights = useRef(new Map<string, number>());
  const perRow = useRef(ROW_GUESS);
  // What those heights were measured at: the type size, the root's and the list's, and the list's width.
  const measuredAt = useRef<string | null>(null);
  const blockOf = useMemo(() => {
    const of = new Map<string, number>();
    blocks.forEach((block, at) => {
      for (const id of block.ids) of.set(id, at);
    });
    return of;
  }, [blocks]);
  // Before the window is measured: the blocks of the first screen.
  const first = useMemo(() => {
    const keys = new Set<string>();
    let rows = 0;
    for (const block of blocks) {
      if (rows >= FIRST_SCREEN) break;
      keys.add(block.key);
      rows += block.ids.length;
    }
    return keys;
  }, [blocks]);
  const drawnKeys = useMemo(() => {
    if (all) return null;
    const keys = new Set(near ?? first);
    const at = pin === null ? undefined : blockOf.get(pin);
    if (at !== undefined) for (const one of [blocks[at - 1], blocks[at], blocks[at + 1]]) if (one) keys.add(one.key);
    return keys;
  }, [all, near, first, pin, blockOf, blocks]);
  const nearNow = useMemo<Near>(() => ({ drawn: (key) => drawnKeys === null || drawnKeys.has(key), height: (key, rows) => heights.current.get(key) ?? Math.round(rows * perRow.current) }), [drawnKeys, sized]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => draw(nearNow), [draw, nearNow]);

  const list = useRef<HTMLElement | null>(null);
  const live = useRef({ blocks, drawnKeys, growing, rowAttribute });
  live.current = { blocks, drawnKeys, growing, rowAttribute };
  /** The blocks near the window as the page stands, at most `cap` of them not drawn yet; `more` when more were near. */
  const measure = useCallback((cap: number): { readonly near: ReadonlySet<string>; readonly more: boolean; readonly resized: boolean } | undefined => {
    const { blocks, drawnKeys, rowAttribute } = live.current;
    const element = list.current;
    if (!element || !element.isConnected) return undefined;
    const box = element.getBoundingClientRect();
    // Not laid out (put away, or no layout at all): where the window is cannot be said.
    if (box.width === 0 && box.height === 0) return undefined;
    // Another type size or width than the blocks were measured at: what was measured is another size now.
    const at = `${getComputedStyle(document.documentElement).fontSize}|${getComputedStyle(element).fontSize}|${element.offsetWidth}`;
    const resized = measuredAt.current !== null && measuredAt.current !== at;
    if (resized) heights.current.clear();
    measuredAt.current = at;
    const seen = seenThrough(element);
    const margin = Math.max(seen.bottom - seen.top, MARGIN_LEAST);
    const within = (top: number, bottom: number) => bottom >= seen.top - margin && top <= seen.bottom + margin;
    const far = new Map<string, Element>();
    for (const spacer of element.querySelectorAll("[data-graview-far]")) far.set(spacer.getAttribute("data-graview-far")!, spacer);
    const found = new Set<string>();
    const coming: { readonly key: string; readonly distance: number }[] = [];
    let measured = 0;
    let measuredRows = 0;
    for (const block of blocks) {
      const spacer = far.get(block.key);
      if (spacer && !(drawnKeys === null || drawnKeys.has(block.key))) {
        const at = spacer.getBoundingClientRect();
        if (within(at.top, at.bottom)) coming.push({ key: block.key, distance: at.bottom < seen.top ? seen.top - at.bottom : at.top > seen.bottom ? at.top - seen.bottom : 0 });
        continue;
      }
      const head = element.querySelector<HTMLElement>(`[${rowAttribute}="${CSS.escape(block.ids[0]!)}"]`);
      const foot = element.querySelector<HTMLElement>(`[${rowAttribute}="${CSS.escape(block.ids[block.ids.length - 1]!)}"]`);
      if (!head || !foot) continue;
      const a = head.getBoundingClientRect();
      const b = foot.getBoundingClientRect();
      // In the page's own pixels, whatever scales the page on the screen.
      const tall = foot.offsetTop + foot.offsetHeight - head.offsetTop;
      if (tall > 0) {
        heights.current.set(block.key, tall);
        measured += tall;
        measuredRows += block.ids.length;
      }
      if (within(Math.min(a.top, b.top), Math.max(a.bottom, b.bottom))) found.add(block.key);
    }
    if (measuredRows > 0) perRow.current = measured / measuredRows;
    coming.sort((a, b) => a.distance - b.distance);
    for (const one of coming.slice(0, cap)) found.add(one.key);
    return { near: found, more: coming.length > cap, resized };
  }, []);
  const settle = useCallback((next: ReadonlySet<string>, resized = false) => {
    const at = live.current.growing;
    setState((was) => (was.at !== at ? was : resized ? { ...was, near: next, sized: was.sized + 1 } : same(was.near, next) ? was : { ...was, near: next }));
  }, []);
  /*
   * A STEP KEEPS THE LIST'S HEIGHT WHILE IT IS DRAWN. A step takes the
   * rows of the blocks it lets go of out and puts each block's empty item,
   * as tall, in their place; the page ends as tall as it was, but WebKit,
   * laying that step out, holds the scroll to a shorter page on the way:
   * scrolled to the end of a long list, Safari jumped back up by the blocks
   * let go of (1,825 pixels on the gauntlet's Sessions), and its last row
   * never came clear of the foot. So the list is held at the height it
   * stood, the step drawn and laid out at once under the hold, and then let
   * go: nothing is laid out shorter than the page is.
   */
  const stepHoldingTheHeight = useCallback((step: () => void) => {
    const element = list.current;
    const was = element?.style.minHeight ?? "";
    if (element) element.style.minHeight = `${element.offsetHeight}px`;
    try {
      flushSync(step);
      // Laid out once while held, so nothing is ever laid out shorter.
      void element?.offsetHeight;
    } finally {
      if (element) element.style.minHeight = was;
    }
  }, []);
  // Once a frame, after a scroll or a step: what is near now.
  const frame = useRef(0);
  const ask = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const now = measure(BLOCKS_A_STEP);
      if (!now) return;
      // Measured at another size: every empty item drawn again at once, not held at the height it had.
      if (now.resized) flushSync(() => settle(now.near, true));
      else stepHoldingTheHeight(() => settle(now.near));
      if (now.more) ask();
    });
  }, [measure, settle, stepHoldingTheHeight]);
  useEffect(() => {
    if (all) return;
    // Any scroll at all, the window's or a box's the list is in.
    addEventListener("scroll", ask, { capture: true, passive: true });
    addEventListener("resize", ask);
    // The rows grown or shrunk where the window did not change: the text size, or the room the list is given.
    const element = list.current;
    const watch = element && typeof ResizeObserver === "function" ? new ResizeObserver(() => ask()) : null;
    if (element) watch?.observe(element);
    return () => {
      watch?.disconnect();
      removeEventListener("scroll", ask, { capture: true });
      removeEventListener("resize", ask);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [all, ask]);
  /*
   * After each draw: before the first paint of a list, what fills its
   * window is drawn at once, before anything is painted; after, the next
   * frame asks.
   */
  const painted = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (all) return;
    if (painted.current === growing) return ask();
    const now = measure(Infinity);
    if (now) settle(now.near, now.resized);
    const at = growing;
    requestAnimationFrame(() => (painted.current = at));
  });

  /*
   * FOUND, AND PRINTED, WHOLE. Cmd/Ctrl-F draws every row before the
   * browser's Find looks, and a press in the page after — Find is put away
   * — draws near the screen again, where the window is then. Printing draws
   * every row and, printed, near the screen again.
   */
  useEffect(() => {
    if (!windowed) return;
    const resume = () => {
      if (!finding.current) return;
      const now = measure(Infinity);
      if (now) settle(now.near, now.resized);
      setWhole((was) => (was.find ? { ...was, find: false } : was));
    };
    const key = (event: KeyboardEvent) => {
      const letter = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && !event.altKey && letter === "f") {
        flushSync(() => setWhole((was) => (was.find ? was : { ...was, find: true })));
        return;
      }
      // The keys Find is used with, and a key alone that says nothing yet.
      if (["meta", "control", "shift", "alt", "escape", "f3", "enter"].includes(letter) || ((event.metaKey || event.ctrlKey) && letter === "g")) return;
      resume();
    };
    const before = () => flushSync(() => setWhole((was) => (was.print ? was : { ...was, print: true })));
    const after = () => setWhole((was) => (was.print ? { ...was, print: false } : was));
    addEventListener("keydown", key, true);
    addEventListener("pointerdown", resume, true);
    addEventListener("beforeprint", before);
    addEventListener("afterprint", after);
    return () => {
      removeEventListener("keydown", key, true);
      removeEventListener("pointerdown", resume, true);
      removeEventListener("beforeprint", before);
      removeEventListener("afterprint", after);
    };
  }, [windowed, measure, settle]);

  const pinTo = useCallback((id: string) => {
    const at = live.current.growing;
    setState((was) => (was.at !== at || was.pin === id ? was : { ...was, pin: id }));
  }, []);
  const hands = useMemo<NearHands>(
    () => ({
      ref: (element) => {
        list.current = element;
      },
      onFocus: (event) => {
        const { rowAttribute } = live.current;
        const id = event.target instanceof Element ? event.target.closest(`[${rowAttribute}]`)?.getAttribute(rowAttribute) : null;
        if (id) pinTo(id);
      },
      reveal: (id) => flushSync(() => pinTo(id)),
    }),
    [pinTo],
  );
  return <>{children(rows, hands)}</>;
}

/** The arrows' moves along a list, by key, as `useChoosing` takes them. */
const STEPS: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Home: -Infinity, End: Infinity };

/** The record a key on a row's box sends the keyboard to, as `useChoosing` will: drawn first (`reveal`), should it be far. */
export function keyMovesTo(event: ReactKeyboardEvent<HTMLElement>, order: readonly string[]): string | undefined {
  const step = STEPS[event.key];
  const on = event.target instanceof HTMLInputElement ? event.target.getAttribute("data-graview-choose-box") : null;
  if (step === undefined || on === null || event.metaKey || event.ctrlKey || event.altKey) return undefined;
  const from = order.indexOf(on);
  if (from < 0) return undefined;
  return order[Math.max(0, Math.min(order.length - 1, Number.isFinite(step) ? from + step : step > 0 ? order.length - 1 : 0))];
}
