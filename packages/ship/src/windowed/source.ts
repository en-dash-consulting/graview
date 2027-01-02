import type { AnyGraphNode } from "@graview/core";
import type { WindowAsk, WindowHandle, WindowSource, WindowState } from "@graview/core/kind-pages";
import type { WindowMayRun, WindowPreview } from "@graview/core/storage/windows";
import type { WindowAsked } from "../live/windows-wire.js";
import type { CacheChange, WindowHandle as CacheHandle, WindowState as CacheState } from "./cache.js";
import type { WindowedAcked, WindowedCall, WindowedRemote } from "./open-windowed.js";

/*
 * A PAGE'S READS READ ITS WINDOW CACHE (Graview HQ
 * feature:f-page-opens-on-windows, piece 8). `useKind`, `useRecord` and
 * `useCount` (`@graview/react/windowed`) read a `WindowSource`; over the
 * provider's store that is `storeWindows`, and on a page that opens an app
 * on windows it is `cacheWindows(remote)`, handed to them in
 * `WindowSourceContext`. It imports only types of React's reads, which are
 * core's (`@graview/core/kind-pages`), so React never imports ship.
 *
 * - A window is held from the moment a reader subscribes, and let go of a
 *   turn after the last one leaves, so a render React throws away opens
 *   nothing and StrictMode's replay keeps the one window it had.
 * - What a window holds is what the cache holds, read as it is read: a
 *   record the cache lets go of is gone from every reader's next draw.
 * - A count (a list asked at page size 0) is read from a window of one
 *   record of the kind, not the server's `count` question: a question is
 *   answered once, and a window is told each time its count moves, so a
 *   count stays live with no list of its kind open; and it is the cache's,
 *   emptied with everything else when the seat changes.
 * - A list narrowed (`where`) or put in order (`order`) is refused in a
 *   sentence: the wire does not carry them yet.
 *
 * `windowedStore(remote)` is the store such a page acts through: a whole
 * read of the app is refused (`WholeReadRefused`), acts and undos go to
 * the server, and what the seat may do is the server's `may` answer.
 *
 * Browser-safe: it reaches no `node:` builtin.
 */

/** What a list narrowed or put in order is told, for now. */
export const NARROWED_NOT_YET = "This page opens the app a piece at a time, and a list narrowed or put in order is not asked that way yet: open it without where and order.";

/** What a page reads of windows, and what it asks. */
export interface CacheWindowsLimits {
  /** How many links of each relation a record window asks for, each way: none unless said, and held to the server's `recordNeighbors`. */
  readonly neighbors?: number;
}

const nothing = (asOf: number, loading: boolean, refused?: string): WindowState => ({ items: [], count: { count: 0, exact: true, asOf }, more: false, loading, asOf, ...(refused !== undefined ? { refused } : {}) });

/** The wire's ask for a view's ask: `undefined` where there is nothing to open. */
function askedOf(ask: WindowAsk, neighbors: number): WindowAsked | undefined {
  if (ask.window === "record") return typeof ask.id === "string" && ask.id !== "" ? { window: "record", id: ask.id, neighbors } : undefined;
  return { window: "list", kind: ask.kind, limit: ask.limit };
}

/** A cache window's state as a view reads it. */
function readOf(state: CacheState, countOnly: boolean): WindowState {
  const asOf = state.asOf ?? 0;
  if (countOnly) return { items: [], count: state.count ?? { count: 0, exact: false, asOf }, more: false, loading: state.loading, asOf, ...(state.closed ? { refused: state.closed.sentence } : {}) };
  if (state.asked.window === "record") {
    const record = state.record;
    return { items: record ? [record] : [], count: state.count ?? { count: record ? 1 : 0, exact: record !== undefined, asOf }, more: false, loading: state.loading, asOf, ...(state.closed ? { refused: state.closed.sentence } : {}) };
  }
  return {
    items: state.items,
    count: state.count ?? { count: state.items.length, exact: false, asOf },
    more: state.cursor !== undefined,
    loading: state.loading || state.loadingMore,
    asOf,
    ...(state.closed ? { refused: state.closed.sentence } : {}),
  };
}

/** A handle on one window of the cache, held while something reads it. */
function windowHandle(remote: WindowedRemote, asked: WindowAsked, countOnly = false): WindowHandle {
  const listeners = new Set<() => void>();
  let inner: CacheHandle | undefined;
  let stop: (() => void) | undefined;
  let letGo = false;
  /** The last cache state read, and what it read as: the same object while it is the same. */
  let seen: CacheState | undefined;
  let read: WindowState | undefined;
  /* Nothing known yet: counted as "at least none", never as exactly none. */
  const loading: WindowState = { ...nothing(0, true), count: { count: 0, exact: false, asOf: 0 } };
  const tell = (): void => {
    for (const listener of [...listeners]) listener();
  };
  const hold = (): void => {
    if (inner) return;
    inner = remote.open(asked);
    stop = inner.subscribe(tell);
  };
  /** Let go of a turn later, unless a reader came back meanwhile (StrictMode unsubscribes and subscribes again in one go). */
  const release = (): void => {
    if (letGo) return;
    letGo = true;
    queueMicrotask(() => {
      letGo = false;
      if (listeners.size > 0 || !inner) return;
      stop?.();
      stop = undefined;
      inner.release();
      inner = undefined;
    });
  };
  return {
    state() {
      // Before anything subscribes, the window an earlier reader opened is read without holding it.
      const now = inner ? inner.state() : remote.cache.peek(asked);
      if (!now) return loading;
      if (now !== seen) {
        seen = now;
        read = readOf(now, countOnly);
      }
      return read!;
    },
    subscribe(listener) {
      listeners.add(listener);
      hold();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) release();
      };
    },
    more() {
      if (inner) inner.more();
    },
    close() {
      listeners.clear();
      release();
    },
  };
}

/** A handle that holds nothing and never will: an ask refused, or a record asked by no id. */
function fixedHandle(state: WindowState): WindowHandle {
  return { state: () => state, subscribe: () => () => {}, more() {}, close() {} };
}

/**
 * THE READS OF A PAGE ON WINDOWS: a `WindowSource` over `openWindowed`'s
 * remote, for `WindowSourceContext`. Each `open` is one reader's handle; two
 * readers of one ask share the cache's one window.
 */
export function cacheWindows(remote: WindowedRemote, limits: CacheWindowsLimits = {}): WindowSource {
  const neighbors = Math.max(0, Math.floor(limits.neighbors ?? 0));
  return {
    open(ask) {
      if (ask.window === "list" && (ask.where !== undefined || ask.order !== undefined)) return fixedHandle(nothing(0, false, NARROWED_NOT_YET));
      // A count is a window of one record, read for its count alone: the server tells a window each time its count moves, and two counts of a kind share it.
      if (ask.window === "list" && ask.limit === 0) return windowHandle(remote, { window: "list", kind: ask.kind, limit: 1 }, true);
      const asked = askedOf(ask, neighbors);
      if (!asked) return fixedHandle(nothing(0, false));
      return windowHandle(remote, asked);
    },
  };
}

/** What a whole read of a store on windows is told: it holds only the windows open, never the app. */
export class WholeReadRefused extends Error {
  constructor(readonly what: string) {
    super(`This page opens the app a piece at a time, so it never holds the whole of it: ${what} is not read here. Read a window (useKind, useRecord, useCount) instead.`);
    this.name = "WholeReadRefused";
  }
}

/** One act's ask of what the seat may do: an act, the record it is pressed on, and its arguments. */
export interface MayAsk {
  readonly act: string;
  readonly record?: string;
  readonly args?: Readonly<Record<string, unknown>>;
}

/**
 * THE STORE A PAGE ON WINDOWS ACTS THROUGH. It holds no graph: reading the
 * app whole (`graph`, `log`, `snapshot()`, `seenBy()`) throws
 * `WholeReadRefused`. Its reads are `windows`; its acts go to the server
 * under a batch the page names, so one sent again after its answer was
 * lost is made once; what the seat may do is asked (`may`).
 */
export class WindowedStore {
  /** What the page's reads read: hand it to `WindowSourceContext`. */
  readonly windows: WindowSource;
  constructor(
    readonly remote: WindowedRemote,
    limits: CacheWindowsLimits = {},
  ) {
    this.windows = cacheWindows(remote, limits);
  }
  /** Refused: a page on windows holds no graph. */
  get graph(): never {
    throw new WholeReadRefused("the graph");
  }
  /** Refused: the history is paged by the server (`remote.ask({ q: "history" })`). */
  get log(): never {
    throw new WholeReadRefused("the history");
  }
  /** Refused: there is no whole app to snapshot here. */
  snapshot(): never {
    throw new WholeReadRefused("a snapshot of the app");
  }
  /** Refused: the server already judged every window for the seat, and there is no other seat's view to read. */
  seenBy(): never {
    throw new WholeReadRefused("the app as another seat sees it");
  }
  /** A record as a window holds it now, or nothing where none does. */
  record(id: string): AnyGraphNode | undefined {
    return this.remote.record(id);
  }
  /** One act, run on the server. */
  act(call: WindowedCall, options?: { readonly since?: string }): Promise<WindowedAcked> {
    return this.applyAll([call], options);
  }
  /** Acts as one gesture, run on the server. `since`: the `may` or `preview` answer's, when they were offered on one. */
  applyAll(calls: readonly WindowedCall[], options?: { readonly since?: string }): Promise<WindowedAcked> {
    return this.remote.send(calls, options);
  }
  /** Takes back batches this seat made. */
  undo(batches: string | readonly string[]): Promise<WindowedAcked> {
    return this.remote.undo(typeof batches === "string" ? [batches] : batches);
  }
  /** Which of these acts the seat may run, on which records: the server's answer, nothing run. */
  may(asks: readonly MayAsk[]): Promise<WindowMayRun> {
    return this.remote.ask({ q: "may", asks });
  }
  /** What these acts would do, as the seat would be served it: nothing written. */
  preview(calls: readonly WindowedCall[]): Promise<WindowPreview> {
    return this.remote.preview(calls);
  }
  /** Told of every record let go of or changed. */
  subscribe(listener: (change: CacheChange) => void): () => void {
    return this.remote.cache.subscribe(listener);
  }
}

/** The store a page on windows acts through, over `openWindowed`'s remote. */
export const windowedStore = (remote: WindowedRemote, limits?: CacheWindowsLimits): WindowedStore => new WindowedStore(remote, limits);
