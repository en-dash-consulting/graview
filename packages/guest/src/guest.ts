import { openGuest, type Guest } from "./channel.js";
import { MOST_SLIDES, type GuestFont, type GuestStep, type HostMessage } from "./protocol.js";
import type { Unsent } from "./channel.js";
import { reportRecords } from "./record-report.js";
import { watchWebgl } from "./webgl-asked.js";

/** The window a guest runs in, as far as the SDK reads it. */
interface GuestWindow {
  readonly parent: { postMessage(message: unknown, targetOrigin: string): void } | null;
  addEventListener(type: "message", listener: (event: MessageEvent) => void): void;
  removeEventListener(type: "message", listener: (event: MessageEvent) => void): void;
}

export interface ConnectGuestOptions {
  /**
   * The host's origin, when the guest knows it: a hello from any other
   * origin is ignored. Without it the hello is still taken only from the
   * parent window, which is the frame's host by construction.
   */
  readonly hostOrigin?: string;
  /** The window to connect from. The global one by default. */
  readonly window?: GuestWindow;
}

export type { Guest };

/** A face as the client takes it: a `data:` font, never an address it would fetch. */
const DATA_FONT = /^data:font\/(?:woff2|woff|ttf|otf);base64,[A-Za-z0-9+/]+=*$/;

/**
 * THE FACES THE APP LENDS A FRAME (Roadmap f-faces-lent-to-frames): each a
 * `data:` font the host read, put in this document's fonts so the guest's
 * `font-family` draws in it, and those lent before taken out once the new
 * are in. Nothing is fetched: what is not a `data:` font is not taken. The
 * frame's client alone: a worker view's faces are the page's (fonts.ts).
 */
function frameFonts(): (message: HostMessage) => void {
  let lent: FontFace[] = [];
  return (message) => {
    if (message.type !== "fonts" || !Array.isArray(message.fonts)) return;
    const here = globalThis as { document?: Document; FontFace?: typeof FontFace };
    const Face = here.FontFace;
    const faces = here.document?.fonts;
    if (!Face || !faces) return;
    const before = lent;
    lent = [];
    for (const font of message.fonts.slice(0, 8) as readonly Partial<GuestFont>[]) {
      if (typeof font?.family !== "string" || typeof font.src !== "string" || !DATA_FONT.test(font.src)) continue;
      const source = `url(${JSON.stringify(font.src)})`;
      const descriptors = { display: "swap" as const, ...(typeof font.weight === "string" ? { weight: font.weight } : {}), ...(typeof font.style === "string" ? { style: font.style } : {}) };
      /* A family that is not one identifier ("Baloo 2") is an error at once in Firefox unless quoted, as the host's own loading finds (fonts.ts). */
      let face = new Face(font.family, source, descriptors);
      if (face.status === "error") face = new Face(JSON.stringify(font.family), source, descriptors);
      faces.add(face);
      lent.push(face);
      face.load().catch(() => faces.delete(face));
    }
    for (const face of before) faces.delete(face);
  };
}

/**
 * WHAT IT PLAYS STOPS WHERE NOBODY SEES IT (Graview HQ
 * feature:f-kept-frame-told-off-page): a frame kept for a return is moved,
 * still running, off the page as its page is left. Told so, the client
 * pauses every `<video>` and `<audio>` of the document that is playing, and
 * told it is back, plays again what it paused that still stands paused.
 * A sound of the guest's own making — Web Audio, a `new Audio()` never put
 * in the document, media in a shadow root — is its to stop (`guest.onAway`).
 */
function mediaAway(document: () => Document | undefined): (message: HostMessage) => void {
  let paused: HTMLMediaElement[] = [];
  return (message) => {
    if (message.type !== "away" || typeof message.away !== "boolean") return;
    const here = document();
    if (!here) return;
    if (message.away) {
      for (const media of here.querySelectorAll<HTMLMediaElement>("video, audio")) {
        if (media.paused) continue;
        media.pause();
        paused.push(media);
      }
      return;
    }
    const again = paused;
    paused = [];
    for (const media of again) if (media.isConnected && media.paused) void media.play()?.catch(() => undefined);
  };
}

const NEXT_KEYS = new Set(["ArrowRight", "ArrowDown", "PageDown"]);
const BEFORE_KEYS = new Set(["ArrowLeft", "ArrowUp", "PageUp"]);

/**
 * A FRAME THAT PRESENTS (Graview HQ feature:f-frame-view-present): its
 * slides are the elements its document marks `data-slide`, which the host
 * cannot reach. Told the deck is open, the client draws only the slide it
 * is on, again whenever the guest draws, steps as the host says and as a
 * key pressed in the frame says, and tells the host which slide it is on
 * and of how many. Escape pressed in the frame leaves the deck. Told it is
 * left, every slide is drawn as the guest drew it; where it stood is kept
 * for the next time it opens.
 *
 * A slide stepped away from is hidden by its own inline style, which a
 * frame's policy does not refuse as it may refuse a `<style>` the client
 * put in, and what the guest gave it there is put back as it was.
 */
function frameDeck(window: () => (Window & typeof globalThis) | undefined, send: (request: Unsent) => void): { heard(message: HostMessage): void; stop(): void } {
  let on = false;
  let at = 0;
  let said = "";
  let observer: MutationObserver | undefined;
  const hidden = new Map<HTMLElement, { value: string; priority: string; readonly styled: boolean }>();
  const all = (): HTMLElement[] => [...(window()?.document.querySelectorAll<HTMLElement>("[data-slide]") ?? [])];
  const slides = (): HTMLElement[] => all().slice(0, MOST_SLIDES);
  const show = (slide: HTMLElement) => {
    const was = hidden.get(slide);
    if (!was) return;
    hidden.delete(slide);
    slide.style.setProperty("display", was.value, was.priority);
    if (!was.styled && !slide.getAttribute("style")) slide.removeAttribute("style");
  };
  const mark = () => {
    const every = all();
    const count = Math.min(every.length, MOST_SLIDES);
    if (count > 0) at = Math.min(at, count - 1);
    for (const slide of [...hidden.keys()]) if (!slide.isConnected) hidden.delete(slide);
    every.forEach((slide, index) => {
      if (!on || index === at) {
        show(slide);
        if (on) slide.setAttribute("data-graview-slide-on", "");
        else slide.removeAttribute("data-graview-slide-on");
        return;
      }
      slide.removeAttribute("data-graview-slide-on");
      const value = slide.style.getPropertyValue("display");
      const priority = slide.style.getPropertyPriority("display");
      if (value === "none" && priority === "important") return;
      /* Not hidden as the client hid it: the guest gave it a display since, which is the one put back. */
      const kept = hidden.get(slide);
      if (kept) Object.assign(kept, { value, priority });
      else hidden.set(slide, { value, priority, styled: slide.hasAttribute("style") });
      slide.style.setProperty("display", "none", "important");
    });
    if (!on) return;
    const now = `${at} ${count}`;
    if (now === said) return;
    said = now;
    send({ type: "slide", at, count });
  };
  const step = (to: GuestStep) => {
    const count = slides().length;
    if (!on || count === 0) return;
    at = typeof to === "number" ? Math.min(count - 1, to) : to === "first" ? 0 : to === "last" ? count - 1 : Math.max(0, Math.min(count - 1, at + (to === "next" ? 1 : -1)));
    mark();
    window()?.scrollTo?.(0, 0);
  };
  const keys = (event: KeyboardEvent) => {
    if (!on || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      send({ type: "leave" });
      return;
    }
    const target = event.target;
    if (target instanceof Element && (target.matches("input, textarea, select") || (target as HTMLElement).isContentEditable)) return;
    /* F asks the host for full screen: the press is the person's, and the page that goes full screen is the host's. */
    if (event.key === "f" || event.key === "F") {
      event.preventDefault();
      send({ type: "full-screen" });
      return;
    }
    const to: GuestStep | undefined = NEXT_KEYS.has(event.key) ? "next" : BEFORE_KEYS.has(event.key) ? "previous" : event.key === "Home" ? "first" : event.key === "End" ? "last" : undefined;
    if (!to) return;
    event.preventDefault();
    step(to);
  };
  let listening: (Window & typeof globalThis) | undefined;
  const open = (now: boolean) => {
    const here = window();
    if (!here?.document || now === on) return;
    on = now;
    said = "";
    if (on) {
      if (!observer && "MutationObserver" in here) {
        /* What the guest draws, and a slide's style it writes again: marked again, and its own writes settle at once. */
        observer = new here.MutationObserver(() => mark());
        observer.observe(here.document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "data-slide"] });
      }
      here.addEventListener("keydown", keys);
      listening = here;
    } else {
      observer?.disconnect();
      observer = undefined;
      listening?.removeEventListener("keydown", keys);
      listening = undefined;
    }
    mark();
  };
  return {
    heard(message) {
      if (message.type === "present" && typeof message.on === "boolean") open(message.on);
      else if (message.type === "step" && (message.to === "next" || message.to === "previous" || message.to === "first" || message.to === "last" || (typeof message.to === "number" && Number.isInteger(message.to) && message.to >= 0))) step(message.to);
    },
    stop() {
      open(false);
    },
  };
}

/**
 * Connect a guest view to its host: say it is ready, take the first hello
 * from the parent, and talk only over the port that came with it.
 */
export function connectGuest(options: ConnectGuestOptions = {}): Guest {
  const at = options.window ?? (globalThis as unknown as GuestWindow);
  const fonts = frameFonts();
  const media = mediaAway(() => (at as { document?: Document }).document);
  /* Where its records are, said once the host has said hello, and again as they move (record-report.ts): what a line to each is drawn from. A window that lays nothing out says nothing. */
  let reporting: (() => void) | undefined;
  const laidOut = at as unknown as Window & typeof globalThis;
  const report = () => {
    if (!reporting && laidOut.document && "ResizeObserver" in laidOut && "MutationObserver" in laidOut && "requestAnimationFrame" in laidOut) reporting = reportRecords(laidOut, (boxes, shows) => opened.send({ type: "records", boxes, shows }));
  };
  const deck = frameDeck(() => ((at as { document?: Document }).document ? laidOut : undefined), (request) => opened.send(request));
  const opened = openGuest(
    {
      listen(heard) {
        at.addEventListener("message", heard);
        return () => at.removeEventListener("message", heard);
      },
      fromHost: (event) => event.source === (at.parent as unknown) && (options.hostOrigin === undefined || event.origin === options.hostOrigin),
      ready: (message) => at.parent?.postMessage(message, "*"),
    },
    {
      onMessage: (message) => {
        fonts(message);
        media(message);
        deck.heard(message);
        report();
      },
    },
  );
  /* A WebGL context its page asked for and was not given (webgl-asked.ts): said once, so its host can say so and draw its still. */
  const unwatchWebgl = watchWebgl(at, () => opened.send({ type: "not-drawn", asked: ["webgl"] }));
  const { guest } = opened;
  const close = guest.close;
  guest.close = () => (reporting?.(), deck.stop(), unwatchWebgl(), close());
  return guest;
}
