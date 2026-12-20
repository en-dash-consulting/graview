import { createContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { GuestDeck, GuestStep } from "../protocol.js";
import { openPresenterView, presenterPair, useDeckTogether, useOpenerPair, useSightTotal, usePresenterPair, type DeckTogether, type DeckView } from "./together.js";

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

/**
 * What the host keeps of a slide the deck is not on: drawn nowhere until it is stepped to; and of a build step
 * not yet stepped to on the slide it is on: its room kept, drawn nowhere (Graview HQ feature:f-present-lead-and-follow).
 */
const SLIDE_RULE = "[data-slide]:not([data-graview-slide-on]){display:none!important}[data-slide][data-graview-slide-on] [data-build]:not([data-graview-built]){visibility:hidden!important}";
/** A slide's speaker notes are for the presenter view alone: drawn nowhere in the view itself. */
const NOTES_RULE = "[data-notes]{display:none!important}";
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
[data-graview-present-again] button{font:inherit;font-size:0.875rem;color:var(--graview-ink,CanvasText);background:none;border:1px solid var(--graview-edge,GrayText);border-radius:6px;min-height:32px;padding:2px 12px;cursor:pointer}
${CONTROLS} [data-graview-present-together]{max-width:16rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
[data-graview-presenter-layout]{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:16px;height:100%;box-sizing:border-box;padding:16px}
[data-graview-presenter-current]{min-width:0;overflow:auto;border:1px solid var(--graview-edge,GrayText);border-radius:8px}
[data-graview-presenter-aside]{min-width:0;overflow:auto;display:flex;flex-direction:column;gap:12px;padding-bottom:56px}
[data-graview-presenter-aside] [data-graview-presenter-label]{margin:0;font-size:0.8125rem;color:var(--graview-ink-muted,GrayText)}
[data-graview-presenter-next]{position:relative;aspect-ratio:16/10;overflow:hidden;border:1px solid var(--graview-edge,GrayText);border-radius:8px}
[data-graview-presenter-notes]{margin:0;white-space:pre-line;font-size:1.125rem;line-height:1.5}
[data-graview-presenter-timer]{margin:0;font-size:2rem;font-variant-numeric:tabular-nums}
[data-graview-presenter-aside] button{font:inherit;color:var(--graview-ink,CanvasText);background:var(--graview-panel,Canvas);border:1px solid var(--graview-edge,GrayText);border-radius:6px;min-height:32px;padding:2px 10px;cursor:pointer;align-self:flex-start}
@media (max-width:700px){[data-graview-presenter-layout]{grid-template-columns:1fr;height:auto}}`;
/** The next slide as the presenter view shows it: the view's own styles, a quarter of the size. */
const PREVIEW_CSS = ":host{display:block}[data-graview-view-root]{width:400%;transform:scale(0.25);transform-origin:0 0}";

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
/** How long after a frame's deck is sent a slide what it says is still that send's echo, in ms. */
const FRAME_ECHO_MS = 500;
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

/** How many build steps a slide has: each element in it the view marks `data-build`, in the order drawn. */
const buildsOf = (slide: Element | undefined): number => (slide ? slide.querySelectorAll("[data-build]").length : 0);

/** The names the view gives its slides (`data-slide="intro"`), or null where it names none. */
function namesOf(slides: readonly Element[]): readonly string[] | null {
  const names = slides.map((slide) => slide.getAttribute("data-slide") ?? "");
  return names.some((name) => name !== "") ? names : null;
}

/** A presenter view's time, as a clock says it: 4:05, 1:02:09. */
function clock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds % 60)}` : `${minutes}:${two(seconds % 60)}`;
}

/**
 * PACE AGAINST PLANNED MINUTES (Graview HQ feature:f-present-lead-and-follow):
 * each slide's `data-minutes`, summed up to the slide shown, against the
 * time since the timer started. Null where no slide plans any.
 */
export function paceOf(minutes: readonly number[], shown: number, elapsedMs: number): string | null {
  const planned = minutes.reduce((sum, one) => sum + one, 0);
  if (planned <= 0) return null;
  const before = minutes.slice(0, shown).reduce((sum, one) => sum + one, 0);
  const through = before + (minutes[shown] ?? 0);
  const elapsed = elapsedMs / 60_000;
  const said = (by: number) => `${Math.max(1, Math.round(by))} min`;
  if (elapsed < before) return `${said(before - elapsed)} ahead of ${planned} planned`;
  if (elapsed > through) return `${said(elapsed - through)} behind ${planned} planned`;
  return `On pace for ${planned} planned`;
}

/** The next slide drawn small, as the view styles it, where nothing in it can be pressed or reached by the keyboard. */
function drawPreview(host: HTMLElement, source: ShadowRoot | null, slide: Element | undefined, own: readonly (CSSStyleSheet | null)[]): void {
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
  if (!host.hasAttribute("inert")) host.setAttribute("inert", "");
  const document = host.ownerDocument;
  const scale = document.createElement("style");
  scale.textContent = PREVIEW_CSS;
  const root = document.createElement("div");
  root.setAttribute("data-graview-view-root", "");
  if (slide) {
    const copy = slide.cloneNode(true) as Element;
    copy.setAttribute("data-graview-slide-on", "");
    copy.querySelectorAll("[data-build]").forEach((step) => step.setAttribute("data-graview-built", ""));
    copy.querySelectorAll("[data-notes]").forEach((notes) => notes.remove());
    /* A preview plays nothing. */
    copy.querySelectorAll("video, audio").forEach((media) => media.removeAttribute("autoplay"));
    root.append(copy);
  }
  const styles = source ? [...source.children].filter((child) => child.tagName === "STYLE").map((style) => style.cloneNode(true)) : [];
  shadow.replaceChildren(...styles, scale, root);
  if (source && "adoptedStyleSheets" in shadow) shadow.adoptedStyleSheets = source.adoptedStyleSheets.filter((sheet) => !own.includes(sheet));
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
  name,
  drawn,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly remote?: RemoteDeck | null;
  readonly heard?: { current: DeckHears | null };
  /** Where the deck stands, each time it moves, with the way to move it: for whoever drew the deck. */
  readonly onDeck?: (deck: DeckLink) => void;
  /** The view's name: what people presenting the same deck lead and follow by (Graview HQ feature:f-present-lead-and-follow). */
  readonly name?: string;
  /** The view drawn in it, its manifest: which of its slides' names those presenting with it are told (together.ts). */
  readonly drawn?: DeckView;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(true);
  const [at, setAt] = useState(0);
  /* Where some may not see some records, each slide is shown whole and a key steps a slide. */
  const total = useSightTotal(drawn);
  const [count, setCount] = useState(0);
  /* The build steps shown on the slide the deck is on (Graview HQ feature:f-present-lead-and-follow). */
  const [build, setBuild] = useState(0);
  /* The names the view gives its slides, by what they say, for a follower to find the lead's slide by. */
  const [names, setNames] = useState<readonly string[] | null>(null);
  /* A presenter view (in the window its deck opened), what it shows beside the slide, and the presenter views this deck opened. */
  const [presenter] = useState(() => (remote ? null : presenterPair(name)));
  const [beside, setBeside] = useState<{ readonly notes: string | null; readonly next: boolean; readonly minutes: readonly number[] }>({ notes: null, next: false, minutes: [] });
  const [pairs, setPairs] = useState<readonly string[]>([]);
  const preview = useRef<HTMLDivElement>(null);
  const notesSheet = useRef<CSSStyleSheet | null>(null);
  const paired = usePresenterPair(presenter);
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
  /* How many times a person, or the lead they follow, has moved it: what is said of where it stands moves with it (together.ts). */
  const stepsMade = useRef(0);
  /*
   * WHERE THE PERSON'S OWN STEPS PUT IT: a step's own end, worked out here,
   * never where what is drawn in it says it went. A move of the view's own
   * (its `graview.present`, a frame's own keys) leaves it `unsure`, and a
   * step on or back from there is no place of the person's own until one
   * that names its end (first, last, a slide followed or opened at) is.
   * A slide a press: its build steps are the view's to count, so they are
   * shown here and never said.
   */
  const own = useRef<{ slide: number; unsure: boolean }>({ slide: 0, unsure: false });
  /* Drawn again with each, whatever else moves: a frame's deck moves only once the frame has said so. */
  const [, setOwnSteps] = useState(0);
  const ownStep = useCallback((slide: number) => {
    own.current = { slide, unsure: false };
    stepsMade.current += 1;
    setOwnSteps((was) => was + 1);
  }, []);
  const acted = useCallback(() => {
    pressedSince.current = true;
  }, []);
  /* The dialog and its page, as drawn, for putting away once React has let go of the ref. */
  const kept = useRef<{ dialog: HTMLDialogElement | null; document: Document | null }>({ dialog: null, document: null });

  /* Each slide but the one the deck is on is drawn nowhere, again whenever the view draws. */
  const mark = useCallback(() => {
    const element = dialog.current;
    if (!element || remote) return;
    const { shadow, slides } = slidesIn(element);
    /* Counted where it draws slides: a view that draws a thumbnail grid once left, and its slides again as it opens, keeps the count it had meanwhile. */
    if (count !== slides.length && slides.length > 0) {
      /* Another count drawn after the first: a step on from there is no place of the person's own until one names its end. */
      if (count > 0) own.current = { ...own.current, unsure: true };
      setCount(slides.length);
    }
    /* Moved by what the view drew, not by a step: no place of the person's own. */
    if (slides.length > 0 && at > slides.length - 1) {
      own.current = { ...own.current, unsure: true };
      setAt(slides.length - 1);
    }
    const shown = Math.min(at, Math.max(0, slides.length - 1));
    slides.forEach((slide, index) => {
      const want = on && index === shown;
      if (want !== slide.hasAttribute("data-graview-slide-on")) {
        if (want) slide.setAttribute("data-graview-slide-on", "");
        else slide.removeAttribute("data-graview-slide-on");
      }
    });
    /* The build steps stepped to on the slide shown; the rest keep their room, unseen. Where sight is not total, the slide whole. */
    const steps = slides[shown] ? [...slides[shown].querySelectorAll("[data-build]")] : [];
    if (total && slides.length > 0 && build > steps.length) setBuild(steps.length);
    steps.forEach((step, index) => {
      const want = !total || index < build;
      if (want !== step.hasAttribute("data-graview-built")) {
        if (want) step.setAttribute("data-graview-built", "");
        else step.removeAttribute("data-graview-built");
      }
    });
    if (slides.length > 0) {
      const named = namesOf(slides);
      setNames((was) => (was?.join("\u0000") === named?.join("\u0000") ? was : named));
    }
    /* A presenter view: the slide's notes, whether there is a next slide and how it looks, and the minutes each slide plans. */
    if (presenter && slides.length > 0) {
      const notes = slides[shown]?.querySelector("[data-notes]")?.textContent?.trim() || null;
      const minutes = slides.map((slide) => {
        const planned = Number(slide.getAttribute("data-minutes"));
        return Number.isFinite(planned) && planned > 0 ? planned : 0;
      });
      const next = shown + 1 < slides.length;
      setBeside((was) => (was.notes === notes && was.next === next && was.minutes.join() === minutes.join() ? was : { notes, next, minutes }));
      if (preview.current) drawPreview(preview.current, shadow, slides[shown + 1], [sheet.current, notesSheet.current]);
    }
    if (!shadow) return;
    if (!sheet.current && typeof CSSStyleSheet === "function" && "replaceSync" in CSSStyleSheet.prototype) {
      sheet.current = new CSSStyleSheet();
      sheet.current.replaceSync(SLIDE_RULE);
      notesSheet.current = new CSSStyleSheet();
      notesSheet.current.replaceSync(NOTES_RULE);
    }
    const one = sheet.current;
    if (!one || !("adoptedStyleSheets" in shadow)) return;
    /* Notes are never drawn in the view, in the deck or out of it. */
    const notesRule = notesSheet.current;
    if (notesRule && !shadow.adoptedStyleSheets.includes(notesRule)) shadow.adoptedStyleSheets = [...shadow.adoptedStyleSheets, notesRule];
    const has = shadow.adoptedStyleSheets.includes(one);
    if (on && !has) shadow.adoptedStyleSheets = [...shadow.adoptedStyleSheets, one];
    if (!on && has) shadow.adoptedStyleSheets = shadow.adoptedStyleSheets.filter((other) => other !== one);
    /* The keyboard on something in a slide stepped away from would fall to the page's body: it goes to the deck. */
    const focused = shadow.activeElement?.closest("[data-slide]");
    if (on && focused && !focused.hasAttribute("data-graview-slide-on")) element.focus({ preventScroll: true });
  }, [on, at, count, remote, build, presenter, total]);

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

  /* Where the deck stands now, read by what runs outside a render: a step works out the next slide and build step from both. */
  const where = useRef({ at: shown, build });
  where.current = { at: shown, build };
  const countNow = useRef(count);
  countNow.current = count;
  /* The slide a frame's deck was last sent to as following, so the slide it then says is not taken for a step of this person's own. */
  const sentFrame = useRef<{ readonly slide: number; readonly at: number } | null>(null);
  /* Presenting together, read by what is made before it (Graview HQ feature:f-present-lead-and-follow). */
  const togetherNow = useRef<DeckTogether | null>(null);

  /* Moved as following, or as its presenter view's opener says: never a step of this person's own. */
  const moveTo = useCallback(
    (slide: number, built: number) => {
      const to = count > 0 ? Math.min(slide, count - 1) : slide;
      ownStep(to);
      setAt(to);
      setBuild(remote ? 0 : built);
      if (remote) {
        sentFrame.current = { slide: to, at: performance.now() };
        if (open.current) remote.step(to);
        else pending.current = to;
      }
    },
    [count, remote, ownStep],
  );

  const go = useCallback(
    (presenting: boolean, slide?: number, byView?: boolean) => {
      if (!presenting) return leave();
      /* A person who left is not put back in the deck by the view alone: only once they have pressed or typed in it since. */
      /* A press in a frame reaches no listener here: the keyboard gone into it says a person is there. */
      const inside = dialog.current?.contains(dialog.current.ownerDocument.activeElement) === true;
      if (byView && !open.current && personLeft.current && !pressedSince.current && !inside) return;
      if (slide !== undefined && Number.isInteger(slide) && slide >= 0) {
        const to = count > 0 ? Math.min(slide, count - 1) : slide;
        if (byView) own.current = { ...own.current, unsure: true };
        else ownStep(to);
        setAt(to);
        setBuild(0);
        togetherNow.current?.moved();
        if (remote) {
          sentFrame.current = { slide: to, at: performance.now() };
          if (open.current) remote.step(to);
          else pending.current = to;
        }
      }
      setOn(true);
    },
    [count, remote, leave, ownStep],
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
      slide(now, of) {
        /* A count the frame changes moves where a step ends: until one names its end, none is the person's own. */
        if (countNow.current > 0 && of !== countNow.current) own.current = { ...own.current, unsure: true };
        setCount(of);
        setAt(now);
        /* A slide the frame stepped to itself, not one it was sent to (or said while slides sent in a quick run arrive): a step of this person's own. */
        const sent = sentFrame.current;
        const echo = sent !== null && performance.now() - sent.at < (sent.slide === now ? FRAME_ECHO_MS * 4 : FRAME_ECHO_MS);
        if (!echo && where.current.at !== now) {
          own.current = { ...own.current, unsure: true };
          togetherNow.current?.moved();
        }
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
  /* A step of this person's own: a build step on the slide before the next slide, and back through them; Home to the first slide bare, End to the last whole. */
  const stepHere = useCallback(
    (by: number | "first" | "last") => {
      togetherNow.current?.moved();
      /* A step on or back from a place the view set is the person's own once a step names where it ends. */
      const named = by === "first" || by === "last";
      const counts = named || !own.current.unsure;
      if (remote) {
        /* From its own last place, whatever the frame has said since. */
        const was = counts ? own.current.slide : where.current.at;
        const to = count === 0 ? 0 : by === "first" ? 0 : by === "last" ? count - 1 : Math.max(0, Math.min(count - 1, was + (by > 0 ? 1 : -1)));
        if (counts) ownStep(to);
        sentFrame.current = { slide: to, at: performance.now() };
        remote.step(named ? by : by > 0 ? "next" : "previous");
        return;
      }
      const element = dialog.current;
      const slides = element ? slidesIn(element).slides : [];
      const many = element ? slides.length : count;
      if (many === 0) return;
      /* Said a slide a press from its own last place, while it is one. */
      if (counts) {
        const from = Math.min(own.current.slide, many - 1);
        ownStep(by === "first" ? 0 : by === "last" ? many - 1 : Math.max(0, Math.min(many - 1, from + (by > 0 ? 1 : -1))));
      }
      const { at: was, build: built } = where.current;
      let to = was;
      let steps = built;
      if (by === "first") [to, steps] = [0, 0];
      else if (by === "last") [to, steps] = [many - 1, total ? buildsOf(slides[many - 1]) : 0];
      /* Where sight is not total, a slide a press, shown whole: how many build steps a slide has is the view's to say. */
      else if (!total) to = Math.max(0, Math.min(many - 1, was + (by > 0 ? 1 : -1)));
      else if (by > 0) {
        if (built < buildsOf(slides[was])) steps = built + 1;
        else if (was < many - 1) [to, steps] = [was + 1, 0];
      } else if (built > 0) steps = built - 1;
      else if (was > 0) [to, steps] = [was - 1, buildsOf(slides[was - 1])];
      setAt(to);
      setBuild(steps);
    },
    [count, remote, ownStep, total],
  );
  /* A presenter view its opener answers asks the opener to step, and shows where it stands; one on its own steps itself. */
  const step = useCallback(
    (by: number | "first" | "last") => {
      if (presenter && paired.heard) {
        paired.ask({ t: "step", by: by === "first" || by === "last" ? by : by > 0 ? "next" : "previous" });
        return;
      }
      stepHere(by);
    },
    [presenter, paired, stepHere],
  );

  /* PRESENTING TOGETHER (Graview HQ feature:f-present-lead-and-follow): the lead said, followed, handed over. */
  const slideNamed = useCallback((key: string) => {
    const index = names?.indexOf(key) ?? -1;
    return index >= 0 ? index : undefined;
  }, [names]);
  const together = useDeckTogether({
    view: name,
    presenting: on,
    spot: { slide: shown, build, ...(names?.[shown] ? { key: names[shown] } : {}) },
    own: { slide: own.current.slide, build: 0, ...(names?.[own.current.slide] ? { key: names[own.current.slide] } : {}) },
    slideNamed,
    moveTo,
    steps: stepsMade,
    ...(drawn ? { drawn } : {}),
    ...(presenter ? { mirror: paired.heard?.deck ?? null } : {}),
  });
  togetherNow.current = together;
  /* A presenter view stands where its opener says. */
  const heardAt = paired.heard;
  useEffect(() => {
    if (!heardAt) return;
    moveTo(heardAt.slide, heardAt.build);
  }, [heardAt, moveTo]);
  /* The opener tells each presenter view it opened where it stands, and steps as one asks. */
  const pairState = useMemo(() => ({ t: "at" as const, slide: shown, build, started: together?.started ?? null, deck: together?.said ?? null }), [shown, build, together?.started, together?.said]);
  useOpenerPair({ pairs, state: pairState, step: (by) => stepHere(by === "next" ? 1 : by === "previous" ? -1 : by), restart: () => together?.restart() });
  const openPresenter = () => {
    if (!name) return;
    const pair = openPresenterView(name);
    if (pair) setPairs((was) => [...was, pair]);
  };
  /* The presenter view's clock: a tick a second while it shows. */
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    if (!presenter || !on) return;
    const beat = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(beat);
  }, [presenter, on]);
  const started = presenter ? (paired.heard ? paired.heard.started : (together?.started ?? null)) : null;
  const elapsed = started ? Math.max(0, tick - Date.parse(started)) : 0;
  const pace = presenter ? paceOf(beside.minutes, shown, elapsed) : null;
  /* A button gone from under the keyboard (Follow, as the lead stops) leaves it on the deck, never on the body. */
  const leadSaid = together?.lead ? `${together.lead.name} ${together.lead.me}` : "";
  useLayoutEffect(() => {
    const element = dialog.current;
    if (element?.open && element.ownerDocument.activeElement === element.ownerDocument.body) element.focus({ preventScroll: true });
  }, [leadSaid]);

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
          <button ref={again} type="button" data-testid="present-again" onClick={() => {
              acted();
              setOn(true);
            }}>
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
        onPointerDownCapture={acted}
        onKeyDownCapture={acted}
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
        {presenter ? (
          /* THE PRESENTER VIEW (Graview HQ feature:f-present-lead-and-follow): the slide, and beside it the next one, the notes, the timer and the pace. */
          <div data-graview-presenter-layout="">
            <div data-graview-presenter-current="">
              <DeckContext.Provider value={link}>{children}</DeckContext.Provider>
            </div>
            <div data-graview-presenter-aside="" role="group" aria-label="Presenter view">
              <p data-graview-presenter-label="">Time</p>
              <p data-graview-presenter-timer="" data-testid="presenter-timer" role="timer" aria-live="off">
                {clock(elapsed)}
              </p>
              {pace ? (
                <p data-testid="presenter-pace" style={{ margin: 0 }}>
                  {pace}
                </p>
              ) : null}
              {together?.lead && !together.lead.me ? null : (
                <button type="button" data-testid="presenter-restart" onClick={() => (paired.heard ? paired.ask({ t: "restart" }) : together?.restart())}>
                  Restart timer
                </button>
              )}
              <p data-graview-presenter-label="">Notes</p>
              <p data-graview-presenter-notes="" data-testid="presenter-notes">
                {beside.notes ?? "No notes for this slide."}
              </p>
              <p data-graview-presenter-label="">{beside.next ? "Next slide" : "This is the last slide."}</p>
              <div ref={preview} data-graview-presenter-next="" data-testid="presenter-next" hidden={!beside.next} />
            </div>
          </div>
        ) : (
          <DeckContext.Provider value={link}>{children}</DeckContext.Provider>
        )}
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
          {/* Who leads, and whether this deck follows: said as it changes. */}
          {together && together.lead ? (
            <span data-graview-present-together="" data-testid="present-together" aria-live="polite">
              {together.lead.me ? "You lead" : together.following ? (together.elsewhere ? `Following ${together.lead.name}, on a slide not shown to you` : `Following ${together.lead.name}`) : `${together.lead.name} leads`}
            </span>
          ) : null}
          {together && together.lead && !together.lead.me && !presenter ? (
            <button type="button" data-testid="present-follow" aria-pressed={together.following} onClick={() => together.follow(!together.following)}>
              {together.following ? "Stop following" : `Follow ${together.lead.name}`}
            </button>
          ) : null}
          {together?.mayLead ? (
            <button type="button" data-testid="present-lead" aria-pressed={together.lead?.me === true} onClick={() => (together.lead?.me ? together.stopLeading() : together.takeLead())}>
              {together.lead?.me ? "Stop leading" : together.lead ? "Take the lead" : "Lead"}
            </button>
          ) : null}
          {name && !remote && !presenter ? (
            <button type="button" data-testid="present-presenter" onClick={openPresenter}>
              Presenter view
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
