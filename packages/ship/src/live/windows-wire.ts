import type { AnyGraphNode, RefusalReason } from "@graview/core";
import type { KindOrder, KindWhere } from "@graview/core/kind-pages";
import type { Count, SeatPageGroup } from "@graview/core/storage";
import type { RecordLinks, WindowFound, WindowHistory, WindowMayRun, WindowPreview } from "@graview/core/storage/windows";

/*
 * THE LIVE WIRE ON WINDOWS (Graview HQ feature:f-page-opens-on-windows,
 * piece 6): what a page and a server say to each other over the live
 * socket when the server serves its app through its storage port, and the
 * page holds windows of it rather than the whole app.
 *
 * It is an addition to protocol 1, not a new protocol: the socket, the
 * subprotocol (`LIVE_SUBPROTOCOL`) and the codec (`LIVE_WIRE`) are the
 * ones every page speaks, and `hello` and `welcome` say `windows: 1`. A
 * server that serves windows welcomes only a page that says it; a page
 * that says it and is welcomed without it cannot open the app on windows.
 *
 * The server keeps nothing of a socket's windows a page cannot ask for
 * again. A host that sleeps (a Durable Object's hibernation) wakes knowing
 * none of them, and says `resubscribe`: the page opens each window again
 * as it held it, its ask, its cursor and the ids it drew (`held`), and is
 * sent what changed since, judged again for its seat.
 *
 * Types and constants alone: the server half is `portLiveProtocol`
 * (`./port-protocol.ts`, on `@graview/ship` and `/runtime`), and a page's
 * half imports these from `@graview/ship/browser`, which reaches no
 * `node:` builtin.
 */

/** What `hello` and `welcome` say of windows: this version of them. */
export const WINDOWS_WIRE = 1;

/** The longest window id (`wid`) or answer id (`cid`) a page may name. */
export const MOST_WID = 64;

/** A window a page asks for: a page of a kind's list, or a record and its links. */
export type WindowAsked =
  | {
      readonly window: "list";
      readonly kind: string;
      /** How many records a page holds; held to the app's `windowPage`. */
      readonly limit: number;
      /** A cursor a window of this list was handed, as it was handed (`cursor`): the page opens past it. */
      readonly after?: string;
      /** The order and groups the app declares for the list, else rank order. Never with `where` or `order`. */
      readonly arrangement?: "declared";
      /** Which records, as `useKind` asks (`judgeKindAsk`): a field's values, or a relation's far ends by id. A field or relation the kind does not have for the seat is refused in a sentence, alike whether it lacks it or it is kept from the seat. */
      readonly where?: KindWhere;
      /** The order, as `useKind` asks: a field, `-field` the other way, several breaking each other's ties; then the order the records were added in. Its cursor names a place in that order. */
      readonly order?: KindOrder;
    }
  | {
      readonly window: "record";
      readonly id: string;
      /** How many of each relation's links each way; held to the app's `recordNeighbors`. */
      readonly neighbors: number;
    };

/** What a page held of a window, said when it opens it again after a reconnect or a `resubscribe`. */
export interface WindowHeld {
  /** The `asOf` it last had of the window. */
  readonly from: number;
  /** The ids it drew from the window: no more than its page holds. */
  readonly ids: readonly string[];
}

/** One of the questions a page asks the server, answered for its seat and nothing kept. */
export type WindowQuestion =
  /** How many records of a kind the seat sees, narrowed by `where` as a list is. */
  | { readonly q: "count"; readonly kind: string; readonly where?: KindWhere }
  /** One page of a list, read once and held open by nothing. */
  | { readonly q: "page"; readonly window: Extract<WindowAsked, { window: "list" }> }
  /** Which acts the seat may run, on which records, nothing run. */
  | { readonly q: "may"; readonly asks: readonly { readonly act: string; readonly record?: string; readonly args?: Readonly<Record<string, unknown>> }[] }
  /** The records whose words these are, as a search box asks. */
  | { readonly q: "find"; readonly words: string; readonly limit?: number; readonly kinds?: readonly string[]; readonly inKind?: string; readonly from?: string; readonly archived?: boolean; readonly near?: string }
  /** One page of the app's history, newest first. */
  | { readonly q: "history"; readonly before?: number; readonly limit?: number };

/** What a page says on a windowed socket. A field the server does not know is ignored. */
export type WindowedClientMessage =
  /** The first word: the protocol, and that the page holds windows. Says again on the same socket: every window it held is closed, and it opens them again. */
  | { readonly t: "hello"; readonly windows: typeof WINDOWS_WIRE; readonly protocol?: number; readonly wire?: string; readonly build?: string; readonly hostProtocol?: number }
  /**
   * Opens a window under the page's own id for it. `held`: the page held it
   * before (a reconnect, a `resubscribe`), and is sent what changed since.
   * `part`: the page of a list a `more` opened, opened again at the cursor
   * it began at.
   */
  | { readonly t: "open"; readonly wid: string; readonly window: WindowAsked; readonly held?: WindowHeld; readonly part?: number }
  /** The next page of a list window, past the cursor the window's last page was handed: held open as one more part of the window. */
  | { readonly t: "more"; readonly wid: string; readonly after: string }
  /** Closes a window and every part of it. */
  | { readonly t: "close"; readonly wid: string }
  /** A question, answered `answer` under `cid`. */
  | { readonly t: "ask"; readonly cid: string; readonly q: WindowQuestion }
  /** What these acts, as one gesture, would do, as the seat would be served it: answered `answer` under `cid`, nothing written. */
  | { readonly t: "preview"; readonly cid: string; readonly calls: readonly { readonly name: string; readonly args?: Readonly<Record<string, unknown>> }[] }
  /**
   * Acts, as one gesture. `since`: the `since` of the `may` or `preview`
   * answer the page offered them on, as it was handed; a record changed
   * after it is refused `conflict`, never run on what the seat was not shown.
   */
  | {
      readonly t: "call";
      readonly cid: string;
      readonly calls: readonly { readonly name: string; readonly args?: Readonly<Record<string, unknown>> }[];
      readonly since?: string;
      /** The batch the page names for it (`batch:<tag>:<n>`): sent again after its answer was lost, it is answered with what it made the first time, never made twice. */
      readonly batch?: string;
    }
  /** Takes back batches this seat made; `batch` (`undo:<tag>:<n>`) as a call's. */
  | { readonly t: "undo"; readonly cid: string; readonly batches: readonly string[]; readonly batch?: string };

/** What a window is sent: its first page, a page caught up, a `more`, or a change that reached it. */
export interface WindowSaid {
  readonly t: "window";
  readonly wid: string;
  /** Which page of a list window: 0 the one it opened with, then one more for each `more`. Absent on a record window. */
  readonly part?: number;
  /** How many changes this socket was told, counted by the socket, never the app's seq. */
  readonly asOf: number;
  /** Records now on the window that the page did not hold from it, as the seat is served them. */
  readonly entered: readonly AnyGraphNode[];
  /** Records the page held from the window, sent again as they are served now. */
  readonly changed: readonly AnyGraphNode[];
  /** Ids the page held from the window that are not on it now: the page lets go of each one no other window holds. */
  readonly left: readonly string[];
  /** How many records of the kind the seat sees, or, on a record window, one or none: exact, or at least `count`. */
  readonly count: Count;
  /** Every record on the window now, in order: said with a page, and where a change may move one within it (a list in its declared arrangement, or put in an `order`). */
  readonly order?: readonly string[];
  /** Where the page ended, when more may follow, sealed: handed back as it is to `more`. */
  readonly cursor?: string;
  /** The read was cut under its budget: more the seat sees may lie past it. */
  readonly partly?: true;
  /** A list in its declared arrangement: its groups in order, each counted as the seat sees it, and how many of this page's records are in each. */
  readonly groups?: readonly SeatPageGroup[];
  readonly unsorted?: true;
  readonly ungrouped?: true;
  /** A list in its declared arrangement whose cursor names no place on it now: the window holds nothing, and the page opens it again from its start. */
  readonly lost?: true;
  /** A record window: each relation's links, counted as the seat sees them. */
  readonly links?: readonly RecordLinks[];
}

/** Why a window was closed by the server: an ask it could not answer, one over the app's limits, or one it no longer takes (its cursor names no place a seat is shown now). */
export type WindowClosedReason = "invalid" | "limit" | "refused";

/** What a server says on a windowed socket. A message the page does not know is ignored. */
export type WindowedServerMessage =
  /** The answer to `hello`: the server serves windows, its limits, and who this socket is in presence. No seq and no state: a windowed page holds none. */
  | {
      readonly t: "welcome";
      readonly windows: typeof WINDOWS_WIRE;
      readonly protocol: number;
      readonly wire: string;
      readonly version: number;
      readonly build?: string;
      /** The host holds the app and takes no changes for now, in its own words (FR-66). */
      readonly held?: string;
      /** Who this socket is answered as, as a short digest and nothing a page can read: a page that held windows for another seat lets go of everything before it opens them again. */
      readonly seat?: string;
      /** The limits a page keeps to, so it closes its least recently drawn window before asking past them. */
      readonly limits: { readonly windowsPerSocket: number; readonly windowPage: number; readonly recordNeighbors: number; readonly windowOpensPerSecond: number; readonly asksPerSecond: number };
    }
  | WindowSaid
  /** A window the server closed, or would not open, in its sentence: nothing more is sent of it. */
  | { readonly t: "closed"; readonly wid: string; readonly part?: number; readonly reason: WindowClosedReason; readonly sentence: string; /** Over the app's limits: ask again after this many milliseconds. */ readonly retryAfter?: number }
  /** The answer to an `ask` or a `preview`. */
  | ({ readonly t: "answer"; readonly cid: string } & (
      | ({ readonly q: "count"; readonly ok: true; readonly count: Count })
      | ({ readonly q: "page"; readonly ok: true; readonly items: readonly AnyGraphNode[]; readonly cursor?: string; readonly count: Count; readonly asOf: number; readonly partly?: true })
      | ({ readonly q: "may" } & WindowMayRun)
      | ({ readonly q: "preview" } & WindowPreview)
      | ({ readonly q: "find" } & WindowFound)
      | ({ readonly q: "history" } & WindowHistory)
      | { readonly ok: false; readonly reason: WindowClosedReason; readonly sentence: string; readonly retryAfter?: number }
    ))
  /** Acts landed: the batch they landed in, for an undo, and the records they made that the seat is served, so a page can go to one. Every window the change reached was sent first. */
  | { readonly t: "ack"; readonly cid: string; readonly batch?: string; readonly made: readonly string[] }
  /** Refused, in its sentence, and why as a code (FR-46). Nothing landed. */
  | { readonly t: "refused"; readonly cid: string; readonly sentence: string; readonly reason: RefusalReason; readonly wouldNeed?: readonly string[] }
  /** A record the acts name changed since the answer they were offered on (`since`). Nothing landed: the page shows it again and offers to put its change over it. */
  | { readonly t: "conflict"; readonly cid: string; readonly sentence: string; readonly ids: readonly string[] }
  /** Not now (FR-45): sent again after `retryAfter` milliseconds. */
  | { readonly t: "busy"; readonly cid?: string; readonly retryAfter: number; readonly sentence?: string }
  /** The socket's seat changed: every window was closed. The page lets go of every record it holds and opens its windows afresh. */
  | { readonly t: "reset"; readonly sentence: string }
  /** The server holds none of this socket's windows (it slept): the page opens each again, as it held it (`held`). */
  | { readonly t: "resubscribe" }
  /** The host holds the app, or released it (FR-66). */
  | { readonly t: "held"; readonly sentence: string | null }
  /** This server no longer serves the page's protocol (FR-44): the page reloads. */
  | { readonly t: "reload"; readonly reason: string; readonly protocol: number; readonly hostProtocol?: number }
  /** A message the server could not read; `reopen`: the socket's seat is one the host no longer knows, and the page opens a new socket. */
  | { readonly t: "error"; readonly sentence: string; readonly reopen?: true };
