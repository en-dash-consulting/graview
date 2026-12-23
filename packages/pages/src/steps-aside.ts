import { useEffect, useState, type RefObject } from "react";

/**
 * THE CONTROL STEPS ASIDE WHILE A FINGER READS ON (feature:f-derived-home-gallery-unframed).
 *
 * On a phone the level control stands over the foot of the window, and a
 * page scrolled under it had a row or two covered at every moment of the
 * read. The page's end already has room for it (`FootRoom`), so more room
 * at the foot would change nothing mid-page; it is the control that moves.
 * A finger's scroll toward the end slides it below the window, as a
 * phone's browser does its own bar, and the first scroll back, the page's
 * end or its top, or the keyboard reaching it, brings it back. A scroll a
 * program makes (a link to a part of the page, a test) leaves it where it
 * is, and so does any width wider than a phone.
 */
export function useStepsAside(box: RefObject<HTMLElement | null>, on: boolean, phone: number): boolean {
  const [aside, setAside] = useState(false);
  useEffect(() => {
    if (!on) {
      setAside(false);
      return undefined;
    }
    let touched = -Infinity;
    const tops = new WeakMap<object, number>();
    const touch = () => {
      touched = Date.now();
    };
    const scrolled = (event: Event) => {
      const scroller = event.target === document ? document.scrollingElement : event.target;
      if (!(scroller instanceof Element)) return;
      const top = scroller.scrollTop;
      const was = tops.get(scroller);
      tops.set(scroller, top);
      if (was === undefined) return;
      if (top <= 0 || scroller.scrollHeight - scroller.clientHeight - top < 4) return setAside(false);
      // Only a finger's scroll, and the glide after it, at a phone's width.
      if (Date.now() - touched > 1500 || window.innerWidth > phone) return;
      if (top - was > 6) setAside(true);
      else if (was - top > 6) setAside(false);
    };
    const reached = () => setAside(false);
    const control = box.current;
    window.addEventListener("touchstart", touch, { passive: true });
    window.addEventListener("touchmove", touch, { passive: true });
    window.addEventListener("scroll", scrolled, { capture: true, passive: true });
    // A phone turned, or a window widened: it comes back rather than wait for the top or the end.
    window.addEventListener("resize", reached);
    control?.addEventListener("focusin", reached);
    return () => {
      window.removeEventListener("touchstart", touch);
      window.removeEventListener("touchmove", touch);
      window.removeEventListener("scroll", scrolled, { capture: true });
      window.removeEventListener("resize", reached);
      control?.removeEventListener("focusin", reached);
    };
  }, [box, on, phone]);
  return aside;
}
