import type { AnyGraphNode } from "@graview/core";
import type { KindCount, WindowAsk, WindowHandle, WindowSource, WindowState } from "@graview/core/kind-pages";
import type { WindowMayRun, WindowPreview } from "@graview/core/storage/windows";
import type { WindowAsked, WindowQuestion } from "../live/windows-wire.js";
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
 * - A count (a list asked at page size 0) is the server's `count` question,
 *   asked again when a window's records change, after a reset and once the
 *   page is online again. A count answered as the seat before a reset is
 *   never shown as the seat after.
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
function readOf(state: CacheState): WindowState {
  const asOf = state.asOf ?? 0;
  if (state.asked.window === "record") {
    const record = state.record;
    return { items: record ? [record] : [], count: state.count ?? { count: record ? 1 : 0, exact: true, asOf }, more: false, loading: state.loading, asOf, ...(state.closed ? { refused: state.closed.sentence } : {}) };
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
function windowHandle(remote: WindowedRemote, asked: WindowAsked): WindowHandle {
  const listeners = new Set<() => void>();
  let inner: CacheHandle | undefined;
  let stop: (() => void) | undefined;
  let letGo = false;
  /** The last cache state read, and what it read as: the same object while it is the same. */
  let seen: CacheState | undefined;
  let read: WindowState | undefined;
  const loading = nothing(0, true);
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
        read = readOf(now);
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

/** A count, asked of the server and asked again when what it counts may have changed. */
function countHandle(remote: WindowedRemote, kind: string): WindowHandle {
  const listeners = new Set<() => void>();
  let held: WindowState = nothing(0, true);
  /** Which seat the answer is for: a reset moves it on, and an answer asked before it is not shown. */
  let epoch = 0;
  let asking = false;
  let again = false;
  const stops: (() => void)[] = [];
  const tell = (): void => {
    for (const listener of [...listeners]) listener();
  };
  const set = (next: WindowState): void => {
    held = next;
    tell();
  };
  const ask = (): void => {
    if (listeners.size === 0) return;
    if (asking) {
      again = true;
      return;
    }
    asking = true;
    const asked = epoch;
    const question = { q: "count", kind } as const satisfies WindowQuestion;
    remote.ask(question).then(
      (answer) => {
        asking = false;
        if (asked === epoch && listeners.size > 0) set({ ...nothing(answer.count.asOf, false), count: answer.count as KindCount });
        if (again || asked !== epoch) {
          again = false;
          ask();
        }
      },
      (error: unknown) => {
        asking = false;
        if (asked === epoch && listeners.size > 0) set(nothing(held.asOf, false, error instanceof Error ? error.message : String(error)));
        if (asked !== epoch) ask();
      },
    );
  };
  const start = (): void => {
    stops.push(
      // The seat changed: the count it was answered is let go of before any window's reader is told.
      remote.cache.onReset(() => {
        epoch++;
        again = false;
        held = nothing(0, true);
        tell();
        ask();
      }),
      // A record a window holds entered, changed or left: what it counts may have too.
      remote.cache.subscribe((change: CacheChange) => {
        if (change.changed.length > 0 || change.purged.length > 0) ask();
      }),
      remote.onStatus((status) => {
        if (status === "online") ask();
      }),
    );
    ask();
  };
  const stopAll = (): void => {
    for (const stop of stops.splice(0)) stop();
  };
  return {
    state: () => held,
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1 && stops.length === 0) start();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) queueMicrotask(() => listeners.size === 0 && stopAll());
      };
    },
    more() {},
    close() {
      listeners.clear();
      queueMicrotask(() => listeners.size === 0 && stopAll());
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
      if (ask.window === "list" && ask.limit === 0) return countHandle(remote, ask.kind);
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
