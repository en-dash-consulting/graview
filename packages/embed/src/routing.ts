import type { FrameOptions } from "./frame.js";

/*
 * THE ROUTE IN THE FRAGMENT (Graview HQ feature:f-embed-hash-routing).
 *
 * Under `routing: "hash"` the host's page is the app, as under address
 * routing — the one face stands against the window, its bar fixed at the
 * window's top and the window scrolling the page — but the routed face's
 * path lives after the `#`: `app.html#/tasks/t1`. A page served as one file
 * (an export opened from disk, a file on any static host) is linked,
 * reloaded and gone Back and Forward through with no server answering each
 * path, and nothing outside the fragment is touched.
 */

/** Whether the host's page is the app: the one face stands against the window, its route in the address (`"address"`) or in the fragment (`"hash"`). */
export const standsAgainstWindow = (routing: FrameOptions["routing"]): boolean => routing === "address" || routing === "hash";

/** The address a path of the routed face carries under hash routing: `#/tasks/t1`, relative to the page, so a file opened from disk links to itself. */
export const hashHref = (path: string): string => `#${path.startsWith("/") ? path : `/${path}`}`;

/** The routed face's path the fragment holds, with its search and section; none when the fragment names no path (empty, or a stop such as `#overview=1`). */
export function pathInHash(): string | undefined {
  if (typeof window === "undefined") return undefined;
  const held = window.location.hash.slice(1);
  return held.startsWith("/") ? held : undefined;
}

/**
 * THE FIRST PAGE, WRITTEN WHERE THE FRAGMENT NAMES NONE: the path in the
 * fragment when it holds one (a link, a reload, Back), else `first` — the
 * host's `path`, or the page its stop names — put in the fragment in place
 * (no step for Back to undo), so the router opens on it.
 */
export function openedInHash(first: string | undefined): string {
  const held = pathInHash();
  if (held !== undefined) return held;
  const path = first ?? "/";
  // A fragment that is no path (`#overview=1`) is not left for the router to read as one.
  if (typeof window !== "undefined" && (path !== "/" || window.location.hash !== "")) window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}${hashHref(path)}`);
  return path;
}
