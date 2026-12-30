import type { Operation } from "../ops/types.js";
import { compareKeys, type Key, type KeyRange } from "./key.js";
import type { LinkDirection } from "./layouts.js";

/**
 * WHAT A READ ANSWERS, and the seams the store's whole-app reads go
 * through (docs/larger-apps.md, D1, D3, D5 and section 7 item 4). Types
 * only, and the cursor's codec: nothing reads through them yet.
 */

/**
 * Why a read of a whole kind, a record's links or the log is made: a short
 * name a census counts (`"list-page"`, `"hub-facts"`, `"sitemap"`), so the
 * reads left over the whole app can be found and may only go down.
 */
export type SeamReason = string;

/**
 * A count, and whether it is the whole answer. `exact: false` says "at
 * least `count`": the read was cut under its budget (D3). `asOf` is the
 * seq it was read at (D5).
 */
export interface Count {
  readonly count: number;
  readonly exact: boolean;
  readonly asOf: number;
}

/**
 * Where a page ended: the rank key of its last item and the seq it was
 * read at (D5). `after` is that key as base64url, so a cursor crosses the
 * wire as text. It stays valid while the log moves.
 */
export interface Cursor {
  readonly after: string;
  readonly asOf: number;
}

/**
 * One page of an ordered read. `cursor` is there when more may follow.
 * `moved` says an op touched the kind after the cursor's seq, so the
 * caller may refresh or carry on (D5): a record that did not change is never
 * repeated or skipped; one that changed may appear twice or not at all.
 * `partly` says the read was cut under its budget, so a better match may lie
 * beyond it (D3, D12); `building` says the index is being rebuilt and the
 * page came from a budgeted scan (D10).
 */
export interface Page<T> {
  readonly items: readonly T[];
  readonly cursor?: Cursor;
  readonly asOf: number;
  readonly moved?: boolean;
  readonly partly?: boolean;
  readonly building?: boolean;
  /**
   * A page of the log (`logPage`): the seq the log begins at, its horizon,
   * 0 where it was never trimmed (`PortStore.trimLog`). A page asked from
   * before it begins at it, as a compacted store's `opsFrom` does, so a
   * caller pages on by `cursor` or by the items' own seqs, never by adding
   * how many came; what lies before it is the host's archive's
   * (`HistoryHost.archived`).
   */
  readonly horizon?: number;
}

/** One link as `edgesOf` reads it from a record. */
export interface EdgeRef {
  readonly relation: string;
  readonly direction: LinkDirection;
  /** The record at the link's other end. */
  readonly other: string;
}

/** What every seam is asked with: why. */
export interface SeamAsk {
  readonly reason: SeamReason;
}

/** A page's ask: why, how many, and where the last page ended. */
export interface PagedAsk extends SeamAsk {
  readonly limit: number;
  readonly after?: Cursor;
}

/**
 * THE NAMED SEAMS (section 7 item 4): the only ways the store's callers read
 * a whole kind, count it, read a record's links or page the log. Each call
 * names its reason. In 0.3.x they answer from the memory graph; in 0.4 from
 * K, N, E and the log over the port. A seat's sight leads each read above
 * them (D3); a seam reads what the store holds.
 */
export interface StorageSeams {
  /** A kind's ids in rank order, a page at a time (K). */
  scanKind(kind: string, ask: PagedAsk): Page<string>;
  /** How many records the kind holds (N). */
  countKind(kind: string, ask: SeamAsk): Count;
  /** A record's links, in link rank, a page at a time (E); every relation when none is named. */
  edgesOf(id: string, ask: PagedAsk & { readonly direction: LinkDirection; readonly relation?: string }): Page<EdgeRef>;
  /** The log from a seq on, a page at a time; from its horizon, which the page says, when the seq is before it. */
  logPage(ask: SeamAsk & { readonly from: number; readonly limit: number }): Page<Operation>;
}

/**
 * A WINDOW a face declares before it draws (D1): the part of the app its
 * first draw reads, which the wire fills. A read outside every window
 * during a draw is a miss (`NeedRecords`).
 */
export type WindowDeclaration =
  /** A list: one page of a kind, in its arrangement's order. */
  | { readonly window: "list"; readonly kind: string; readonly limit: number; readonly after?: Cursor; readonly arrangement?: string }
  /** A record and its neighbors, at most `neighbors` of each relation. */
  | { readonly window: "record"; readonly id: string; readonly neighbors: number }
  /** The scene's lanes: a page of each kind it draws. */
  | { readonly window: "lanes"; readonly lanes: readonly { readonly kind: string; readonly limit: number; readonly after?: Cursor }[] }
  /** Records a host keeps, as the host serves them. */
  | { readonly window: "host"; readonly kind: string; readonly limit: number; readonly after?: Cursor };

/** One thing a draw read and the page's windows did not hold. */
export type Need = { readonly record: string } | { readonly window: WindowDeclaration };

/** A draw passes at most this many times: after the second, a face still missing says it is loading and waits (D1). */
export const MOST_DRAW_PASSES = 2;

/**
 * A DRAW READ OUTSIDE ITS WINDOWS (D1). Legal only in a draw on a page: the
 * boundary collects every miss of a pass, asks the wire once for all of
 * them and draws again, at most `MOST_DRAW_PASSES` times. A plan, a preview
 * or a derived edit never throws it; when its reads leave the page's
 * windows it runs on the server, whose port never misses.
 */
export class NeedRecords extends Error {
  constructor(readonly needs: readonly Need[]) {
    super(`A draw read ${needs.length} thing${needs.length === 1 ? "" : "s"} outside its windows; the boundary fetches ${needs.length === 1 ? "it" : "them"} and draws again.`);
    this.name = "NeedRecords";
  }
}

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** A cursor after this key, read at this seq. */
export function cursorAfter(key: Key, asOf: number): Cursor {
  return { after: base64url(key), asOf };
}

/**
 * The key a cursor ends after, held to the range the read was asked over:
 * a cursor is text a caller hands back, so one that names a key outside
 * the kind or index asked is refused rather than scanned from.
 */
export function cursorKey(cursor: Cursor, within: KeyRange): Key {
  const key = keyOfCursor(cursor);
  if (compareKeys(key, within.from) < 0 || compareKeys(key, within.to) >= 0) throw new RangeError("This cursor ends outside the range it was handed back for.");
  return key;
}

function keyOfCursor(cursor: Cursor): Key {
  if (typeof cursor?.after !== "string" || !/^[A-Za-z0-9_-]*$/.test(cursor.after)) throw new RangeError("A cursor's after is base64url text.");
  const padded = cursor.after.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}
