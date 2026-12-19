import type { AnySchema, Principal, Store } from "@graview/core";
import { retryingImport } from "@graview/core/retry";
import { beingAsked, standsAsked } from "./asked.js";
import type { ConfirmAnswer, GuestHostOptions } from "./session.js";

/* The dialog, fetched with the first act a view asks for that a person confirms: a page of frames that ask for none carries none of it. */
const confirmChunk = retryingImport(() => import("./confirm-act.js"));

/** What each view was answered, by its name. */
const answers = new WeakMap<object, Map<string, { declined: number; until: number }>>();
/** The longest a view waits to ask again after a person said no. */
const MOST_WAIT_MS = 60_000;

/**
 * HOW ONE VIEW PUTS ITS ACTS TO THE PERSON (confirm-act.ts), for as long as
 * the page holds its store, however often it is mounted: one dialog a page at a time,
 * and after a no the view waits before it may ask again, twice as long
 * after each, a second first and a minute at most, until a person says yes.
 * A dialog that goes unanswered, for whatever reason, is a no. A change the
 * person has just pressed for (`pressed`) waits for nothing.
 */
export function confirmsWith<S extends AnySchema>(holder: () => HTMLElement, options: { readonly store: Store<S>; readonly principal: Principal; readonly view: string; readonly title: string }, now: () => number = Date.now): NonNullable<GuestHostOptions<S>["confirm"]> {
  const views = answers.get(options.store) ?? new Map<string, { declined: number; until: number }>();
  answers.set(options.store, views);
  const its = views.get(options.view) ?? { declined: 0, until: 0 };
  views.set(options.view, its);
  return async (calls, signal, pressed): Promise<ConfirmAnswer> => {
    if (!pressed && now() < its.until) return { refused: `You said no to this view a moment ago, so it may ask again in ${Math.ceil((its.until - now()) / 1_000)} seconds.` };
    if (beingAsked()) return { refused: "Another view is waiting for your answer, so this change was not put to you." };
    const over = standsAsked();
    try {
      const { confirmActs } = await confirmChunk();
      if (signal.aborted) return false;
      const yes = await confirmActs(holder(), { ...options, calls, signal });
      if (yes) its.declined = 0;
      else if (!pressed) {
        its.until = now() + Math.min(MOST_WAIT_MS, 1_000 * 2 ** its.declined);
        its.declined += 1;
      }
      return yes;
    } finally {
      over();
    }
  };
}
