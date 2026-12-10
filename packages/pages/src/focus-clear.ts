import { useEffect, type RefObject } from "react";

/**
 * WHAT THE KEYBOARD IS ON IS NEVER UNDER THE CONTROL OR THE BAR
 * (Graview HQ feature:f-focus-clear-of-the-level-bar; WCAG 2.4.11).
 *
 * The one face's control — Page · Nearby · Map, and the timeline beside it
 * — stands fixed at the window's bottom left, and the app's bar at its top,
 * both over the page. Tab moved to a link by the window's edge, the browser
 * scrolled it just into sight, and the control (or, going back, the bar)
 * stood over it. Whatever scrolls the page — the window, the page itself
 * held to a box, the panel at Nearby — keeps the room they stand in as its
 * scroll padding, so the browser brings what the keyboard reaches clear of
 * both, a link a view drew in its own shadow included. Measured where the
 * control stands now, so it follows the control wherever it is lifted (a
 * phone's safe area, a conversation's sheet below); none where the control
 * stands beside what scrolls rather than over it, and none where the face is
 * not drawn.
 */

/** The air kept between what the keyboard is on and the control or the bar. */
export const FOCUS_AIR = 8;

export interface Edges {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const over = (part: Edges, box: Edges) => part.left < box.right && part.right > box.left && part.top < box.bottom && part.bottom > box.top;

/**
 * The room a scroller keeps at its top and foot: from the lowest of the
 * bar's parts over it, and from the highest of the control's parts over it,
 * each with air. A part that stands beside the scroller, or past its edge,
 * takes none.
 */
export function scrollRoom(scroller: Edges, control: readonly Edges[], bar: Edges | null): { readonly top: number; readonly bottom: number } {
  const under = control.filter((part) => over(part, scroller));
  const bottom = under.length === 0 ? 0 : Math.max(0, Math.ceil(scroller.bottom - Math.min(...under.map((part) => part.top)) + FOCUS_AIR));
  const top = bar && bar.bottom > bar.top && over(bar, scroller) ? Math.max(0, Math.ceil(bar.bottom - scroller.top + FOCUS_AIR)) : 0;
  return { top, bottom };
}

const edgesOf = (el: Element | null | undefined): Edges | null => {
  const r = el?.getBoundingClientRect();
  return r && r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
};

/**
 * Keep the room on what scrolls the page now: the document while the page
 * is read in the window's flow, the page's own element (`sheet`) once it is
 * held to a box or stands as the panel. Measured again as the control, the
 * bar or the window changes size, as the root's style changes (where a
 * conversation's sheet lifts the control), and as `again` changes (the
 * level, and whether the page is moving); put back as it was when the face
 * goes.
 */
export function useFocusClear({ control, sheet, bar, ownScroll, again }: { readonly control: RefObject<HTMLElement | null>; readonly sheet: RefObject<HTMLElement | null>; readonly bar: HTMLElement | null; readonly ownScroll: boolean; readonly again: unknown }): void {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const target = ownScroll ? sheet.current : document.documentElement;
    if (!target) return;
    const was = { top: target.style.scrollPaddingTop, bottom: target.style.scrollPaddingBottom };
    let frame = 0;
    const measure = () => {
      frame = 0;
      const root = document.documentElement;
      const scroller: Edges | null = ownScroll ? edgesOf(target) : { left: 0, top: 0, right: root.clientWidth, bottom: root.clientHeight };
      const holder = control.current;
      if (!scroller || !holder) return;
      const parts = [holder.querySelector("[data-graview-one-face-dock]"), ...holder.querySelectorAll("[data-graview-past-slot] > *")].flatMap((el) => edgesOf(el) ?? []);
      const room = scrollRoom(scroller, parts, edgesOf(bar));
      const top = room.top > 0 ? `${room.top}px` : was.top;
      const bottom = room.bottom > 0 ? `${room.bottom}px` : was.bottom;
      if (target.style.scrollPaddingTop !== top) target.style.scrollPaddingTop = top;
      if (target.style.scrollPaddingBottom !== bottom) target.style.scrollPaddingBottom = bottom;
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    const sized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(soon);
    if (control.current) sized?.observe(control.current);
    if (bar) sized?.observe(bar);
    if (ownScroll) sized?.observe(target);
    // The root's style and marks: where a conversation's sheet or dock moves the control without resizing it.
    const marks = typeof MutationObserver === "undefined" ? null : new MutationObserver(soon);
    marks?.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "data-graview-talk-sheet", "data-graview-talk-docked"] });
    window.addEventListener("resize", soon);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      sized?.disconnect();
      marks?.disconnect();
      window.removeEventListener("resize", soon);
      target.style.scrollPaddingTop = was.top;
      target.style.scrollPaddingBottom = was.bottom;
    };
  }, [control, sheet, bar, ownScroll, again]);
}
