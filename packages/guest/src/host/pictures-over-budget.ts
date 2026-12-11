import type { PictureLeftOut, PicturesPastBudget } from "./pictures.js";

/*
 * A VIEW OVER ITS PICTURES BUDGET, AS ONE FINDING (Graview HQ
 * f-view-pictures-under-budget). Its own module, so a page — which fetches
 * host/pictures.ts whole, as a chunk — carries none of these words: only a
 * headless run says the finding.
 */

/**
 * The pictures a view chose came to more than it is handed in one draw
 * (`picturesBytes`, 12 000 000 by default), so those that did not fit — in
 * the order its records are handed — are left out. It names each one, says
 * what they came to against the budget, and how a view stays under it. The
 * page says each picture left out as it goes (`pictures-over-budget`, one
 * sentence a picture); the describer and the audit say this once for the
 * view. A headless run reckons for a screen of two device pixels to a CSS
 * pixel, the most the page reckons for, so it names what a sharp screen
 * leaves out.
 */
export interface PicturesOverBudget {
  readonly code: "pictures-over-budget";
  /** The view, as a sentence names it: its title, else its name, in quotes. */
  readonly view: string;
  /** The most bytes of pictures the view is handed in one draw. */
  readonly budget: number;
  /** What the pictures reckoned against the budget come to together: those handed and those it left out (not those past `most`, or too heavy to fetch). */
  readonly asked: number;
  /** What the pictures it is handed come to. */
  readonly handed: number;
  /** Each picture left out past the budget, in the order its records are handed. */
  readonly left: readonly PictureLeftOut[];
  /** The finding in words, naming the pictures left out. */
  readonly says: string;
}

/** How a view stays under its pictures budget, in a sentence: what each option of `pictures` does. */
export const UNDER_THE_PICTURES_BUDGET =
  'To stay under it, draw pictures narrower ("width", or a "thumb" for a grid), from fewer records ("records": { "subject": true } or their "ids", or "most"), or of only the kinds and fields the view draws ("pictures": ["<kind>"]).';

const said = (n: number) => n.toLocaleString("en-US");

/** The finding for what a view's pictures budget left out (`standInPictures(…).past`). */
export function picturesOverBudget(view: string, past: PicturesPastBudget): PicturesOverBudget {
  const { budget, asked, handed, left } = past;
  const shown = left.slice(0, 12).map((one) => `"${one.name}" on ${one.label ? `"${one.label}"` : "a record"}`);
  const more = left.length > shown.length ? `, and ${said(left.length - shown.length)} more` : "";
  /* A worker view's pictures load as they come into sight: what is over is its first screen, and what is past the budget waits rather than is never drawn. */
  const says = past.screen
    ? `The view ${view} is over its pictures budget on its first screen: the pictures a screen and the one below it hold come to ${said(asked)} bytes drawn on a sharp screen, and a view is handed at most ${said(budget)} bytes of pictures in sight at once, so ${said(left.length)} ${left.length === 1 ? "waits" : "wait"} until others leave sight — ${shown.join(", ")}${more}. ${UNDER_THE_PICTURES_BUDGET}`
    : `The view ${view} is over its pictures budget: the pictures reckoned against it come to ${said(asked)} bytes drawn on a sharp screen, and a view is handed at most ${said(budget)} bytes of pictures in one draw, so ${said(left.length)} ${left.length === 1 ? "is" : "are"} left out — ${shown.join(", ")}${more}. ${UNDER_THE_PICTURES_BUDGET}`;
  return { code: "pictures-over-budget", view, budget, asked, handed, left, says };
}
