import { useEffect, type RefObject } from "react";

/**
 * WHAT THE KEYBOARD IS ON IS NEVER UNDER THE CONTROL OR THE BAR
 * (Graview HQ feature:f-focus-clear-of-the-level-bar; WCAG 2.4.11).
 *
 * The one face's control — Page · Nearby · Map, and the timeline beside it
 * — stands fixed at the window's bottom left, and the app's bar at its top,
 * both over the page. Tab moved to a link by the window's edge, the browser
 * scrolled it just into sight, and the control (or, going back, the bar)
 * stood over it.
 *
 * The bar spans the window, so whatever scrolls the page — the window, the
 * page held to a box, the panel at Nearby — keeps the room it stands in as
 * its scroll padding, and the browser brings what the keyboard reaches clear
 * of it. The control stands at one side: padding the whole width for it
 * moved what stands beside it (a room's composer, at the window's foot, rose
 * as it was pressed), so what the keyboard lands on is moved clear of the
 * control only where the control is over it, in the frame after it lands —
 * and clear of the bar too, where a browser brought it into sight under the
 * bar regardless. Both are measured where they stand now, so they follow the
 * control wherever it is lifted (a phone's safe area, a conversation's sheet
 * below), reach a link a view drew in its own shadow, and add nothing where
 * the face is not drawn. What a scroll does not carry (fixed to the window)
 * is left where it is. The page's last words can be scrolled clear of the
 * control by the room at its foot (`FootRoom`).
 */

/** The air kept between what the keyboard is on and the control or the bar. */
export const FOCUS_AIR = 8;

/**
 * The room the bar takes at the top of what scrolls the page, written on it
 * as a custom property beside its scroll padding, so what keeps a margin of
 * its own to clear the bar (a group's heading jumped to) counts only what
 * the padding does not already keep.
 */
export const BAR_ROOM_PROPERTY = "--graview-bar-room";

export interface Edges {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const over = (part: Edges, box: Edges) => part.left < box.right && part.right > box.left && part.top < box.bottom && part.bottom > box.top;

/** The room a scroller keeps at its top: as far as the bar reaches over it, with air. None where the bar stands above it. */
export function barRoom(scroller: Edges, bar: Edges | null): number {
  return bar && bar.bottom > bar.top && over(bar, scroller) ? Math.max(0, Math.ceil(bar.bottom - scroller.top + FOCUS_AIR)) : 0;
}

/**
 * How far to scroll what the keyboard is on (`box`) up, clear of the
 * control's parts that stand over it, with air: 0 where none does. Never so
 * far its top goes above `ceiling` (the bar's foot): a thing taller than the
 * room between them keeps its top in sight.
 */
export function clearOfControl(box: Edges, control: readonly Edges[], ceiling = 0): number {
  const under = control.filter((part) => over(part, box));
  if (under.length === 0) return 0;
  const need = Math.ceil(box.bottom - Math.min(...under.map((part) => part.top)) + FOCUS_AIR);
  return Math.max(0, Math.min(need, Math.floor(box.top - ceiling - FOCUS_AIR)));
}

/**
 * How far to scroll what the keyboard is on back down, clear of the bar
 * over it, with air: a negative scroll, 0 where the bar stands over none of
 * it. The browser keeps the bar's room as the page's scroll padding; this is
 * for what it brought into sight under the bar regardless.
 */
export function clearOfBar(box: Edges, bar: Edges | null): number {
  if (!bar || bar.bottom <= bar.top || !over(bar, box)) return 0;
  return Math.min(0, Math.floor(box.top - bar.bottom - FOCUS_AIR));
}

const edgesOf = (el: Element | null | undefined): Edges | null => {
  const r = el?.getBoundingClientRect();
  return r && r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
};

/** The control's own, the bar's and the boards': what the keyboard reaches there is theirs to place. */
const THEIRS = '[data-testid="altitude"], [data-graview-one-face-bar], [data-testid="one-place-boards"]';

/**
 * Keep the bar's room on what scrolls the page now — the document while the
 * page is read in the window's flow, the page's own element (`sheet`) once
 * it is held to a box or stands as the panel — and move what the keyboard
 * lands on clear of the control. Measured again as the control, the bar or
 * the window changes size, and as `again` changes (the level, and whether
 * the page is moving); the padding put back as it was when the face goes.
 */
export function useFocusClear({ control, sheet, bar, ownScroll, again }: { readonly control: RefObject<HTMLElement | null>; readonly sheet: RefObject<HTMLElement | null>; readonly bar: HTMLElement | null; readonly ownScroll: boolean; readonly again: unknown }): void {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const target = ownScroll ? sheet.current : document.documentElement;
    if (!target) return;
    const scrollerEdges = (): Edges | null => (ownScroll ? edgesOf(target) : { left: 0, top: 0, right: document.documentElement.clientWidth, bottom: document.documentElement.clientHeight });
    // A host's own padding stays: the room is the larger of it and the bar's.
    const was = target.style.scrollPaddingTop;
    let wrote = was;
    const roomWas = target.style.getPropertyValue(BAR_ROOM_PROPERTY);
    let roomWrote = roomWas;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const scroller = scrollerEdges();
      if (!scroller) return;
      const room = barRoom(scroller, edgesOf(bar));
      const top = room <= 0 ? was : was ? `max(${was}, ${room}px)` : `${room}px`;
      if (target.style.scrollPaddingTop !== top) target.style.scrollPaddingTop = top;
      wrote = target.style.scrollPaddingTop;
      const said = room > 0 ? `${room}px` : roomWas;
      if (target.style.getPropertyValue(BAR_ROOM_PROPERTY) !== said) {
        if (said) target.style.setProperty(BAR_ROOM_PROPERTY, said);
        else target.style.removeProperty(BAR_ROOM_PROPERTY);
      }
      roomWrote = target.style.getPropertyValue(BAR_ROOM_PROPERTY);
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    // And once more on the next frame: the panel's box is written in a frame of its own once a move ends, which resizes nothing.
    soon();
    const sized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(soon);
    if (bar) sized?.observe(bar);
    if (ownScroll) sized?.observe(target);
    window.addEventListener("resize", soon);

    /* Where the keyboard lands, once the browser has scrolled it into sight: moved clear of the bar or the control where either stands over it. */
    let landing = 0;
    /** What the keyboard was last seen on: a key that moved it nowhere new (typing, Space, an arrow scrolling) moves nothing. */
    let seen: Element | null = null;
    const landed = () => {
      landing = 0;
      let el = document.activeElement;
      while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
      const fresh = el !== seen;
      seen = el;
      if (!fresh || !el || el === document.body || el === document.documentElement) return;
      // Where the browser shows where the keyboard is: a press of the pointer is left where it pressed, so its click lands.
      try {
        if (!el.matches(":focus-visible")) return;
      } catch {
        // An engine that cannot say goes on.
      }
      const host = el.getRootNode() instanceof ShadowRoot ? (el.getRootNode() as ShadowRoot).host : el;
      if (host.closest(THEIRS) || (ownScroll && !target.contains(host))) return;
      const box = edgesOf(el);
      const holder = control.current;
      if (!box || !holder) return;
      const parts = [holder.querySelector("[data-graview-one-face-dock]"), ...holder.querySelectorAll("[data-graview-past-slot] > *")].flatMap((part) => edgesOf(part) ?? []);
      const scroller = scrollerEdges();
      const ceiling = Math.max(scroller?.top ?? 0, edgesOf(bar)?.bottom ?? 0);
      const under = clearOfBar(box, edgesOf(bar));
      const by = under < 0 ? under : clearOfControl(box, parts, ceiling);
      if (by === 0) return;
      const position = () => (ownScroll ? target.scrollTop : window.scrollY);
      const before = position();
      (ownScroll ? target : window).scrollBy({ top: by, behavior: "instant" as ScrollBehavior });
      const moved = position() - before;
      // What this scroll does not carry (fixed to the window, or in a box of its own that scrolls) stays where it was: only what the scroll moved is put back.
      if (Math.abs(moved) >= 1 && Math.abs((el.getBoundingClientRect().top ?? 0) - box.top) < 1) (ownScroll ? target : window).scrollBy({ top: -moved, behavior: "instant" as ScrollBehavior });
    };
    const focused = () => {
      if (!landing) landing = requestAnimationFrame(landed);
    };
    document.addEventListener("focusin", focused, true);
    // A move between two things inside one view's shadow says nothing to the document (its focus events stop at the view): the key that moved it does.
    document.addEventListener("keyup", focused, true);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      if (landing) cancelAnimationFrame(landing);
      sized?.disconnect();
      window.removeEventListener("resize", soon);
      document.removeEventListener("focusin", focused, true);
      document.removeEventListener("keyup", focused, true);
      // Put back as it was, unless something else has written it since.
      if (target.style.scrollPaddingTop === wrote) target.style.scrollPaddingTop = was;
      if (target.style.getPropertyValue(BAR_ROOM_PROPERTY) === roomWrote) {
        if (roomWas) target.style.setProperty(BAR_ROOM_PROPERTY, roomWas);
        else target.style.removeProperty(BAR_ROOM_PROPERTY);
      }
    };
  }, [control, sheet, bar, ownScroll, again]);
}
