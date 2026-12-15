import type { GuestDomEvent } from "../protocol.js";
import { facesRenamed, sanitizeStylesheet, sanitizeStylesheets, type CssRefusal, type ViewFace } from "./css.js";
import type { OpenNamespace, OpenRefusal } from "./open-judge.js";
import { createOpenRenderer, type OpenRenderer } from "./open-render.js";
import { inLayer, VIEW_LAYERS } from "./cascade.js";
import { createNearWindow, NEAR_WINDOW_CSS } from "./near-window.js";

/* A view's link out, judged and said: fetched with the drawing, so a page that draws no open-kit view loads none of it. */
export { handedLinks, judgeLink, linkRefusedWords } from "./external-links.js";

/*
 * A WORKER VIEW'S REGION, DRAWN (FR-90): the open kit's renderer and
 * stylesheet in a shadow root the host owns, and the viewer's clicks,
 * typing and choices on what was drawn told to the view. This module is
 * what `mountWorkerView` fetches when it first draws an open-kit view, so a
 * page that draws none loads none of the sanitizer.
 */

/**
 * The host's own rules for the region: what a view's stylesheet cannot reach, because it cannot write `:host`.
 * A link or a press the host made — a card as much as an `<a>`, a `<span role="button">` as much as a button — looks pressable, which is what iOS makes a tap a click on,
 * is not held for a double tap's zoom, and flashes faintly under the finger (pressable.ts).
 *
 * KEYBOARD AND PLAIN CONTROLS BY DEFAULT (0.1.47). Whatever takes the keyboard shows a ring when it has it — a whole
 * outline at least 2px wide, set off from it, in the app's accent (which the brand is held to against its grounds) — and
 * it is `!important` in the host's early layer, so a view's `outline: none` does not take it away, a style attribute's
 * `!important` is left out on `outline*` (sanitize.ts), and a transition cannot hold it at where it began. Its accent is settled
 * on the region (`--graview-ring-color`, which no view may write), so a view's `--graview-accent` does not reach it. A view restyles
 * it with `--graview-focus-color` (a plain opaque color, sanitize.ts), `--graview-focus-width` (2–8px) and `--graview-focus-offset`
 * (-2–8px, so the widest ring is the 16px the region lets past its edge). Each is a longhand of its own: a value that is no
 * length or color takes only itself back to the browser's own, and the ring stays. A ring the same color as its ground is the
 * view check's to say (`focus-visible`, 3:1). A `<button>` and a link the host made are
 * reset to the words around them with no specificity at all (`:where`), so a view's own class always wins and a button
 * is the semantic choice with nothing to undo. `.graview-sr` is said to assistive technology and not drawn. A link out
 * says it opens a new tab; a link the host made, now with an address of the app's, does not.
 *
 * THE RING IS WHOLE AT THE REGION'S EDGE. The region clips what the view draws to its box, and a control flush with
 * that edge lost the half of its ring outside it. While something in it holds the keyboard the region lets the ring's
 * reach — its width and its offset, 2px and 2px unless the app or the view says wider — paint past its edge
 * (`overflow-clip-margin`), and nothing else: the region is still the box it clips to, contained and isolated. The
 * reach is the ring's as the control that took the keyboard draws it, measured as it takes it and handed to the rule
 * as a plain length (`--graview-ring-reach`: Chromium takes no calc() in `overflow-clip-margin`), never past 16px. Where the engine cannot (WebKit), a control that takes the
 * keyboard within that reach of the edge has its ring drawn inside its own edge (`data-graview-ring-inside`).
 *
 * LESS MOTION, WHERE A PERSON ASKS FOR IT (2026-10-23). Under `prefers-reduced-motion: reduce` every animation in a
 * view runs once in a millisecond, to where it ends, on no scroll (a scroll-driven one included), and every transition
 * is as short. It is `!important` in the first of the host's layers (cascade.ts): an important declaration in an earlier layer wins
 * over every later one's whatever its specificity, and a view's stylesheet can write no `@layer`.
 *
 * ONE THEME FOR EVERY VIEW (Roadmap f-app-wide-view-theme). The app's own stylesheet for its views (`brand.views.css`)
 * is a `<style>` of the host's, judged by the same sanitizer, so nothing in it reaches further than a view's could;
 * it is in the last of the host's layers, so its rule wins wherever it and the view's own style the same element
 * (cascade.ts, Roadmap f-view-authoring-friction-2026-11). Where the brand
 * asks for it (`brand.views.motion: "fade"`), the root fades out when the record it shows changes and in again once
 * the view has drawn the new one — the one transition the host itself makes, held to the reduced-motion rule above.
 * A field a view draws is at least 16px under a finger (HQ f-inputs-16px-on-ios), as every field the framework draws
 * is, so iOS Safari does not zoom the page in on it as it takes the keyboard. Its selector breaks between words:
 * a view whose `* { display: inline }` draws the region's own sheet as text would take its longest word as the
 * least width the region may have, and one run of `:not()` widened every view on the page past its column.
 */
export const FADE_MS = 180;
export const REGION_CSS = `
${VIEW_LAYERS}
@layer graview-region {
:host { display: block; position: relative; contain: layout paint style; isolation: isolate; overflow: clip; min-width: 0; color: var(--graview-ink, CanvasText); font-family: var(--graview-font-body, system-ui, sans-serif); line-height: 1.45; --graview-ring-color: var(--graview-accent, Highlight); }
:host(:focus-within) { overflow-clip-margin: var(--graview-ring-reach, 4px); }
[data-graview-view-root] { display: flow-root !important; color: inherit !important; font-family: inherit !important; line-height: inherit !important; }
:where([data-graview-view-root]) :where(button) { font: inherit; color: inherit; background: none; border: 0; padding: 0; margin: 0; text-align: inherit; appearance: none; cursor: pointer; }
:where([data-graview-view-root]) :where(a[data-graview-link]) { color: inherit; text-decoration: none; }
[data-graview-view-root] :is([data-graview-link], [data-graview-press]) { cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: rgb(128 128 128 / 0.16); }
:where([data-graview-view-root] graview-video:is([data-provider], [data-watch])) { display: block; }
:where([data-graview-view-root] graview-video:is([data-provider], [data-watch]):not([data-graview-player]))::before { content: ""; display: block; aspect-ratio: 16 / 9; margin-bottom: calc(1.225rem + 12px); }
[data-graview-view-root] :focus-visible { outline-style: solid !important; outline-width: clamp(2px, var(--graview-focus-width, 2px), 8px) !important; outline-color: var(--graview-focus-color, var(--graview-ring-color, Highlight)) !important; outline-offset: clamp(-2px, var(--graview-focus-offset, 2px), 8px) !important; transition: none !important; }
[data-graview-view-root] [data-graview-ring-inside]:focus-visible { outline-offset: calc(-1 * clamp(2px, var(--graview-focus-width, 2px), 8px)) !important; }
[data-graview-view-root] .graview-sr { position: absolute !important; width: 1px !important; height: 1px !important; margin: -1px !important; padding: 0 !important; border: 0 !important; overflow: hidden !important; clip-path: inset(50%) !important; white-space: nowrap !important; }
[data-graview-view-root] a[href]:not([data-graview-link], [href^="#"], [data-file][download])::after { content: " ↗" !important; content: " ↗" / " (opens in a new tab)" !important; }
[data-graview-view-root][data-graview-motion="fade"] { transition: opacity ${FADE_MS}ms ease !important; }
[data-graview-view-root][data-graview-fade] { opacity: 0 !important; }
@media (pointer: coarse) { [data-graview-view-root] :is(input:not([type="checkbox"], [type="radio"], [type="range"], [type="color"], [type="file"], [type="button"], [type="submit"], [type="reset"], [type="image"], [type="hidden"]), select, textarea) { font-size: max(16px, 1em) !important; } }
${NEAR_WINDOW_CSS}
}
@layer graview-motion { @media (prefers-reduced-motion: reduce) { [data-graview-view-root], [data-graview-view-root] *, [data-graview-view-root] ::before, [data-graview-view-root] ::after { animation-duration: 1ms !important; animation-iteration-count: 1 !important; animation-timeline: auto !important; transition-duration: 1ms !important; scroll-behavior: auto !important; } } }
`;

/** How far the ring reaches past a control's edge by default — its 2px and its 2px offset — and the most the region lets any ring paint past its own. */
const RING_REACH = 4;
const RING_REACH_MOST = 16;

/** How far a control's ring reaches past its edge, as it draws it now: its outline's width and its offset outward, held to 4–16px. */
export function ringReach(control: Element): number {
  const style = control.ownerDocument.defaultView?.getComputedStyle(control);
  if (!style) return RING_REACH;
  const width = Number.parseFloat(style.outlineWidth) || 0;
  const offset = Math.max(0, Number.parseFloat(style.outlineOffset) || 0);
  return Math.min(RING_REACH_MOST, Math.max(RING_REACH, Math.ceil(width + offset)));
}

/** The keys a view hears: enough to move and choose, never what the viewer types into the app elsewhere. */
const KEYS = new Set(["Enter", " ", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"]);
const EVENTS = ["click", "input", "change", "keydown"] as const;

export interface OpenDrawingOptions {
  /** The host page's origin, for a `blob:` image of its own. */
  readonly origin: string;
  /** The view's own name on its page, under which each face its sheets declare is drawn (core's `viewFaceFamily`): one no other view on the page has. */
  readonly faceScope?: string;
  /** `false`: the host draws none of the view's own faces (HQ f-host-turns-off-view-faces), and each `@font-face` its sheets declare is refused and said. */
  readonly ownFaces?: boolean;
  /** Where an image the app holds is loaded from (JudgeContext.asset). */
  readonly asset?: (path: string) => string | undefined;
  /** The origins an image may be loaded from by its `https:` address (JudgeContext.imageOrigins). */
  readonly imageOrigins?: readonly string[];
  /** What the page draws for a record's picture the host handed the view (JudgeContext.picture). */
  readonly picture?: (value: string) => string | undefined;
  /** A record's picture the host handed was drawn on an element, or taken off it (OpenRendererOptions.onPicture). */
  readonly onPicture?: (element: Element, name: string, value: string | null) => void;
  /** The address the page draws for a view's link out, where the host allows it (JudgeContext.link). */
  readonly link?: (value: string) => string | undefined;
  /** Something the view drew was refused, as it was. */
  readonly onRefused?: (refusal: OpenRefusal) => void;
  readonly maxNodes?: number;
  readonly onOverBudget?: () => void;
  readonly onWithinBudget?: () => void;
  /** Tell the view what the viewer did. */
  readonly send: (message: GuestDomEvent) => void;
  readonly decorate?: (element: Element, name: string, namespace: OpenNamespace) => void;
  readonly onFieldSet?: (field: Element) => void;
  /** Whether this drawing was made before the person's last keystroke in the field (`OpenRendererOptions.keepsTyped`). */
  readonly keepsTyped?: (field: Element) => boolean;
  readonly onAttribute?: (element: Element, name: string) => void;
  /**
   * The viewer did something on what the view drew, before the view is
   * told: the host's own handling (a press bound to an act, a link), in the
   * event's own handler. What it returns goes with what the view is told
   * (`pressed`); `false` keeps the view from being told.
   */
  readonly before?: (event: Event, element: Element, root: Element) => Partial<GuestDomEvent> | false | void;
}

export type ViewRefusal = OpenRefusal | { readonly reason: "css"; readonly name: "stylesheet"; readonly css: CssRefusal };

export interface OpenDrawing {
  /** Draw one batch of the view's mutation records; false if `spent` stopped it partway (OpenRenderer.apply). */
  apply(records: unknown, spent?: () => boolean): boolean;
  /**
   * Draw the view's stylesheets, every one it gave, in order, as the open
   * kit allows them. `lent`: the families the app lends its views, which a
   * face of the view's own may not take (HQ f-view-font-face-data).
   */
  style(sheets: readonly string[], lent?: readonly string[]): void;
  /**
   * Dress the view in the app's own stylesheet for every view (`brand.views.css`, Roadmap f-app-wide-view-theme),
   * in the layer that wins over the view's own and judged as it is; `undefined` takes it off. What the checker warned of is left
   * out here too. False where it was given something and draws nothing of it, for the host to say.
   */
  theme(css: string | undefined): boolean;
  /** How the drawing moves between records (`brand.views.motion`): `"fade"` fades out and in, `"none"` swaps at once. */
  motion(kind: "none" | "fade"): void;
  /**
   * The record it shows is about to change: under `"fade"`, fade what is drawn out, and in again once the next batch
   * has drawn — or after a moment, should the view draw nothing new. Nothing, before the first drawing or when the
   * person asked for less motion.
   */
  fade(): void;
  readonly renderer: OpenRenderer;
  /** What was refused of the drawing and the stylesheet (the last 200 of each). */
  readonly refused: readonly ViewRefusal[];
  /** The view's stylesheets as drawn, one after another. */
  readonly css: string;
  /** The faces the view's stylesheets declare as `data:` fonts (HQ f-view-font-face-data), for its host to load into the page under `faceScope`: never in `css`. */
  readonly faces: readonly ViewFace[];
  dispose(): void;
}

/** Draw into `shadow`: the host's region rules, the view's stylesheet, and the view's drawing under one root. */
export function createOpenDrawing(shadow: ShadowRoot, options: OpenDrawingOptions): OpenDrawing {
  const document = shadow.ownerDocument;
  const base = document.createElement("style");
  base.setAttribute("data-graview-region", "");
  base.textContent = REGION_CSS;
  /* The app's stylesheet for every view, in the layer that wins over the view's own (cascade.ts). */
  const dress = document.createElement("style");
  dress.setAttribute("data-graview-view-theme", "");
  const sheet = document.createElement("style");
  sheet.setAttribute("data-graview-view-style", "");
  const into = document.createElement("div");
  into.setAttribute("data-graview-view-root", "");
  shadow.append(base, dress, sheet, into);
  const window = document.defaultView;
  /* The fade between records (Roadmap f-app-wide-view-theme): when it began, and the hand that ends it should no batch come. */
  let fadeBegan: number | undefined;
  let fadeGuard: ReturnType<typeof setTimeout> | undefined;
  const unfade = () => {
    if (fadeGuard !== undefined) clearTimeout(fadeGuard);
    fadeGuard = undefined;
    fadeBegan = undefined;
    into.removeAttribute("data-graview-fade");
  };

  /* A long list the view marks `data-window`, drawn near the screen (near-window.ts). */
  const nearWindow = createNearWindow(shadow);
  const renderer = createOpenRenderer(into, {
    origin: options.origin,
    faceNames: () => faceNames,
    ...(options.asset ? { asset: options.asset } : {}),
    ...(options.imageOrigins ? { imageOrigins: options.imageOrigins } : {}),
    ...(options.picture ? { picture: options.picture } : {}),
    ...(options.onPicture ? { onPicture: options.onPicture } : {}),
    ...(options.link ? { link: options.link } : {}),
    ...(options.onRefused ? { onRefused: options.onRefused } : {}),
    ...(options.maxNodes !== undefined ? { maxNodes: options.maxNodes } : {}),
    ...(options.onOverBudget ? { onOverBudget: options.onOverBudget } : {}),
    ...(options.onWithinBudget ? { onWithinBudget: options.onWithinBudget } : {}),
    decorate: (element, name, namespace) => {
      /* A button presses, and never submits; a field is never filled from what the browser remembers of the viewer. */
      if (namespace === "html" && name === "button") element.setAttribute("type", "button");
      if (namespace === "html" && (name === "input" || name === "textarea" || name === "select")) element.setAttribute("autocomplete", "off");
      options.decorate?.(element, name, namespace);
    },
    ...(options.onFieldSet ? { onFieldSet: options.onFieldSet } : {}),
    ...(options.keepsTyped ? { keepsTyped: options.keepsTyped } : {}),
    onAttribute: (element, name) => {
      nearWindow.attribute(element, name);
      options.onAttribute?.(element, name);
    },
    holderOf: nearWindow.holderOf,
  });
  const cssRefused: ViewRefusal[] = [];
  let css = "";
  let faces: readonly ViewFace[] = [];
  /* Each face the sheets keep, by its family lowercased, to its name on the page: what a style or presentation attribute naming one is written as. */
  let faceNames: ReadonlyMap<string, string> | undefined;

  /** The nearest element the view drew, at or above where it happened. */
  const drawnAt = (event: Event): Element | undefined => {
    for (let at = event.composedPath()[0] as Node | null | undefined; at && at !== into && at !== shadow; at = at.parentNode) {
      if (at.nodeType === 1 && renderer.idOf(at) !== undefined) return at as Element;
    }
    return undefined;
  };
  const hear = (event: Event) => {
    const element = drawnAt(event);
    if (!element) return;
    if (event.type === "keydown" && !KEYS.has((event as KeyboardEvent).key)) return;
    const said = options.before?.(event, element, into);
    if (said === false) return;
    const field = element as HTMLInputElement;
    const isField = element.namespaceURI === "http://www.w3.org/1999/xhtml" && ["input", "select", "textarea"].includes(element.localName);
    options.send({
      type: "dom-event",
      target: renderer.idOf(element)!,
      event: event.type,
      ...(isField ? { value: String(field.value ?? "") } : {}),
      ...(isField && (field.type === "checkbox" || field.type === "radio") ? { checked: field.checked } : {}),
      ...(event.type === "keydown" ? { key: (event as KeyboardEvent).key } : {}),
      ...(said ?? {}),
    });
    /*
     * ENTER AND SPACE PRESS WHAT THE HOST MADE A PRESS (0.1.47): on a
     * control that does not press of itself — a `<div role="button">`, a
     * tab, a toggle, an element bound to an act — the key is told to the
     * view, and then a click, as a button's is; the page does not scroll
     * under Space.
     */
    const key = event.type === "keydown" ? (event as KeyboardEvent).key : undefined;
    if ((key === "Enter" || key === " ") && element.hasAttribute("data-graview-press") && event.composedPath()[0] === element) {
      event.preventDefault();
      options.send({ type: "dom-event", target: renderer.idOf(element)!, event: "click" });
    }
  };
  for (const type of EVENTS) shadow.addEventListener(type, hear);
  /* `toggle` does not bubble: heard on the way down. */
  shadow.addEventListener("toggle", hear, true);
  /*
   * THE RING AT THE EDGE, WHERE THE REGION CANNOT LET IT PAST (an engine with
   * no `overflow-clip-margin`): a control that takes the keyboard within the
   * ring's reach of the region's edge draws its ring inside its own edge,
   * measured in the layout's pixels (a Scene's plane scales the region).
   */
  const clipsPast = typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("overflow-clip-margin", "4px");
  /*
   * A RING WIDER THAN THE DEFAULT: a view that sets `--graview-focus-width` or
   * `--graview-focus-offset` inside its own drawing, where the region's rule
   * cannot read it, has its ring measured as a control takes the keyboard,
   * and the region lets that much past its edge (`--graview-ring-reach`).
   */
  shadow.addEventListener("focusin", (event) => {
    const at = event.composedPath()[0] as Element | undefined;
    const host = shadow.host as HTMLElement;
    if (!at || at.nodeType !== 1 || !into.contains(at)) return;
    const reach = ringReach(at);
    if (clipsPast) {
      host.style.setProperty("--graview-ring-reach", `${reach}px`);
      return;
    }
    const region = host.getBoundingClientRect();
    const box = at.getBoundingClientRect();
    const scaled = reach * (host.offsetWidth > 0 ? region.width / host.offsetWidth : 1);
    const flush = box.left - region.left < scaled || region.right - box.right < scaled || box.top - region.top < scaled || region.bottom - box.bottom < scaled;
    at.toggleAttribute("data-graview-ring-inside", flush);
  });

  return {
    /*
     * THE KEYBOARD STAYS WHERE IT WAS (0.1.47): what had it before a batch
     * has it after, though the view moved it among its siblings (a keyed
     * element, `data-key`, drawn again in another place) — moving an element
     * in a page takes its focus away, so it is given back.
     */
    apply(records, spent) {
      const had = shadow.activeElement;
      const id = had ? renderer.idOf(had) : undefined;
      const done = renderer.apply(records, spent);
      if (id !== undefined && shadow.activeElement !== had) {
        const now = renderer.elementOf(id) as HTMLElement | undefined;
        if (now?.isConnected && typeof now.focus === "function") now.focus({ preventScroll: true });
      }
      /* Drawn while faded out: it fades in once the fade out has run its course, so the eye sees one go and one come. */
      if (fadeBegan !== undefined) {
        if (fadeGuard !== undefined) clearTimeout(fadeGuard);
        fadeGuard = setTimeout(unfade, Math.max(0, FADE_MS - (Date.now() - fadeBegan)));
      }
      return done;
    },
    theme(given) {
      const layered = given ? inLayer("graview-theme", sanitizeStylesheet(given).css) : "";
      dress.textContent = layered;
      return !given || given.trim() === "" || layered !== "";
    },
    motion(kind) {
      if (kind === "fade") into.setAttribute("data-graview-motion", "fade");
      else {
        into.removeAttribute("data-graview-motion");
        unfade();
      }
    },
    fade() {
      if (into.getAttribute("data-graview-motion") !== "fade" || into.childNodes.length === 0) return;
      if (window?.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
      if (fadeBegan === undefined) into.setAttribute("data-graview-fade", "");
      fadeBegan = Date.now();
      if (fadeGuard !== undefined) clearTimeout(fadeGuard);
      /* A view that draws nothing new for the record is not left invisible. */
      fadeGuard = setTimeout(unfade, FADE_MS * 4);
    },
    style(given, lent) {
      const judged = sanitizeStylesheets(given, undefined, { faces: { ...(options.faceScope ? { scope: options.faceScope } : {}), ...(lent ? { lent } : {}), ...(options.ownFaces === false ? { refused: true } : {}) } });
      faces = judged.faces;
      faceNames = options.faceScope && faces.length > 0 ? facesRenamed(faces, options.faceScope) : undefined;
      cssRefused.length = 0;
      for (const one of judged.refused) {
        cssRefused.push({ reason: "css", name: "stylesheet", css: one });
        if (cssRefused.length > 200) cssRefused.shift();
      }
      css = judged.css;
      const layered = inLayer("graview-view", css);
      /* The wrapper's own reading refused what the judges kept (cascade.ts): nothing of it is drawn, and that is said. */
      if (css !== "" && layered === "") {
        css = "";
        cssRefused.push({ reason: "css", name: "stylesheet", css: { reason: "unreadable", name: "stylesheet" } });
      }
      sheet.textContent = layered;
    },
    renderer,
    get refused() {
      return [...renderer.refused, ...cssRefused];
    },
    get css() {
      return css;
    },
    get faces() {
      return faces;
    },
    dispose() {
      for (const type of EVENTS) shadow.removeEventListener(type, hear);
      shadow.removeEventListener("toggle", hear, true);
      unfade();
      nearWindow.dispose();
      renderer.dispose();
      shadow.replaceChildren();
    },
  };
}

/* A part of a view that fails, drawn as the host's note in its place (Roadmap f-view-part-fails-alone): fetched with the drawing. */
export { createPartFallbacks } from "./parts.js";
