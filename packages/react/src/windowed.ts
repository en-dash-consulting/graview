import type { AnyGraphNode, AnySchema, Principal, Store } from "@graview/core";
import { countKind, judgeKindAsk, kindsKeptFromSeat, readKind, WINDOW_PAGE_MOST, type KindAsk, type KindAskJudged, type KindCount, type WindowAsk, type WindowHandle, type WindowSource, type WindowState } from "@graview/core/kind-pages";
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { useGraviewIfAny } from "./context.js";

/*
 * THE READS A VIEW WRITES ONCE FOR BOTH PAGES (Graview HQ
 * feature:f-page-opens-on-windows, piece 8): `useKind`, `useRecord` and
 * `useCount`, each answering as the seat sees the app, a page at a time.
 * They read a `WindowSource`: the one the provider's store makes
 * (`storeWindows`: the seat's view, read whole, held to the windows' page),
 * or a page's window cache handed in `WindowSourceContext` (`cacheWindows`
 * on `@graview/ship/browser`), so a view that reads through these instead
 * of `useGraph` draws the same on a page that opens on windows.
 *
 * `@graview/react/windowed`, an entry of its own. Its readers are
 * `@graview/core/kind-pages`, which a worker view's host fetched with the
 * view answers `graview.kind` with; a module a lazy part uses and the
 * first chunk reaches is placed in the first chunk, so nothing a page
 * draws first re-exports these: not `./provider`, not `./drawing`, and
 * not `@graview/react`, which the studio and the scene carry.
 */

/** Whether two states hold the same: the same records, by object, and the same count and words. */
const sameState = (a: WindowState, b: WindowState): boolean =>
  a.items.length === b.items.length && a.items.every((one, at) => one === b.items[at]) && a.count.count === b.count.count && a.count.exact === b.count.exact && a.more === b.more && a.loading === b.loading && a.refused === b.refused;

const nothingHeld = (asOf: number, refused?: string): WindowState => ({ items: [], count: { count: 0, exact: true, asOf }, more: false, loading: false, asOf, ...(refused !== undefined ? { refused } : {}) });

/**
 * THE WINDOWS OVER A STORE: the seat's view of it (`store`, as the
 * provider holds it, `store.seenBy(seat)`), read again at each change it
 * hears, a page at a time.
 */
export function storeWindows(store: Store<AnySchema>, principal?: Principal): WindowSource {
  return {
    open(ask) {
      let pages = 1;
      let held: WindowState | undefined;
      let was: WindowState | undefined;
      let heldAt = -1;
      const listeners = new Set<() => void>();
      let stop: (() => void) | undefined;
      /* Judged at each read: a module turned on or off is a change like any other. */
      const judgeNow = (): KindAskJudged | undefined => (ask.window === "list" ? judgeKindAsk(store.schema, ask.kind, { ...(ask.where ? { where: ask.where } : {}), ...(ask.order ? { order: ask.order } : {}), page: ask.limit }, kindsKeptFromSeat(store as never, principal), { policy: store.policy, principal }) : undefined);
      const read = (): WindowState => {
        const asOf = store.servedSeq;
        if (ask.window === "record") {
          const node = typeof ask.id === "string" ? (store.graph.getNode(ask.id) as AnyGraphNode | undefined) : undefined;
          const kept = node && kindsKeptFromSeat(store as never, principal).has(node.kind);
          return node && !kept ? { items: [node], count: { count: 1, exact: true, asOf }, more: false, loading: false, asOf } : nothingHeld(asOf);
        }
        const judged = judgeNow();
        if (!judged!.ok) return nothingHeld(asOf, judged!.says);
        if (judged!.page === 0) return { ...nothingHeld(asOf), count: countKind(store, ask.kind, judged!) };
        const { records, count, more } = readKind(store, ask.kind, judged!, pages);
        return { items: records, count, more, loading: false, asOf };
      };
      const tell = () => {
        for (const listener of [...listeners]) listener();
      };
      return {
        state() {
          /* Read again whenever the store has moved, heard or not (a change between a draw and its subscription included), and at each change the store tells. */
          if (!held || heldAt !== store.servedSeq) {
            const now = read();
            /* The same object while it holds the same: a change elsewhere in the app draws nothing again. */
            held = was && sameState(was, now) ? was : now;
            was = held;
            heldAt = store.servedSeq;
          }
          return held;
        },
        subscribe(listener) {
          listeners.add(listener);
          stop ??= store.subscribe(() => {
            held = undefined;
            tell();
          });
          return () => {
            listeners.delete(listener);
            if (listeners.size === 0) {
              stop?.();
              stop = undefined;
            }
          };
        },
        more() {
          if (!this.state().more) return;
          pages += 1;
          held = undefined;
          tell();
        },
        close() {
          listeners.clear();
          stop?.();
          stop = undefined;
        },
      };
    },
  };
}

/**
 * WHERE THE READS READ, given by a host: a page that opens on windows
 * hands its window cache here. Unsaid, the reads read the provider's store.
 */
export const WindowSourceContext = /* @__PURE__ */ createContext<WindowSource | null>(null);

function useWindowSource(): WindowSource {
  const given = useContext(WindowSourceContext);
  /* A source handed in needs no provider: a page on windows holds no store to provide. */
  const provided = useGraviewIfAny();
  const store = provided?.store;
  const principal = provided?.principal;
  /* The same seat in a new object reads the same windows: the pages asked stay asked. */
  const seat = JSON.stringify(principal);
  return useMemo(() => {
    if (given) return given;
    if (!store) throw new Error("useKind, useRecord and useCount read inside a GraviewProvider, or under a WindowSourceContext a page on windows hands them.");
    return storeWindows(store as unknown as Store<AnySchema>, principal);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the seat is read by what it says.
  }, [given, store, seat]);
}

/** Holds a window open for as long as the component reads it, and the same one while the ask says the same. */
function useWindow(ask: WindowAsk): WindowState & { readonly handle: WindowHandle } {
  const source = useWindowSource();
  const key = JSON.stringify(ask);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the ask is read by what it says, not by which object says it.
  const handle = useMemo(() => source.open(ask), [source, key]);
  useEffect(() => () => handle.close(), [handle]);
  const subscribe = useCallback((listener: () => void) => handle.subscribe(listener), [handle]);
  const read = useCallback(() => handle.state(), [handle]);
  const state = useSyncExternalStore(subscribe, read, read);
  return useMemo(() => ({ ...state, handle }), [state, handle]);
}

/** What `useKind` answers. */
export interface KindPage<N = AnyGraphNode> {
  /** The records of every page asked so far, as the seat is served them. */
  readonly records: readonly N[];
  /** How many records the ask reaches, as the seat sees them: `exact` false is "at least". */
  readonly count: KindCount;
  /** Whether more are left past `records`. */
  readonly more: boolean;
  /** Whether a page is still on its way. */
  readonly loading: boolean;
  /** Asks for the next page. */
  next(): void;
  /** Why the ask was refused, in a sentence: a field or relation the kind does not have. */
  readonly refused?: string;
}

/**
 * THE RECORDS OF A KIND, A PAGE AT A TIME, as the seat sees them:
 * `useKind("feature", { where: { stage: "building" }, order: "-updatedAt" })`.
 * A page holds `page` records, at most `WINDOW_PAGE_MOST` (200), and
 * `next()` adds the next. Drawn again at each change: a record that
 * entered, changed or left the pages asked is in its place.
 */
export function useKind<N = AnyGraphNode>(kind: string, ask: KindAsk = {}): KindPage<N> {
  const state = useWindow({ window: "list", kind, ...(ask.where ? { where: ask.where } : {}), ...(ask.order ? { order: ask.order } : {}), limit: ask.page ?? WINDOW_PAGE_MOST });
  const { handle } = state;
  const next = useCallback(() => handle.more(), [handle]);
  return useMemo(() => ({ records: state.items as readonly N[], count: state.count, more: state.more, loading: state.loading, next, ...(state.refused !== undefined ? { refused: state.refused } : {}) }), [state, next]);
}

/** What `useRecord` answers: the record as the seat is served it, or none where it does not see it (or there is none). */
export interface RecordRead<N = AnyGraphNode> {
  readonly record: N | undefined;
  readonly loading: boolean;
}

/** ONE RECORD, as the seat is served it: none alike for a record it may not see and one that does not exist. */
export function useRecord<N = AnyGraphNode>(id: string | null | undefined): RecordRead<N> {
  const state = useWindow({ window: "record", id: id ?? "" });
  return useMemo(() => ({ record: (id ? state.items[0] : undefined) as N | undefined, loading: state.loading }), [state, id]);
}

/** What `useCount` answers. */
export interface CountRead extends KindCount {
  readonly loading: boolean;
  readonly refused?: string;
}

/**
 * HOW MANY RECORDS OF A KIND THE SEAT SEES, narrowed by `where`: never a
 * record it may not see, and `exact` false where the count is "at least".
 */
export function useCount(kind: string, ask: Pick<KindAsk, "where"> = {}): CountRead {
  const state = useWindow({ window: "list", kind, ...(ask.where ? { where: ask.where } : {}), limit: 0 });
  return useMemo(() => ({ ...state.count, loading: state.loading, ...(state.refused !== undefined ? { refused: state.refused } : {}) }), [state]);
}

export { WINDOW_PAGE_MOST } from "@graview/core/kind-pages";
export type { KindAsk, KindCount, KindOrder, KindWhere, WhereValue, WindowAsk, WindowHandle, WindowSource, WindowState } from "@graview/core/kind-pages";
