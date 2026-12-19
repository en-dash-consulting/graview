import type { AnySchema, Principal, Store } from "@graview/core";
import { retryingImport } from "@graview/core/retry";
import type { ConfirmAnswer, GuestHostOptions } from "./session.js";

/* The dialog, fetched with the first act a view asks for that a person confirms: a page of frames that ask for none carries none of it. */
const confirmChunk = retryingImport(() => import("./confirm-act.js"));

/** One dialog a page at a time. */
let standing = false;
/** The longest a view waits to ask again after a person said no. */
const MOST_WAIT_MS = 60_000;

/**
 * HOW ONE VIEW PUTS ITS ACTS TO THE PERSON (confirm-act.ts), for as long as
 * it is mounted, whatever documents it loads: one dialog a page at a time,
 * and after a no the view waits before it may ask again, twice as long
 * after each, a second first and a minute at most, until a person says yes.
 */
export function confirmsWith<S extends AnySchema>(holder: () => HTMLElement, options: { readonly store: Store<S>; readonly principal: Principal; readonly title: string }, now: () => number = Date.now): NonNullable<GuestHostOptions<S>["confirm"]> {
  let declined = 0;
  let until = 0;
  return async (calls, signal): Promise<ConfirmAnswer> => {
    if (now() < until) return { refused: `You said no to this view a moment ago, so it may ask again in ${Math.ceil((until - now()) / 1_000)} seconds.` };
    if (standing) return { refused: "Another view is waiting for your answer, so this change was not put to you." };
    standing = true;
    try {
      const { confirmActs } = await confirmChunk();
      if (signal.aborted) return false;
      const yes = await confirmActs(holder(), { ...options, calls, signal });
      if (yes) declined = 0;
      else if (!signal.aborted) {
        until = now() + Math.min(MOST_WAIT_MS, 1_000 * 2 ** declined);
        declined += 1;
      }
      return yes;
    } finally {
      standing = false;
    }
  };
}
