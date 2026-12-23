import { useEffect, useState, type RefObject } from "react";

/**
 * THE CONTROL STEPS ASIDE WHILE A PERSON READS ON (feature:f-derived-home-gallery-unframed).
 *
 * The level control stands over the foot of the window, and a page scrolled
 * under it had a row or two covered at every moment of the read, on a phone
 * and on a desk whose column starts left of the control's right edge. The
 * page's end already has room for it (`FootRoom`), so more room at the foot
 * would change nothing mid-page; it is the control that moves. A finger's or
 * a wheel's scroll toward the end slides it below the window, as a phone's
 * browser does its own bar, and the first scroll back, the page's end or its
 * top, the window turning, a pointer coming to the corner it stands in, or
 * the keyboard reaching it brings it back. A scroll a program makes (a link
 * to a part of the page, a test) leaves it where it is.
 */
export function useStepsAside(box: RefObject<HTMLElement | null>, on: boolean): boolean {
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
      // Only a person's scroll — a finger's or a wheel's, and the glide after it.
      if (Date.now() - touched > 1500) return;
      if (top - was > 6) setAside(true);
      else if (was - top > 6) setAside(false);
    };
    const reached = () => setAside(false);
    const control = box.current;
    // A pointer come to the corner the control stands in wants it: it is there again before the pointer arrives.
    const near = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const at = control?.getBoundingClientRect();
      if (at && event.clientX <= at.right + 48 && event.clientY >= window.innerHeight - at.height - 72) setAside(false);
    };
    window.addEventListener("touchstart", touch, { passive: true });
    window.addEventListener("touchmove", touch, { passive: true });
    window.addEventListener("wheel", touch, { passive: true });
    window.addEventListener("scroll", scrolled, { capture: true, passive: true });
    window.addEventListener("pointermove", near, { passive: true });
    window.addEventListener("resize", reached);
    control?.addEventListener("focusin", reached);
    return () => {
      window.removeEventListener("touchstart", touch);
      window.removeEventListener("touchmove", touch);
      window.removeEventListener("wheel", touch);
      window.removeEventListener("scroll", scrolled, { capture: true });
      window.removeEventListener("pointermove", near);
      window.removeEventListener("resize", reached);
      control?.removeEventListener("focusin", reached);
    };
  }, [box, on]);
  return aside;
}
