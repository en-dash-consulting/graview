import type { AnySchema, Principal, Store } from "@graview/core";
import { retryingImport } from "@graview/core/retry";
import { beingAsked, standsAsked } from "./asked.js";
import type { SaidFirst } from "./confirm-act.js";
import type { ConfirmAnswer, GuestHostOptions } from "./session.js";

/* The dialog, fetched with the first act a view asks for that a person confirms: a page of frames that ask for none carries none of it. */
const confirmChunk = retryingImport(() => import("./confirm-act.js"));

/** What was answered, of one view or of all a page's: how many noes since a yes, when it may be asked again, and when the last no was. */
interface Answered {
  declined: number;
  until: number;
  last: number;
}
const unasked = (): Answered => ({ declined: 0, until: 0, last: -Infinity });
/** What each view was answered, by its name, and what the page was, whichever asked. */
const answers = new WeakMap<object, { readonly page: Answered; readonly views: Map<string, Answered> }>();
/** The longest a view waits to ask again after a person said no. */
const MOST_WAIT_MS = 60_000;
/** After this many noes a view asks nothing more until the person presses in it. */
const MOST_NOES = 3;
/** From this long after a no, a press in a frame counts as one in its view. */
const PRESS_AFTER_MS = 8_000;
/** The most put to a person at once, in characters: more could not be read, nor drawn in good time. */
const MOST_SAID = 200_000;
/** How long a press in a frame may take to be known to the page. */
const PRESS_HEARD_MS = 150;

/** When each element views are drawn in was last pressed, for what is drawn in the page itself. */
const pressedAt = new WeakMap<Element, number>();
function heed(holder: HTMLElement, now: () => number): void {
  if (pressedAt.has(holder)) return;
  pressedAt.set(holder, -Infinity);
  const heard = (event: Event) => {
    /* The dialog is drawn in it too, and answering is no press of the view's. */
    if (event.isTrusted && !event.composedPath().some((at) => at instanceof Element && at.hasAttribute("data-graview-confirm-act"))) pressedAt.set(holder, now());
  };
  for (const type of ["pointerdown", "keydown"]) holder.addEventListener(type, heard, { capture: true, passive: true });
}

/** Whether the person has just pressed in what the holder draws: in the page, or in the frame the keyboard is in. */
function pressedSince(holder: HTMLElement, since: number, now: () => number): boolean {
  if ((pressedAt.get(holder) ?? -Infinity) > since) return true;
  if (now() < since + PRESS_AFTER_MS) return false;
  const root = holder.getRootNode() as Document | ShadowRoot;
  const active = root.activeElement;
  return active?.localName === "iframe" && holder.contains(active) && holder.ownerDocument.defaultView?.navigator.userActivation?.isActive === true;
}

/**
 * HOW ONE VIEW PUTS ITS ACTS TO THE PERSON (confirm-act.ts), for as long as
 * the page holds its store, however often it is mounted: one dialog a page at
 * a time. After a no the view waits before it may ask again, and so does
 * every other on the page: a second first, twice as long after each, and a
 * minute at most, until a person says yes. After three noes a view asks
 * nothing more until the person presses in it, once for each press. A dialog
 * that goes unanswered, for whatever reason, is a no. A change the person has
 * just pressed for (`pressed`) waits for nothing.
 */
export function confirmsWith<S extends AnySchema>(holder: () => HTMLElement, options: { readonly store: Store<S>; readonly principal: Principal; readonly view: string; readonly title: string }, now: () => number = Date.now): (...asked: [...Parameters<NonNullable<GuestHostOptions<S>["confirm"]>>, said?: SaidFirst]) => Promise<ConfirmAnswer> {
  const all = answers.get(options.store) ?? { page: unasked(), views: new Map<string, Answered>() };
  answers.set(options.store, all);
  const its = all.views.get(options.view) ?? unasked();
  all.views.set(options.view, its);
  const seconds = (until: number) => Math.ceil((until - now()) / 1_000);
  return async (calls, signal, pressed, said): Promise<ConfirmAnswer> => {
    const here = holder();
    heed(here, now);
    if (!pressed) {
      if (now() < its.until) return { refused: `You said no to this view a moment ago, so it may ask again in ${seconds(its.until)} seconds.` };
      if (now() < all.page.until) return { refused: `You said no to a view on this page a moment ago, so this one may ask in ${seconds(all.page.until)} seconds.` };
      if (its.declined >= MOST_NOES) {
        if (!pressedSince(here, its.last, now)) await new Promise((heard) => setTimeout(heard, PRESS_HEARD_MS));
        if (!pressedSince(here, its.last, now)) return { refused: `You said no to this view ${MOST_NOES} times, so it asks again once you press in it.` };
      }
    }
    if (signal.aborted) return false;
    if (JSON.stringify(said ?? calls).length > MOST_SAID) return { refused: "This is too long to be shown to you whole, so it was not done." };
    if (beingAsked()) return { refused: "Another view is waiting for your answer, so this change was not put to you." };
    const over = standsAsked();
    try {
      const { confirmActs } = await confirmChunk();
      if (signal.aborted) return false;
      const yes = await confirmActs(holder(), { ...options, calls, signal, ...(said ? { said } : {}) });
      for (const one of pressed && !yes ? [] : [its, all.page]) {
        one.last = now();
        one.until = yes ? 0 : now() + Math.min(MOST_WAIT_MS, 1_000 * 2 ** one.declined);
        one.declined = yes ? 0 : one.declined + 1;
      }
      return yes;
    } finally {
      over();
    }
  };
}
