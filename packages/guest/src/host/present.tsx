import { createContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import type { GuestStep } from "../protocol.js";

/*
 * A VIEW THAT PRESENTS (Graview HQ feature:f-places-and-views-by-role): a
 * deck drawn as a view, whose manifest says `present: true`. Its place
 * opens full screen — the page's own dialog, in the top layer, so no bar,
 * no title and no add form is over or under it — and shows one slide at a
 * time: each element the view marks `data-slide`. ArrowRight, ArrowDown and
 * PageDown step to the next, ArrowLeft, ArrowUp and PageUp to the one
 * before, Home and End to the first and the last; Escape leaves for the
 * place drawn as any is, where Present opens it again. The keyboard is on
 * the deck while it is open and on Present once it is left, never on the
 * page's body.
 *
 * A frame view that presents (Graview HQ feature:f-frame-view-present) is
 * drawn in the same deck, but its slides are in the frame's own document:
 * the frame attaches itself (`PresentDeck`), is told the deck is open and
 * which way to step, steps its own slides, and says which it is on.
 *
 * The view is drawn once, in the same element either way: a dialog that is
 * not open is drawn in the page's flow, so leaving and presenting again
 * neither starts its worker over nor loses where it stood.
 */

/**
 * A DECK THE HOST CANNOT REACH (Graview HQ feature:f-frame-view-present): a
 * frame's slides are in the frame's own document, so the frame steps them.
 * A frame drawn inside a deck attaches itself here; the deck then tells it
 * whether it is open and which way to step, rather than marking slides,
 * and takes the slide it is on, and Escape pressed in it, from what it says.
 */
export interface RemoteDeck {
  present(on: boolean): void;
  step(to: GuestStep): void;
}

export interface PresentDeckContext {
  /** A frame in the deck: told from now on. Returns the detach. */
  attach(remote: RemoteDeck): () => void;
  /** The slide the frame shows, from 0, of how many. */
  slide(at: number, count: number): void;
  /** Escape was pressed in the frame. */
  leave(): void;
}

export const PresentDeck = createContext<PresentDeckContext | null>(null);

/** What the host keeps of a slide the deck is not on: drawn nowhere until it is stepped to. */
const SLIDE_RULE = "[data-slide]:not([data-graview-slide-on]){display:none!important}";
const STYLE_ID = "graview-present-style";
const PAGE_CSS = `dialog[data-graview-present]:not([open]){display:block;position:static;inset:auto;width:auto;height:auto;max-width:none;max-height:none;margin:0;padding:0;border:0;background:none;color:inherit;overflow:visible}
dialog[data-graview-present][open]{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;box-sizing:border-box;background:var(--graview-ground,Canvas);color:var(--graview-ink,CanvasText);overflow:auto;outline:none}
dialog[data-graview-present]::backdrop{background:var(--graview-ground,Canvas)}
dialog[data-graview-present]:not([open]) [data-graview-present-controls]{display:none}
[data-graview-present-controls]{position:fixed;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));display:flex;gap:6px;align-items:center;font-size:0.875rem;color:var(--graview-ink-muted,GrayText)}
[data-graview-present-controls] button{font:inherit;color:var(--graview-ink,CanvasText);background:var(--graview-panel,Canvas);border:1px solid var(--graview-edge,GrayText);border-radius:6px;min-width:32px;min-height:32px;padding:2px 10px;cursor:pointer}
[data-graview-present-again]{display:flex;justify-content:flex-end;margin:0 0 8px}
[data-graview-present-again] button{font:inherit;font-size:0.875rem;color:var(--graview-ink,CanvasText);background:none;border:1px solid var(--graview-edge,GrayText);border-radius:6px;min-height:32px;padding:2px 12px;cursor:pointer}`;

function styleThePage(document: Document): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = PAGE_CSS;
  document.head.appendChild(style);
}

const NEXT = new Set(["ArrowRight", "ArrowDown", "PageDown"]);
const BEFORE = new Set(["ArrowLeft", "ArrowUp", "PageUp"]);

/** Whether a key is the person's typing in a field the deck drew, which a step must not take. */
function typing(event: KeyboardEvent): boolean {
  const at = event.composedPath()[0];
  if (!(at instanceof Element)) return false;
  return at.matches("input, textarea, select") || (at instanceof HTMLElement && at.isContentEditable);
}

/** The view's own region and its slides, read where the host drew them. */
function slidesIn(dialog: HTMLElement): { readonly shadow: ShadowRoot | null; readonly slides: readonly Element[] } {
  const shadow = dialog.querySelector<HTMLElement>("[data-worker-view]")?.shadowRoot ?? null;
  return { shadow, slides: shadow ? [...shadow.querySelectorAll("[data-slide]")] : [] };
}

export function Presenting({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const [on, setOn] = useState(true);
  const [at, setAt] = useState(0);
  const [count, setCount] = useState(0);
  const sheet = useRef<CSSStyleSheet | null>(null);
  /* Whether the keyboard goes to Present once the deck is left: only when a person left it, not as the page goes. */
  const left = useRef(false);
  /* A frame's deck, which steps its own slides (`PresentDeck`). */
  const [remote, setRemote] = useState<RemoteDeck | null>(null);

  /* Each slide but the one the deck is on is drawn nowhere, again whenever the view draws. */
  const mark = useCallback(() => {
    const element = dialog.current;
    if (!element || remote) return;
    const { shadow, slides } = slidesIn(element);
    if (count !== slides.length) setCount(slides.length);
    const shown = Math.min(at, Math.max(0, slides.length - 1));
    slides.forEach((slide, index) => {
      const want = on && index === shown;
      if (want !== slide.hasAttribute("data-graview-slide-on")) {
        if (want) slide.setAttribute("data-graview-slide-on", "");
        else slide.removeAttribute("data-graview-slide-on");
      }
    });
    if (!shadow) return;
    if (!sheet.current && typeof CSSStyleSheet === "function" && "replaceSync" in CSSStyleSheet.prototype) {
      sheet.current = new CSSStyleSheet();
      sheet.current.replaceSync(SLIDE_RULE);
    }
    const one = sheet.current;
    if (!one || !("adoptedStyleSheets" in shadow)) return;
    const has = shadow.adoptedStyleSheets.includes(one);
    if (on && !has) shadow.adoptedStyleSheets = [...shadow.adoptedStyleSheets, one];
    if (!on && has) shadow.adoptedStyleSheets = shadow.adoptedStyleSheets.filter((other) => other !== one);
    /* The keyboard on something in a slide stepped away from would fall to the page's body: it goes to the deck. */
    const focused = shadow.activeElement?.closest("[data-slide]");
    if (on && focused && !focused.hasAttribute("data-graview-slide-on")) element.focus({ preventScroll: true });
  }, [on, at, count, remote]);

  /* A frame's deck is told whether it is open, as it attaches and as that changes. */
  useEffect(() => {
    remote?.present(on);
  }, [remote, on]);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (element) styleThePage(element.ownerDocument);
  }, []);

  /* Open, full screen, with the keyboard on the deck; or left, with the keyboard on Present. */
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (on && !element.open) {
      try {
        element.showModal();
      } catch {
        element.setAttribute("open", "");
      }
      element.focus({ preventScroll: true });
    } else if (!on && element.open) {
      element.close();
    }
    if (!on && left.current) {
      left.current = false;
      again.current?.focus();
    }
  }, [on]);

  /* The slides as the view draws them, followed as it draws again: marked before the page is painted, so no slide but one is ever seen. */
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    mark();
    let watched: ShadowRoot | null = null;
    const observer = new MutationObserver(() => {
      const { shadow } = slidesIn(element);
      if (shadow && shadow !== watched) {
        watched = shadow;
        observer.observe(shadow, { childList: true, subtree: true });
      }
      mark();
    });
    observer.observe(element, { childList: true, subtree: true });
    const { shadow } = slidesIn(element);
    if (shadow) {
      watched = shadow;
      observer.observe(shadow, { childList: true, subtree: true });
    }
    return () => observer.disconnect();
  }, [mark]);

  /* Put away with the page: a deck open in the top layer is never left behind it. */
  useEffect(
    () => () => {
      const element = dialog.current;
      if (element?.open) element.close();
    },
    [],
  );

  const leave = useCallback(() => {
    left.current = true;
    setOn(false);
  }, []);
  const deck = useMemo<PresentDeckContext>(
    () => ({
      attach(one) {
        setRemote(one);
        return () => setRemote((was) => (was === one ? null : was));
      },
      slide(where, of) {
        setCount(of);
        setAt(where);
      },
      leave() {
        /* The keyboard was in the frame: back on the deck first, so it goes on to Present rather than falling to the body as the deck closes. */
        dialog.current?.focus({ preventScroll: true });
        leave();
      },
    }),
    [leave],
  );
  const step = useCallback(
    (by: number | "first" | "last") => {
      if (remote) {
        remote.step(by === "first" || by === "last" ? by : by > 0 ? "next" : "previous");
        return;
      }
      const element = dialog.current;
      const total = element ? slidesIn(element).slides.length : count;
      if (total === 0) return;
      setAt((was) => (by === "first" ? 0 : by === "last" ? total - 1 : Math.max(0, Math.min(total - 1, was + by))));
    },
    [count, remote],
  );

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
    if (!on || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const native = event.nativeEvent;
    if (event.key === "Escape") {
      event.preventDefault();
      leave();
      return;
    }
    if (typing(native)) return;
    const by = NEXT.has(event.key) ? 1 : BEFORE.has(event.key) ? -1 : event.key === "Home" ? "first" : event.key === "End" ? "last" : undefined;
    if (by === undefined) return;
    event.preventDefault();
    step(by);
  };

  const shown = Math.min(at, Math.max(0, count - 1));
  return (
    <>
      {on ? null : (
        <div data-graview-present-again="">
          <button ref={again} type="button" data-testid="present-again" onClick={() => setOn(true)}>
            Present
          </button>
        </div>
      )}
      <dialog
        ref={dialog}
        data-graview-present=""
        data-graview-presenting={on ? "" : undefined}
        aria-label={title}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        onCancel={(event) => {
          // Escape, as the browser says it: left as a press of Escape is.
          event.preventDefault();
          leave();
        }}
      >
        <PresentDeck.Provider value={deck}>{children}</PresentDeck.Provider>
        <div data-graview-present-controls="">
          {/* Never disabled: a button disabled under the keyboard would leave it on the page's body. */}
          <button type="button" aria-label="Previous slide" onClick={() => step(-1)} aria-disabled={count === 0 || shown === 0}>
            ‹
          </button>
          <span data-testid="present-count" aria-live="polite">
            {count > 0 ? `${shown + 1} / ${count}` : ""}
          </span>
          <button type="button" aria-label="Next slide" onClick={() => step(1)} aria-disabled={count === 0 || shown >= count - 1}>
            ›
          </button>
          <button type="button" data-testid="present-leave" onClick={leave}>
            Leave
          </button>
        </div>
      </dialog>
    </>
  );
}
