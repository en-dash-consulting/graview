import { createContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { GuestDeck, GuestStep } from "../protocol.js";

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
 * the frame is handed to the deck (`remote`), is told the deck is open and
 * which way to step, steps its own slides, and says which it is on.
 *
 * The view is drawn once, in the same element either way: a dialog that is
 * not open is drawn in the page's flow, so leaving and presenting again
 * neither starts its worker over nor loses where it stood.
 *
 * THE VIEW KNOWS AND SETS ITS SLIDE (Graview HQ
 * feature:f-present-mode-view-control). Where the deck stands — open or
 * left, the slide shown, of how many — is one `DeckLink`, handed to what is
 * drawn in it (`DeckContext`) and to whoever drew it (`onDeck`), and moved
 * by one `go`: the view's own `graview.present(slide)`, a thumbnail that
 * opens the deck on its slide, or a deck driven from outside. The control
 * — previous, the count, next, full screen, Leave — fades until the mouse
 * is near it, and shows whenever the keyboard is in it, on a touch, and
 * always where nothing can hover. A slide taller than the window scrolls
 * in the deck, never the page behind it. F, or the button, puts the page
 * full screen where the browser can (no button where it cannot); Escape
 * then leaves full screen first, and Leave leaves both.
 */

/**
 * A DECK THE HOST CANNOT REACH (Graview HQ feature:f-frame-view-present): a
 * frame's slides are in the frame's own document, so the frame steps them.
 * A frame drawn in a deck is handed to it (`remote`): the deck tells it
 * whether it is open and which way to step, rather than marking slides, and
 * is told the slide it is on, and Escape pressed in it (`heard`).
 */
export interface RemoteDeck {
  present(on: boolean): void;
  step(to: GuestStep): void;
}

/** What a frame in the deck says: the slide it shows, from 0, of how many, Escape pressed in it, and F. */
export interface DeckHears {
  slide(at: number, count: number): void;
  leave(): void;
  fullScreen(): void;
}

/**
 * A DECK, AS WHAT IS DRAWN IN IT AND WHOEVER DREW IT HOLD IT (Graview HQ
 * feature:f-present-mode-view-control): where it stands, and the one way to
 * move it — open (`presenting`) at `slide` from 0 or where it stood, go to
 * that slide while open, or leave.
 */
export interface DeckLink {
  readonly state: GuestDeck;
  /** `byView`: the view drawn in it asked (`graview.present`), which opens a deck a person left only once they have pressed in it since. */
  go(presenting: boolean, slide?: number, byView?: boolean): void;
}

/** The deck what is drawn in it stands in: null outside one. */
export const DeckContext = createContext<DeckLink | null>(null);

/** What the host keeps of a slide the deck is not on: drawn nowhere until it is stepped to. */
const SLIDE_RULE = "[data-slide]:not([data-graview-slide-on]){display:none!important}";
const STYLE_ID = "graview-present-style";
const CONTROLS = "[data-graview-present-controls]";
const PAGE_CSS = `dialog[data-graview-present]:not([open]){display:block;position:static;inset:auto;width:auto;height:auto;max-width:none;max-height:none;margin:0;padding:0;border:0;background:none;color:inherit;overflow:visible}
dialog[data-graview-present][open]{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;box-sizing:border-box;background:var(--graview-ground,Canvas);color:var(--graview-ink,CanvasText);overflow:auto;overscroll-behavior:contain;outline:none}
dialog[data-graview-present]::backdrop{background:var(--graview-ground,Canvas)}
html[data-graview-deck-open]{overflow:hidden}
dialog[data-graview-present]:not([open]) ${CONTROLS}{display:none}
${CONTROLS}{position:fixed;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));display:flex;gap:6px;align-items:center;font-size:0.875rem;color:var(--graview-ink-muted,GrayText);opacity:0;transition:opacity 0.2s ease}
${CONTROLS}:hover,${CONTROLS}:focus-within,${CONTROLS}[data-near]{opacity:1}
@media (hover:none){${CONTROLS}{opacity:1}}
@media (prefers-reduced-motion:reduce){${CONTROLS}{transition:none}}
${CONTROLS} button{font:inherit;color:var(--graview-ink,CanvasText);background:var(--graview-panel,Canvas);border:1px solid var(--graview-edge,GrayText);border-radius:6px;min-width:32px;min-height:32px;padding:2px 10px;cursor:pointer}
[data-graview-present-again]{display:flex;justify-content:flex-end;margin:0 0 8px}
[data-graview-present-again] button{font:inherit;font-size:0.875rem;color:var(--graview-ink,CanvasText);background:none;border:1px solid var(--graview-edge,GrayText);border-radius:6px;min-height:32px;padding:2px 12px;cursor:pointer}`;

function styleThePage(document: Document): void {
  const there = document.getElementById(STYLE_ID);
  if (there?.textContent === PAGE_CSS) return;
  const style = there ?? document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = PAGE_CSS;
  if (!there) document.head.appendChild(style);
}

const NEXT = new Set(["ArrowRight", "ArrowDown", "PageDown"]);
const BEFORE = new Set(["ArrowLeft", "ArrowUp", "PageUp"]);
/** How near the mouse is to the control, in CSS pixels, before it shows. */
const NEAR = 96;
/** How long the control shows after a touch, in ms. */
const TOUCHED_MS = 3_000;
/** How long after full screen ends an Escape is still the one that ended it, in ms: the browser may hand the page the key it took. */
const ESCAPE_TOOK_MS = 500;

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

/** Whether this page can go full screen at all: not on an iPhone, nor in a frame that was not allowed it. */
function fullScreenOffered(document: Document | undefined): boolean {
  return document?.fullscreenEnabled === true && typeof document.documentElement.requestFullscreen === "function";
}

export function Presenting({
  title,
  children,
  remote = null,
  heard,
  onDeck,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly remote?: RemoteDeck | null;
  readonly heard?: { current: DeckHears | null };
  /** Where the deck stands, each time it moves, with the way to move it: for whoever drew the deck. */
  readonly onDeck?: (deck: DeckLink) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(true);
  const [at, setAt] = useState(0);
  const [count, setCount] = useState(0);
  const [near, setNear] = useState(false);
  const [full, setFull] = useState(false);
  const [offered] = useState(() => fullScreenOffered(typeof document === "undefined" ? undefined : document));
  const sheet = useRef<CSSStyleSheet | null>(null);
  /* Whether the keyboard goes to Present once the deck is left: only when a person left it, not as the page goes. */
  const left = useRef(false);
  /* Where it is open now, read by what runs outside a render. */
  const open = useRef(on);
  open.current = on;
  /* A slide a frame is to be stepped to once it is told it is open: a step said before then is dropped. */
  const pending = useRef<number | null>(null);
  /* When full screen last ended: the Escape that ended it is not also a leave. */
  const fullEnded = useRef(-Infinity);
  const touched = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /* The exit from full screen that the deck asked for: its Escape guard is for the browser's own. */
  const endedByDeck = useRef(false);
  /* Whether a person left the deck, and has pressed or typed in what it draws since: what lets the view open it again. */
  const personLeft = useRef(false);
  const pressedSince = useRef(false);
  /* The dialog and its page, as drawn, for putting away once React has let go of the ref. */
  const kept = useRef<{ dialog: HTMLDialogElement | null; document: Document | null }>({ dialog: null, document: null });

  /* Each slide but the one the deck is on is drawn nowhere, again whenever the view draws. */
  const mark = useCallback(() => {
    const element = dialog.current;
    if (!element || remote) return;
    const { shadow, slides } = slidesIn(element);
    /* Counted where it draws slides: a view that draws a thumbnail grid once left, and its slides again as it opens, keeps the count it had meanwhile. */
    if (count !== slides.length && slides.length > 0) setCount(slides.length);
    if (slides.length > 0 && at > slides.length - 1) setAt(slides.length - 1);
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

  /* A frame's deck is told whether it is open, as it is handed over and as that changes, then sent to the slide it was opened at; and, out of the deck, that it is no deck, so a frame kept for a return opens as one again in the next. */
  useEffect(() => {
    remote?.present(on);
    if (remote && on && pending.current !== null) {
      remote.step(pending.current);
      pending.current = null;
    }
  }, [remote, on]);
  useEffect(() => (remote ? () => remote.present(false) : undefined), [remote]);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (element) styleThePage(element.ownerDocument);
    kept.current = { dialog: element, document: element?.ownerDocument ?? null };
  }, []);

  /* Open, full screen, with the keyboard on the deck; or left, with the keyboard on Present. The page behind it holds still while it is open. */
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const page = element.ownerDocument.documentElement;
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
    if (on) page.setAttribute("data-graview-deck-open", "");
    else page.removeAttribute("data-graview-deck-open");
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

  const shown = count > 0 ? Math.min(at, count - 1) : at;

  /* A slide stepped to starts at its top: a tall one scrolled down leaves the next one scrolled too. */
  useLayoutEffect(() => {
    const element = dialog.current;
    if (element?.open) element.scrollTop = 0;
  }, [shown]);

  /* Full screen as the browser says it, whoever ended it. */
  useEffect(() => {
    const document = dialog.current?.ownerDocument;
    if (!document || !offered) return;
    const changed = () => {
      /* The page's own full screen, never a video's on a slide. */
      const now = document.fullscreenElement === document.documentElement;
      if (!now && !endedByDeck.current) fullEnded.current = performance.now();
      endedByDeck.current = false;
      setFull(now);
      /* The page, gone full screen, is put over the top layer the deck is in (WebKit): the deck is opened again over it, the keyboard where it was. */
      const element = dialog.current;
      if (now && element?.open && typeof element.showModal === "function") {
        const had = document.activeElement;
        try {
          element.close();
          element.showModal();
        } catch {
          element.setAttribute("open", "");
        }
        if (had instanceof HTMLElement && had !== element && element.contains(had)) had.focus({ preventScroll: true });
        if (document.activeElement !== had || had === document.body) element.focus({ preventScroll: true });
      }
    };
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, [offered]);

  /* Put away with the page: a deck open in the top layer is never left behind it, nor the page left full screen or held still. */
  useEffect(
    () => () => {
      /* Read from what was kept as it was drawn: React has let go of the dialog's ref by now. */
      const element = kept.current.dialog;
      if (element?.open && typeof element.close === "function") element.close();
      const document = kept.current.document;
      document?.documentElement.removeAttribute("data-graview-deck-open");
      if (document?.fullscreenElement === document?.documentElement) void document?.exitFullscreen?.().catch(() => undefined);
      clearTimeout(touched.current);
    },
    [],
  );

  const outOfFullScreen = useCallback(() => {
    const document = dialog.current?.ownerDocument;
    if (document?.fullscreenElement !== document?.documentElement || !document) return;
    endedByDeck.current = true;
    void document.exitFullscreen().catch(() => undefined);
  }, []);
  const toggleFullScreen = useCallback(() => {
    const document = dialog.current?.ownerDocument;
    if (!document || !offered || !open.current) return;
    if (document.fullscreenElement === document.documentElement) outOfFullScreen();
    /* The page goes full screen, not the dialog (which may not): the deck is in the top layer over it. */ else void document.documentElement.requestFullscreen().catch(() => undefined);
  }, [offered, outOfFullScreen]);

  const leave = useCallback(() => {
    if (!open.current) return;
    left.current = true;
    personLeft.current = true;
    pressedSince.current = false;
    outOfFullScreen();
    setOn(false);
  }, [outOfFullScreen]);
  /* Escape, however it arrives: out of full screen first, where it is, then out of the deck. */
  const escape = useCallback(() => {
    const document = dialog.current?.ownerDocument;
    if (document && document.fullscreenElement === document.documentElement) return outOfFullScreen();
    if (performance.now() - fullEnded.current < ESCAPE_TOOK_MS) return;
    leave();
  }, [leave, outOfFullScreen]);

  const go = useCallback(
    (presenting: boolean, slide?: number, byView?: boolean) => {
      if (!presenting) return leave();
      /* A person who left is not put back in the deck by the view alone: only once they have pressed or typed in it since. */
      /* A press in a frame reaches no listener here: the keyboard gone into it says a person is there. */
      const inside = dialog.current?.contains(dialog.current.ownerDocument.activeElement) === true;
      if (byView && !open.current && personLeft.current && !pressedSince.current && !inside) return;
      if (slide !== undefined && Number.isInteger(slide) && slide >= 0) {
        const to = count > 0 ? Math.min(slide, count - 1) : slide;
        setAt(to);
        if (remote) {
          if (open.current) remote.step(to);
          else pending.current = to;
        }
      }
      setOn(true);
    },
    [count, remote, leave],
  );

  const state = useMemo<GuestDeck>(() => ({ presenting: on, slide: shown, slides: count }), [on, shown, count]);
  const link = useMemo<DeckLink>(() => ({ state, go }), [state, go]);
  const told = useRef(onDeck);
  told.current = onDeck;
  useEffect(() => {
    told.current?.(link);
  }, [link]);

  /* What the frame says reaches the deck, read as it says it. */
  useEffect(() => {
    if (!heard) return;
    const hears: DeckHears = {
      slide(where, of) {
        setCount(of);
        setAt(where);
      },
      leave() {
        /* The keyboard was in the frame: back on the deck first, so it goes on to Present rather than falling to the body as the deck closes. */
        if (!dialog.current?.ownerDocument.fullscreenElement) dialog.current?.focus({ preventScroll: true });
        escape();
      },
      fullScreen: toggleFullScreen,
    };
    heard.current = hears;
    return () => {
      if (heard.current === hears) heard.current = null;
    };
  }, [heard, escape, toggleFullScreen]);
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
      escape();
      return;
    }
    if (typing(native)) return;
    if ((event.key === "f" || event.key === "F") && offered) {
      event.preventDefault();
      toggleFullScreen();
      return;
    }
    const by = NEXT.has(event.key) ? 1 : BEFORE.has(event.key) ? -1 : event.key === "Home" ? "first" : event.key === "End" ? "last" : undefined;
    if (by === undefined) return;
    event.preventDefault();
    step(by);
  };

  /* The control shows as the mouse comes near it, and for a while after a touch. */
  const nearNow = (want: boolean) => setNear((was) => (was === want ? was : want));
  const onPointer = (event: ReactPointerEvent<HTMLDialogElement>) => {
    if (!on) return;
    if (event.pointerType === "touch") {
      if (event.type !== "pointerdown") return;
      nearNow(true);
      clearTimeout(touched.current);
      touched.current = setTimeout(() => nearNow(false), TOUCHED_MS);
      return;
    }
    const box = controls.current?.getBoundingClientRect();
    if (!box) return;
    const dx = Math.max(box.left - event.clientX, 0, event.clientX - box.right);
    const dy = Math.max(box.top - event.clientY, 0, event.clientY - box.bottom);
    nearNow(Math.hypot(dx, dy) <= NEAR);
  };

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
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        /* A person pressing, typing or moving the keyboard into what it draws (a frame's too): the view may open it again. */
        onPointerDownCapture={() => (pressedSince.current = true)}
        onKeyDownCapture={() => (pressedSince.current = true)}
        onFocusCapture={() => (pressedSince.current = true)}
        onPointerLeave={(event) => {
          if (event.pointerType !== "touch") nearNow(false);
        }}
        onCancel={(event) => {
          // Escape, as the browser says it: left as a press of Escape is.
          event.preventDefault();
          escape();
        }}
      >
        <DeckContext.Provider value={link}>{children}</DeckContext.Provider>
        <div ref={controls} data-graview-present-controls="" data-near={near ? "" : undefined}>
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
          {offered ? (
            <button type="button" data-testid="present-full-screen" aria-pressed={full} aria-keyshortcuts="F" onClick={toggleFullScreen}>
              Full screen
            </button>
          ) : null}
          <button type="button" data-testid="present-leave" onClick={leave}>
            Leave
          </button>
        </div>
      </dialog>
    </>
  );
}
