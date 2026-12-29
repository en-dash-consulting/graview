import { layer } from "@graview/core";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";

/**
 * EVERY POPOVER THE FRAMEWORK DRAWS, BY NAME — the family a harness opens
 * one by one rather than a list somebody keeps by hand (FR-77). Each says
 * the `data-testid` of what opens it and of its pane, how it is opened,
 * where the framework draws it, and where the keyboard goes when it opens:
 * into the pane, except under the Find box, which is a combobox's listbox
 * and keeps the keyboard in the box (its rows are `aria-activedescendant`).
 * A popover that is not in here is not in the family, and `usePopover`
 * takes no name that is not.
 */
export const POPOVERS = {
  /** What is broken, from Standing, on the bar and the strip. */
  /** Every place the app has — the home, the Lists, the Pictures — from the place control on Pages (FR-138), or what the scene can show from its own (FR-144); where places stand on the row, the rest, from "More" (FR-145). */
  places: { trigger: "app-places-open", pane: "app-places", opens: "press", focus: "into", drawn: ["embed"] },
  /** Who else is here, and where each one is, from the marks beside the person in the one menu, hung from its control (FR-155). */
  here: { trigger: "here-open", pane: "here-list", opens: "press", focus: "into", drawn: ["shell", "embed", "pages"] },
  /** The one menu, from the person's indicator at the bar's top right (Graview HQ feature:f-one-menu-as-drawn): a card of the app's part and the host's. */
  "app-menu": { trigger: "app-menu-open", pane: "app-menu", opens: "press", focus: "into", drawn: ["shell", "embed", "pages"] },
  /** One inbox (Roadmap f-app-bar-calm): what waits for you, what has happened and what you asked, from Notifications in the one menu, hung from its control. */
  inbox: { trigger: "inbox-button", pane: "inbox", opens: "press", focus: "into", drawn: ["shell", "embed", "pages"] },
  /** What has happened and the app's recent changes, from Activity in the one menu, hung from its control (Graview HQ feature:f-menu-activity-flyout). */
  "menu-activity": { trigger: "app-menu-activity", pane: "menu-activity", opens: "press", focus: "into", drawn: ["shell", "embed", "pages"] },
  /** What has happened, from the studio's own bar; the app bar holds it in the inbox. */
  activity: { trigger: "activity-button", pane: "activity", opens: "press", focus: "into", drawn: ["studio"] },
  /** What the words find, under the Find box. */
  find: { trigger: "find-box", pane: "find-strip", opens: "typing", focus: "stays", drawn: ["shell"] },
  /** The districts the row could not hold, from "+N more" on the ground. */
  districts: { trigger: "beyond-more", pane: "beyond-list", opens: "press", focus: "into", drawn: ["shell", "embed"] },
  /** A card's acts at the pointer: right-click, the context menu. The card is what the keyboard goes back to. */
  acts: { trigger: null, pane: "context-menu", opens: "context-menu", focus: "into", drawn: ["shell", "embed", "pages"] },
  /** How a list is sorted, grouped and narrowed, from the words on its arranging line ("Sort", "Group", "Filter"; "Arrange" on a phone). Each opens its own list, one at a time. */
  arrange: { trigger: "arrange-add", pane: "arrange-list", opens: "press", focus: "into", drawn: ["pages"] },
  /** The studio's own seat, from its bar. */
  "studio-ask": { trigger: "studio-agent", pane: "studio-agent-panel", opens: "press", focus: "into", drawn: ["studio"] },
} as const;

export type PopoverName = keyof typeof POPOVERS;

/**
 * A TRANSIENT SURFACE OPENS IN THE BROWSER'S TOP LAYER (FR-76).
 *
 * A popover, a menu, a list of suggestions: each used to hang from its
 * trigger with `position: absolute` and a `z-index` of its own choosing, in
 * the one stacking context the bar, the scene and the seat's rail share —
 * and on a hosted app the profile opened under the rail at 40 and could not
 * be read. The browser has a layer above every stacking context for exactly
 * this: an element shown with `showPopover()` is drawn over everything on
 * the page, whatever `z-index`, `overflow: hidden` or `backdrop-filter` its
 * ancestors carry, and it is still where it was in the DOM — so an embed's
 * scoped theme still reaches it and its custom properties are inherited,
 * and nothing of it lands on the host's page that was not there before.
 *
 * Chromium 114, Firefox 125 and Safari 17 have it, and Playwright's
 * Chromium, WebKit and Firefox do; where `showPopover` is missing, the pane
 * stands on the ladder's popover rung (`layer("popover")`), over every rail.
 *
 * In the top layer the pane's containing block is the viewport, so it is
 * placed by its anchor's rectangle: under it, or over it where there is
 * more room above (`placePane`), and kept to the viewport on both axes.
 */
export const POPOVER_STYLE: CSSProperties = {
  position: "fixed",
  inset: "auto",
  margin: 0,
  zIndex: layer("popover"),
  boxSizing: "border-box",
};

/** What a pane hangs from: an element, or a point (a right-click). */
export type PopoverAnchor = RefObject<HTMLElement | null> | (() => { readonly x: number; readonly y: number } | null);

export interface PlaceOptions {
  /** Which edge of the anchor the pane lines up with. `end` (the default) hangs it from the anchor's right edge. */
  readonly align?: "start" | "end";
}

/** The pane's distance from its anchor, and from the viewport's edges. */
const GAP = 6;
const MARGIN = 8;

const supportsTopLayer = (pane: HTMLElement): boolean => typeof (pane as { showPopover?: unknown }).showPopover === "function";

/** Whether the pane is in the top layer now. */
export function inTopLayer(pane: HTMLElement): boolean {
  try {
    return pane.matches(":popover-open");
  } catch {
    return false;
  }
}

function anchorRect(anchor: PopoverAnchor): { left: number; right: number; top: number; bottom: number } | null {
  if (typeof anchor === "function") {
    const at = anchor();
    return at ? { left: at.x, right: at.x, top: at.y, bottom: at.y } : null;
  }
  const element = anchor.current;
  if (!element || !element.isConnected) return null;
  const rect = element.getBoundingClientRect();
  return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
}

/**
 * Puts the pane by its anchor, inside the viewport: under the anchor, or
 * over it when the room above is the larger and the pane does not fit
 * below; no taller than the room it was given, so what it holds scrolls
 * inside it rather than running off the screen.
 */
export function placePane(pane: HTMLElement, anchor: PopoverAnchor, options: PlaceOptions = {}): void {
  const at = anchorRect(anchor);
  if (!at) return;
  const view = { width: document.documentElement.clientWidth || innerWidth, height: innerHeight };
  // The height the pane was designed to stop at, kept the first time: the room is laid over it, never instead of it.
  const designed = (pane.dataset["graviewDesignedHeight"] ??= pane.style.maxHeight);
  pane.style.maxHeight = designed;
  const natural = pane.getBoundingClientRect();
  const below = view.height - at.bottom - GAP - MARGIN;
  const above = at.top - GAP - MARGIN;
  const down = natural.height <= below || below >= above;
  const room = Math.max(96, Math.floor(down ? below : above));
  const height = Math.min(natural.height, room);
  // Border-box (`POPOVER_STYLE`), so the room is the pane's whole height, its frame included.
  if (natural.height > room) pane.style.maxHeight = designed ? `min(${designed}, ${room}px)` : `${room}px`;
  const width = natural.width;
  let wanted = options.align === "start" ? at.left : at.right - width;
  /*
   * INSIDE ITS EMBED WHERE IT FITS THERE. Hung from the right edge of a
   * control at an embed's left (the place list on graview.dev's hero, on a
   * 1024 desk), a pane opened out of the embed's box, over the host's own
   * page; it is kept to the box when it fits in it, and to the window when not.
   */
  const embed = typeof anchor === "function" ? null : anchor.current?.closest("[data-graview-embed]")?.getBoundingClientRect();
  if (embed && width <= embed.right - embed.left) {
    // Hung from the anchor's other edge when that keeps it in, else held at the box's edge.
    if (wanted < embed.left) wanted = at.left + width <= embed.right ? at.left : embed.left;
    else if (wanted + width > embed.right) wanted = at.right - width >= embed.left ? at.right - width : embed.right - width;
  }
  // A sheet the viewport's width (a phone's) stands from its left edge; anything narrower keeps a margin.
  const left = width >= view.width - 2 * MARGIN ? Math.max(0, (view.width - width) / 2) : Math.max(MARGIN, Math.min(wanted, view.width - MARGIN - width));
  const top = Math.round(down ? at.bottom + GAP : Math.max(MARGIN, at.top - GAP - height));
  pane.style.left = `${Math.round(left)}px`;
  pane.style.top = `${top}px`;
  /*
   * SAFARI DRAWS IT WHERE IT WAS PLACED. A right-click on a card in the
   * scene, or on its ground, opened the menu in Safari 18.0 almost wholly
   * under the window's bottom edge at its left: its left and top were
   * written and computed (544px, 343px), and its box stood at (0, 852) —
   * where the pane falls in the page's flow, under the scene, which is
   * where WebKit stands a box in the top layer that has no left or top. The
   * menu's pane is inside the scene's box, a size container, and the engine
   * had not laid it out again after it went into the top layer; writing its
   * left and top again, or hiding and showing it, did not either
   * (bugs.webkit.org 285534, "popover is still dirty after layout"). Chrome
   * laid it out, and on Pages, outside that box, so did Safari.
   *
   * Read back once placed: where the box is not where its left and top say,
   * its position is changed and changed back, which has the engine lay it
   * out whole, at the place written — and, unlike hiding it, leaves the
   * keyboard where it was.
   */
  const drawn = pane.getBoundingClientRect();
  if (inTopLayer(pane) && (Math.abs(drawn.left - Math.round(left)) > 2 || Math.abs(drawn.top - top) > 2)) {
    const position = pane.style.position;
    pane.style.position = position === "absolute" ? "fixed" : "absolute";
    void pane.offsetWidth;
    pane.style.position = position;
  }
}

/**
 * Shows the pane in the top layer while `open`, placed by its anchor and
 * placed again as the page scrolls, the window changes size or the pane's
 * own content does. The pane carries `popover="manual"` and
 * `POPOVER_STYLE`; whoever draws it decides when it is open.
 */
export function useTopLayer(pane: RefObject<HTMLElement | null>, open: boolean, anchor: PopoverAnchor, options: PlaceOptions = {}): void {
  const align = options.align ?? "end";
  useLayoutEffect(() => {
    const element = pane.current;
    if (!open || !element) return;
    if (supportsTopLayer(element) && !inTopLayer(element)) {
      try {
        element.showPopover();
        // The notices stay over it: the ladder's top rung is theirs.
        raiseAgain();
      } catch {
        // Not connected, or shown already: the ladder's rung still holds it over every rail.
      }
    }
    let frame = 0;
    const place = (event?: Event) => {
      // The pane's own scrolling moves nothing it hangs from.
      if (event?.target instanceof Node && element.contains(event.target)) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => placePane(element, anchor, { align }));
    };
    placePane(element, anchor, { align });
    /*
     * A MENU AT THE POINTER NEVER JUMPS AS IT SHRINKS. Typed into, the
     * menu's rows narrow; placed again from the point, a menu that stood
     * over the point (too tall for the room below) fell down under it. Its
     * own size changing keeps its top where it still fits in the window.
     */
    const steady = () => {
      const was = element.style.top;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        placePane(element, anchor, { align });
        const kept = Number.parseFloat(was);
        if (typeof anchor === "function" && Number.isFinite(kept) && kept + element.getBoundingClientRect().height <= innerHeight - MARGIN) element.style.top = was;
      });
    };
    /*
     * CLOSED BY THE BROWSER, OPENED AGAIN. An element taken out of the
     * page leaves the top layer and the browser tells nobody — no event:
     * a pane whose page was moved by taking it out and putting it back
     * stood closed while its owner, and its trigger's `aria-expanded`,
     * said open. While its owner says open, a change to the page's tree
     * that leaves the pane in the page and out of the top layer shows it
     * again, placed where it now hangs from. A pane of this hook's is
     * closed only through its owner (`open`), which stops the watch first.
     */
    /*
     * Where the keyboard last stood in the pane: a focused element taken
     * out of the page lets the keyboard go to nowhere, and once the pane
     * is shown again it goes back there — where it is still nowhere.
     */
    let lastIn: HTMLElement | null = null;
    const entered = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement) lastIn = event.target;
    };
    // Gone on to something outside the pane: not to be put back. A removal lets go to no element, and keeps it.
    const leftFor = (event: FocusEvent) => {
      if (event.relatedTarget instanceof Node && !element.contains(event.relatedTarget)) lastIn = null;
    };
    const reconcile = () => {
      if (!element.isConnected || !supportsTopLayer(element) || inTopLayer(element)) return;
      try {
        element.showPopover();
        raiseAgain();
      } catch {
        return;
      }
      const back = lastIn;
      const active = document.activeElement;
      if (back && back.isConnected && element.contains(back) && (active === null || active === document.body)) back.focus({ preventScroll: true });
      place();
    };
    /*
     * Watched where it can be taken out, and nowhere else: the child lists
     * of the pane's own chain up to the document (through a shadow root's
     * host), watched again from where it stands after each change — not
     * every change in the page, which a scene makes many of while it draws.
     * Only while it is out of the page is the page watched whole.
     */
    const moved = typeof MutationObserver === "undefined" ? null : new MutationObserver(() => {
      reconcile();
      watchChain();
    });
    const watchChain = () => {
      if (!moved) return;
      moved.disconnect();
      // Out of the page for now: the page whole, until it is back.
      if (!element.isConnected) {
        moved.observe(document.documentElement, { childList: true, subtree: true });
        return;
      }
      for (let at: Node | null = element.parentNode; at; at = at.parentNode ?? (at instanceof ShadowRoot ? at.host : null)) moved.observe(at, { childList: true });
    };
    watchChain();
    element.addEventListener("focusin", entered);
    element.addEventListener("focusout", leftFor);
    // Shown again by the mover (`keepTopLayerAcross`): placed from where its anchor stands now.
    const placeAgain = () => place();
    element.addEventListener(TOP_LAYER_KEPT, placeAgain);
    addEventListener("resize", place);
    addEventListener("scroll", place, true);
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => steady());
    watch?.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      // First, so its own closing below is not opened again.
      moved?.disconnect();
      element.removeEventListener("focusin", entered);
      element.removeEventListener("focusout", leftFor);
      element.removeEventListener(TOP_LAYER_KEPT, placeAgain);
      removeEventListener("resize", place);
      removeEventListener("scroll", place, true);
      watch?.disconnect();
      if (element.isConnected && inTopLayer(element)) {
        try {
          element.hidePopover();
        } catch {
          // Gone already.
        }
      }
    };
    // The anchor is read when placing, not watched: a new function each render is the same anchor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pane, align]);
}

/** What stood in the top layer under an element, and how: a popover, or a dialog shown modal. */
type Standing = { readonly element: HTMLElement; readonly modal: boolean };

/** Said on an element `keepTopLayerAcross` could not show again: its owner closes it (`usePopover`). */
export const TOP_LAYER_LOST = "graview:top-layer-lost";
/** Said on an element `keepTopLayerAcross` showed again: its pane is placed from where its anchor now stands (`useTopLayer`). */
export const TOP_LAYER_KEPT = "graview:top-layer-kept";

const isModal = (element: Element): boolean => {
  try {
    return element.matches(":modal");
  } catch {
    return false;
  }
};

function standingIn(subtree: Element): Standing[] {
  const stood: Standing[] = [];
  for (const element of [subtree, ...subtree.querySelectorAll("[popover], dialog")]) {
    if (!(element instanceof HTMLElement)) continue;
    if (element.localName === "dialog" && isModal(element)) stood.push({ element, modal: true });
    else if (inTopLayer(element)) stood.push({ element, modal: false });
  }
  // The dialogs first: a modal dialog shown closes the auto popovers shown before it.
  return [...stood.filter((one) => one.modal), ...stood.filter((one) => !one.modal)];
}

/**
 * WHAT STOOD OVER THE PAGE STILL STANDS AFTER IT MOVES. A browser without
 * `moveBefore` moves an element by taking it out of the page and putting
 * it back, and whatever under it stood in the top layer — the app menu,
 * the inbox, a dialog — leaves it as it goes, closed without its owner
 * being told: the menu's mark still said open, its pane was nowhere, and
 * the keyboard fell to `<body>`. `move` runs here, and what stood in the
 * top layer under `subtree` before it and does not after is shown again,
 * with the notices over it still, and placed again from where its anchor
 * now stands (`TOP_LAYER_KEPT`). What cannot be shown again (moved out of
 * the page, or refused) is closed with its owner told: a dialog by its own
 * `close`, a popover by `TOP_LAYER_LOST`, which `usePopover` closes on. The keyboard is the mover's to put back, after this: it can
 * land only on what is shown.
 */
export function keepTopLayerAcross(subtree: Element, move: () => void): void {
  const stood = standingIn(subtree);
  move();
  let shown = false;
  for (const { element, modal } of stood) {
    if (modal ? isModal(element) : inTopLayer(element)) continue;
    const dialog = element as HTMLDialogElement;
    try {
      if (!element.isConnected) throw new Error("out of the page");
      if (modal) {
        // Still `open`, as a dialog taken out of the page is: showModal() refuses one that is.
        if (dialog.open) dialog.removeAttribute("open");
        dialog.showModal();
      } else element.showPopover();
      shown = true;
      element.dispatchEvent(new Event(TOP_LAYER_KEPT));
    } catch {
      // Closed, and its owner told: a dialog's by its own `close`, a popover's by `TOP_LAYER_LOST`.
      if (modal) {
        if (!dialog.open) dialog.setAttribute("open", "");
        try {
          dialog.close();
        } catch {
          // Gone already.
        }
      } else element.dispatchEvent(new Event(TOP_LAYER_LOST));
    }
  }
  if (shown) raiseAgain();
}

/**
 * WHAT STANDS OVER A POPOVER: the notices (FR-75), the ladder's top rung.
 * The top layer is ordered by when a thing was shown, so a popover opened
 * after a toast would stand over it; each element here is shown again,
 * over it, the moment a popover of the family opens.
 */
const raised = new Set<HTMLElement>();

/** Keeps an element in the top layer over any popover that opens after it; returns the way to stop. */
export function raiseOverPopovers(element: HTMLElement): () => void {
  raised.add(element);
  return () => raised.delete(element);
}

function raiseAgain(): void {
  for (const element of raised) {
    if (!element.isConnected || !inTopLayer(element)) continue;
    try {
      element.hidePopover();
      element.showPopover();
    } catch {
      // Not shown after all: nothing to raise.
    }
  }
}

/**
 * THE ONE OPEN POPOVER, page-wide. Opening one closes the one before it —
 * two embeds on a page included — so a profile and a problems list are
 * never open over each other, each sure it is the one on top.
 */
let current: { readonly name: PopoverName; readonly close: () => void } | null = null;

/** Where the keyboard can land inside a pane. */
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** The first thing in the pane the keyboard can stand on, or the pane itself. */
function firstStop(pane: HTMLElement): HTMLElement {
  for (const candidate of pane.querySelectorAll<HTMLElement>(FOCUSABLE)) {
    // Not one that is hidden, or inside something hidden (a closed setting's own pane).
    // Nor one that says it is not where the keyboard lands (the menu's field: a letter typed reaches it from its rows).
    if (candidate.closest("[hidden]") === null && !candidate.hasAttribute("data-graview-not-first") && getComputedStyle(candidate).visibility !== "hidden") return candidate;
  }
  return pane;
}

export interface PopoverOptions extends PlaceOptions {
  /**
   * Open and closed held by somebody else — the provider's pointer menu, a
   * combobox's own rule for when its list shows. Without these the hook
   * holds it.
   */
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  /** A point to hang from, where there is no trigger: a right-click. */
  readonly at?: () => { readonly x: number; readonly y: number } | null;
  /** Where the keyboard goes back to when there is no trigger: the card a menu was opened on. */
  readonly returnTo?: () => HTMLElement | null;
  /** False draws it as part of something else — a panel inside another surface — and the family leaves it alone. */
  readonly popover?: boolean;
}

export interface Popover {
  readonly open: boolean;
  /** Opens or closes it; closing gives the keyboard back to the trigger when it was inside the pane. */
  setOpen(open: boolean): void;
  toggle(): void;
  /** What the trigger carries: `{...popover.trigger}` and an `onClick` of `toggle`. */
  readonly trigger: {
    readonly ref: (element: HTMLElement | null) => void;
    readonly "aria-expanded": boolean;
    readonly "aria-controls": string;
    readonly "data-graview-popover-trigger": PopoverName;
  };
  /** What the pane carries, with `POPOVER_STYLE` in its style. */
  readonly pane: {
    readonly ref: (element: HTMLElement | null) => void;
    readonly id: string;
    readonly popover: "manual";
    readonly tabIndex: -1;
    readonly "data-graview-popover": PopoverName;
    readonly "data-graview-overlay": "";
  };
}

/**
 * ONE FAMILY OF POPOVERS (FR-77).
 *
 * Every popover had its own way of closing: the profile closed on a press
 * outside it, the districts on a pointer down, the menu at the pointer a
 * frame late; one gave the keyboard back to its button and the next left
 * it on `<body>`; none moved the keyboard in when it opened, so a person
 * working from the keyboard opened the profile and was still on its button;
 * and two could be open at once. This is the one way, and every popover in
 * `POPOVERS` uses it:
 *
 *   one at a time — opening one closes any other, page-wide;
 *   the keyboard goes in — to the pane's first control, or the pane;
 *   Escape closes it, and so does a press anywhere that is not the pane or
 *     its trigger (nor a dialog the pane opened); the keyboard goes back to
 *     the trigger when it was inside the pane or the press left it nowhere;
 *   it hangs from its trigger, in the top layer (`useTopLayer`), turned
 *     over when there is more room above and no taller than the room, so
 *     no row of it is ever under the viewport's edge.
 */
/** Whether the keyboard is nowhere: on <body>, or on no element at all. */
const nowhere = (): boolean => {
  const active = document.activeElement;
  return active === null || active === document.body;
};

export function usePopover(name: PopoverName, options: PopoverOptions = {}): Popover {
  const { at, returnTo, onOpenChange } = options;
  const enabled = options.popover !== false;
  const [held, setHeld] = useState(false);
  const open = options.open ?? held;
  const triggerRef = useRef<HTMLElement | null>(null);
  const paneRef = useRef<HTMLElement | null>(null);
  // Callbacks, so a button, a section or a list can each carry them.
  const holdTrigger = useCallback((element: HTMLElement | null) => {
    triggerRef.current = element;
  }, []);
  const holdPane = useCallback((element: HTMLElement | null) => {
    paneRef.current = element;
  }, []);
  const id = `graview-popover-${useId().replace(/:/g, "")}`;
  const latest = useRef({ onOpenChange, returnTo, controlled: options.open !== undefined });
  latest.current = { onOpenChange, returnTo, controlled: options.open !== undefined };

  const change = useCallback((next: boolean) => {
    if (!latest.current.controlled) setHeld(next);
    latest.current.onOpenChange?.(next);
  }, []);

  /*
   * THE KEYBOARD BACK TO THE TRIGGER: the one in the document now, by its
   * `aria-controls` — a bar that drew its tools again has a new button, and
   * focusing the one it replaced does nothing — else where the owner says.
   * Asked again a frame later where it was left nowhere: WebKit, a pane
   * leaving the top layer, can hand the keyboard to <body> after it.
   */
  const giveBack = useCallback(() => {
    /*
     * The first of them the keyboard can land on: a trigger the person
     * cannot see now — a tool in the one menu, which closed as this opened
     * from it — takes no focus, and the keyboard goes on to where the owner
     * says (`returnTo`: the menu's control) rather than to <body>.
     */
    for (const one of [document.querySelector<HTMLElement>(`[aria-controls="${id}"]`), triggerRef.current, latest.current.returnTo?.() ?? null]) {
      if (!one) continue;
      one.focus({ preventScroll: true });
      if (document.activeElement === one) return;
    }
  }, [id]);

  /** Closes it; the keyboard goes back to where it came from when it was inside, or nowhere. */
  const close = useCallback(
    (back: boolean) => {
      const pane = paneRef.current;
      const active = typeof document === "undefined" ? null : document.activeElement;
      const lost = active === null || active === document.body || (pane !== null && pane.contains(active));
      change(false);
      if (!back || !lost) return;
      giveBack();
      requestAnimationFrame(() => {
        if (nowhere()) giveBack();
      });
    },
    [change, giveBack],
  );

  useTopLayer(paneRef, enabled && open, at ?? triggerRef, options.align ? { align: options.align } : {});

  // Lost from the top layer where it could not be shown again (`keepTopLayerAcross`): closed, its trigger told, the keyboard back on it. Heard from the commit it opens in: a page moved in that commit is moved in a layout effect.
  useLayoutEffect(() => {
    const pane = paneRef.current;
    if (!enabled || !open || !pane) return;
    const lost = () => close(true);
    pane.addEventListener(TOP_LAYER_LOST, lost);
    return () => pane.removeEventListener(TOP_LAYER_LOST, lost);
  }, [enabled, open, close]);

  useEffect(() => {
    if (!enabled || !open) return;
    const me = { name, close: () => close(false) };
    if (current && current.close !== me.close) current.close();
    current = me;
    /* The keyboard goes in, unless it stays in a combobox's box. */
    if (POPOVERS[name].focus === "into") {
      const pane = paneRef.current;
      if (pane && !pane.contains(document.activeElement)) firstStop(pane).focus({ preventScroll: true });
    }
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close(true);
    };
    const away = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      const pane = paneRef.current;
      if (pane?.contains(target) || triggerRef.current?.contains(target)) return;
      /*
       * A CONTROL IN HERE MAY OPEN SOMETHING BIGGER THAN HERE: the studio is
       * a dialog its button in the profile opens, portaled to the body, and
       * a press inside it is not a press away from the pane that opened it.
       * A dialog the pane itself stands in (the studio's own seat) is not
       * that: a press elsewhere in it is away.
       */
      const dialog = target instanceof Element ? target.closest('[role="dialog"], [role="alertdialog"]') : null;
      if (dialog && !(pane && dialog.contains(pane))) return;
      close(false);
      /*
       * A press on something that takes the keyboard keeps it; a press on
       * bare ground gives it back to the trigger. Not to a combobox's box: a
       * press away from a text box is leaving it, and putting the keyboard
       * back in would open its list again.
       */
      if (POPOVERS[name].focus !== "into") return;
      requestAnimationFrame(() => {
        if (nowhere() || (pane !== null && pane.contains(document.activeElement))) giveBack();
      });
    };
    /*
     * A DIALOG IT OPENED TAKES OVER. The studio is a dialog its button in
     * the profile opens; in the top layer the profile stood over it and
     * covered its bar. When the keyboard goes into a dialog the pane does
     * not hold, the pane closes (it stays mounted where its owner keeps it
     * so, and the dialog with it), and when that dialog is gone and has left
     * the keyboard nowhere — its way back was a control in the closed pane —
     * the keyboard goes to the trigger.
     */
    let handedTo: Element | null = null;
    let watching: MutationObserver | null = null;
    const takenOver = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const pane = paneRef.current;
      const dialog = target.closest('[role="dialog"], [role="alertdialog"]');
      if (!dialog || (pane && (pane.contains(dialog) || dialog.contains(pane)))) return;
      handedTo = dialog;
      close(false);
    };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("focusin", takenOver);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("focusin", takenOver);
      const dialog = handedTo;
      if (dialog && typeof MutationObserver !== "undefined") {
        watching?.disconnect();
        watching = new MutationObserver(() => {
          if (dialog.isConnected) return;
          watching?.disconnect();
          requestAnimationFrame(() => {
            if (nowhere() || document.activeElement!.closest("[hidden]") !== null) giveBack();
          });
        });
        watching.observe(document.body, { childList: true, subtree: true });
        // Given up after a while: a dialog left open for good is not waited on.
        setTimeout(() => watching?.disconnect(), 10 * 60_000);
      }
      if (current?.close === me.close) current = null;
    };
  }, [enabled, open, name, close, giveBack]);

  return {
    open,
    setOpen: (next: boolean) => (next ? change(true) : close(true)),
    toggle: () => (open ? close(true) : change(true)),
    trigger: { ref: holdTrigger, "aria-expanded": open, "aria-controls": id, "data-graview-popover-trigger": name },
    pane: { ref: holdPane, id, popover: "manual", tabIndex: -1, "data-graview-popover": name, "data-graview-overlay": "" },
  };
}
