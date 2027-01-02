import type { AnyGraphNode } from "../graph/types.js";
import { HOST_WINDOW_MOST } from "../host/held.js";
import { limitsOf, type AppLimits, type AppLimitsTier } from "../limits.js";
import { isBounded, isSharedSeat, visitorAskerOf } from "../permissions/policy.js";
import { seatKeyOf } from "../seen.js";
import type { Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { compareKeys, encodeKey, type Key } from "./key.js";
import { layout } from "./layouts.js";
import type { PortStore, SeatPage, SeatPageAsk } from "./port-store.js";
import { portWindows, type PortRecordWindow, type PortWindow, type RecordLinks, type RecordWindowAsk, type RecordWindowUpdate, type WindowUpdate } from "./port-windows.js";
import { find, historyPage, momentsFrom } from "./port-history.js";
import { mayRun, preview } from "./port-offer.js";
import { decodeKey } from "./key.js";
import { cursorAfter, cursorKey, type Count, type Cursor } from "./seams.js";
import { prefixRange } from "./key.js";
import { cursorSeal, freshCursorKey, type CursorPosition } from "./window-cursor.js";
import type { MayRunAnswer, MayRunAsk } from "../may-run.js";
import { LARGER_THAN_ONE_CHANGE, OVER_THE_APPS_LIMITS, refusalOf } from "../refusal.js";
import type { PortAct } from "./port-store.js";
import type { PreviewedLink, PreviewedRecord } from "./port-preview.js";
import type { PortFindAsk, PortFound, PortHistoryAsk, PortHistoryPage } from "./port-find.js";
import type { SearchResult } from "../search.js";
import type { Operation } from "../ops/types.js";
import type { SeatPageGroup } from "./arranged-page.js";
import { judgeKindAsk, type KindAskJudged } from "../kind-pages.js";
import type { OrderTerm, WhereTerm, WhereValue } from "../kind-where.js";
import { linkedOf, narrowedPage } from "./port-narrowed.js";

/*
 * `windowAskOf` — WHAT A PAGE MAY ASK OF AN APP SERVED THROUGH ITS PORT
 * (Graview HQ feature:f-page-opens-on-windows, piece 1; docs/larger-apps.md
 * D3, D6 and D7). The one door every window a page opens, every page it
 * asks for and every window it catches up after a reconnect goes through,
 * over `PortStore.openWindow`, `onWindow` and `listPage`.
 *
 * - The seat is the one its host signed the socket in as, handed to
 *   `connect` and held for the socket's life. Nothing a page sends names a
 *   seat: an ask is read field by field and anything else in it is dropped.
 * - A window is answered as the seat is served it. A kind the seat sees
 *   none of, or whose module is off, is answered as a kind the app does not
 *   declare: an empty window counted exactly none, the same words and
 *   shape, read the same way. A cursor is taken only where it ends on a
 *   record the seat is shown now, and handed only where it ends on the
 *   page's last record: one ending on a record the seat may not see and one
 *   ending on none are refused alike, and a read cut by its budget ends
 *   there. A held id is answered the same whether the record it names is
 *   one the seat may not see or none at all.
 * - A count is the one `countSeen` answers, read with the page: what the
 *   seat sees, "at least" where the read was cut. Nothing says when records
 *   the seat may not see last changed, and a catch-up sends again every
 *   record it held that is on the page, never which of them an op touched.
 * - What a seat may do and what a gesture would do are answered as the
 *   store answers them for the seat (`PortStore.mayRun`, `preview`), read
 *   field by field as a window's ask is: a record the seat may not see as
 *   one that does not exist, and of a gesture only what the seat is served
 *   before or after it, said as of what the socket was told. Held to
 *   `asksPerSecond`, apart from the windows' own asks, eight acts asked of
 *   or previewed a token, so a menu of many acts costs a page no more than a few.
 * - Windows are held to the app's limits (`AppLimits`): `windowsPerSocket`
 *   open on a socket, `windowsPerSeat` different windows a seat across its
 *   sockets (a socket at a time for the seat every signed-out visitor
 *   shares, every visitor together held to `windowsForVisitors`),
 *   `windowsPerApp` different windows across the app, `windowOpensPerSecond`
 *   asks a socket, and `windowPage` records a page. Windows asked alike by
 *   one seat are one window on the store, told once and fanned out. Over a
 *   limit, the ask is refused in words and nothing is opened.
 * - Sight a host adds (`heldKinds`, handed to `connect` from its own
 *   sign-in, never from an ask) shows a seat a kind no sight of the app
 *   names, whole: read again for the seat after every change, each record
 *   served as the seat is served it, a record it may not be served passed
 *   over and counted nowhere, and a cursor taken only where it ends on a
 *   record the seat is served. A seat it was not handed for is answered as
 *   for a kind that does not exist. Past `HELD_BUDGET` records the kind is
 *   read no further, and its count says "at least".
 *
 * - A cursor is sealed by the host (`cursorKey`) for the app's store
 *   (`cursorScope`), the seat and the list it pages, and says nothing a page can read: every page that may go on
 *   has one, a page whose read stopped under its budget too. One sealed for
 *   another seat or list, one changed or made up, and one ending on a
 *   record the seat is no longer shown are refused in the words a
 *   malformed one is. A cursor that ends where the read stopped, or past
 *   a record whose key one block of it does not hold (`fitted`), names a
 *   place rather than a record: it is taken whatever stands there now.
 * - `asOf` counts what this socket was told: it starts at 0 and moves by
 *   one for each window of it a change is told to, never with a change it
 *   was not told.
 * - When a window is read again for the sight clock turns on the clock's
 *   instant alone: a window opened, brought to the present, followed on
 *   the host's timer or matched to a commit at another instant than it was
 *   read at is read again.
 *
 * What answers still say of how many records there are, the seat's or
 * not: a count that is "at least" (`exact: false`), and `partly`, say a
 * read stopped under its budget, which turns on how many records it judged
 * as well as how many it served; how many records a page that stopped
 * holds, page after page, which a seat paging on by cursors reads across
 * the whole kind as how many records it is not shown lie between those it
 * is; and how long a read takes, which grows with the records it judges.
 * A host that must say less keeps its pages within the budget, for a seat
 * bounded by another's sight above all.
 *
 * - A record window (`openRecord`, piece 2) is a record and the first
 *   `recordNeighbors` of each relation's links each way whose far end the
 *   seat sees, each relation counted as the seat sees it, over
 *   `PortStore.openRecordWindow`. A record the seat may not see is answered
 *   exactly as one that does not exist; a record or neighbor that leaves the
 *   seat's sight leaves the window. Record windows count against the same
 *   limits as list windows, and record windows one seat asks alike are one.
 *   A count that is "at least" says a relation's links were read no further
 *   under the budget, which turns on how many links it judged.
 *
 * - A list narrowed by a relation reads the links of each record its terms
 *   name that the seat sees, each under a budget of its own: past it, that
 *   record is matched by nothing and the list is `partly` read, which turns
 *   on how many links the record has, as a record window's count does.
 *
 * One door a store: a second door on the same store holds its own limits.
 * On no page: a page holds windows, never a port.
 */

/** Why an ask was refused: it was not one a window can answer, it was over one of the app's limits, or the gesture a preview asked of was refused (`refused`, in the act's own sentence). */
export type WindowRefusalReason = "invalid" | "limit" | "refused";

/** An ask refused, in its sentence. Nothing was opened for it. */
export interface WindowRefused {
  readonly ok: false;
  readonly reason: WindowRefusalReason;
  readonly words: string;
}

/** A page as a window serves it: the records as the seat is served them, where it ended, the seat's count, and what the socket was told as of. */
export interface WindowPage {
  readonly items: readonly AnyGraphNode[];
  /** Where the page ended, when more may follow, sealed by the host: handed back, as it is, as `after` for the next page. */
  readonly cursor?: string;
  /** How many of the kind the seat sees (`countSeen`): exact, or at least `count`. Its `asOf` is the socket's. */
  readonly count: Count;
  /** How many changes this socket was told before this page: the socket's own count, never the app's seq. */
  readonly asOf: number;
  /** The read was cut under its budget: more the seat sees may lie past it. */
  readonly partly?: true;
  /** A list asked for in its declared arrangement (`arrangement: "declared"`): its groups in their order, where its declaration groups it, each counted as the seat sees it. */
  readonly groups?: readonly SeatPageGroup[];
  /** A list asked for in its declared arrangement whose sort reads a value the port cannot work out for the seat: its records are not sorted by it. */
  readonly unsorted?: true;
  /** A list asked for in its declared arrangement whose grouping reads a value the port cannot work out for the seat: its records are not grouped by it. */
  readonly ungrouped?: true;
  /** A list asked for in its declared arrangement from a cursor that names no place on it as it is arranged now (its declaration changed since): nothing is on this page, and the list is asked again from its start. */
  readonly lost?: true;
}

/** A window opened: its id on this socket and its first page. */
export interface WindowOpened extends WindowPage {
  readonly ok: true;
  readonly window: string;
}

/** A window opened again after a reconnect, and what it holds against what the page held. */
export interface WindowCaughtUp extends WindowOpened {
  /** Records on the page now that the page did not hold. */
  readonly entered: readonly AnyGraphNode[];
  /** Records the page held that are on it still, sent again as they are served now. */
  readonly changed: readonly AnyGraphNode[];
  /** Ids the page held that are not on it now. */
  readonly left: readonly string[];
}

/** What an open window is told when a change reaches it. */
export interface WindowTold {
  readonly window: string;
  /** How many changes this socket was told, this one with them. */
  readonly asOf: number;
  readonly entered: readonly AnyGraphNode[];
  readonly changed: readonly AnyGraphNode[];
  readonly left: readonly string[];
  readonly count: Count;
  /** A list in its declared arrangement: every record on its page now, in order, since a change may move one within it. */
  readonly order?: readonly string[];
  /** A list in its declared arrangement: its groups now, where its declaration groups it. */
  readonly groups?: readonly SeatPageGroup[];
  /** A list in its declared arrangement whose cursor names no place on it now: the window holds nothing, and the page opens the list again from its start. */
  readonly lost?: true;
}

/** A record window as a socket is handed it: the record and its neighbors as the seat is served them, each relation's links, and what the socket was told as of. */
export interface RecordWindowPage {
  readonly id: string;
  readonly record?: AnyGraphNode;
  readonly neighbors: readonly AnyGraphNode[];
  readonly links: readonly RecordLinks[];
  /** One where the seat is served the record, none where it is not; its `asOf` is the socket's. */
  readonly count: Count;
  readonly asOf: number;
  readonly partly?: true;
}

/** A record window opened: its id on this socket and its page. */
export interface RecordWindowOpened extends RecordWindowPage {
  readonly ok: true;
  readonly window: string;
}

/** A record window opened again after a reconnect, and what it holds against what the page held. */
export interface RecordWindowCaughtUp extends RecordWindowOpened {
  readonly entered: readonly AnyGraphNode[];
  readonly changed: readonly AnyGraphNode[];
  readonly left: readonly string[];
}

/** What an open record window is told when a change reaches it. */
export interface RecordWindowTold {
  readonly window: string;
  readonly asOf: number;
  readonly entered: readonly AnyGraphNode[];
  readonly changed: readonly AnyGraphNode[];
  readonly left: readonly string[];
  readonly links: readonly RecordLinks[];
  readonly count: Count;
  readonly partly?: true;
}

/** Which acts the seat may run, as the store answers for it (`PortStore.mayRun`), as of what the socket was told. */
export interface WindowMayRun {
  readonly ok: true;
  /** How many changes this socket was told before this answer: the page asks again once a record it was answered of changes. */
  readonly asOf: number;
  /** Sealed by the host: handed back, as it is, with the act the page presses on this answer, and read by the host with `WindowSocket.since` as that act's `ifUnchangedSince`, so a record changed since is refused as a change since. */
  readonly since: string;
  readonly answers: readonly MayRunAnswer[];
}

/** What a gesture would do, as the seat would be served it (`PortStore.preview`), as of what the socket was told. */
export interface WindowPreview {
  readonly ok: true;
  readonly asOf: number;
  /** As `WindowMayRun.since`: the preview's own instant, for the act that makes what it showed. */
  readonly since: string;
  readonly records: readonly PreviewedRecord[];
  readonly links: { readonly added: readonly PreviewedLink[]; readonly removed: readonly PreviewedLink[] };
  readonly said: string;
}

/** What a host says of a socket beyond its seat, from its own sign-in. */
export interface WindowConnectOptions {
  /**
   * Kinds no sight of the app names that the host shows this seat whole
   * (Graview Cloud shows an app's owner its kinds no sight names). A kind a
   * sight names, one the app does not declare, or one whose module is off is
   * passed over: the seat sees it as its sights say.
   */
  readonly heldKinds?: readonly string[];
}

/** One socket's door: every ask answered for the seat it was connected as. */
export interface WindowSocket {
  /** Opens a list window on `{ kind, limit, after?, arrangement?, where?, order? }`, `after` a cursor a page of the same ask was handed, `where` and `order` as `useKind` asks them (`judgeKindAsk`): its first page, and what changes reach it from now on (`onUpdate`). */
  open(asked: unknown): WindowOpened | WindowRefused;
  /** One page of `{ kind, limit, after? }`, read once and held open by nothing. */
  page(asked: unknown): ({ readonly ok: true } & WindowPage) | WindowRefused;
  /** Opens a window again after a reconnect: what the page held (`held`, the ids it drew, as of `from`, the `asOf` it last had) against the page now. */
  catchUp(asked: unknown, since: unknown): WindowCaughtUp | WindowRefused;
  /** How many records of a kind the seat sees (`countSeen`), narrowed by `where` as a list's is where one is said. */
  count(kind: unknown, where?: unknown): { readonly ok: true; readonly count: Count } | WindowRefused;
  /** Opens a record window on `{ id, neighbors }`: the record and at most `neighbors` of each relation's links each way, and what changes reach it from now on (`onRecordUpdate`). */
  openRecord(asked: unknown): RecordWindowOpened | WindowRefused;
  /** Opens a record window again after a reconnect: what the page held (`held`, the ids it drew, as of `from`) against the window now. */
  catchUpRecord(asked: unknown, since: unknown): RecordWindowCaughtUp | WindowRefused;
  /** Which of `{ asks: [{ act, record?, args? }] }` the seat may run, each answered as `mayRun` answers it, nothing run. */
  may(asked: unknown): WindowMayRun | WindowRefused;
  /** What `{ calls: [{ name, args }] }`, as one gesture, would do, as the seat would be served it, nothing written; refused (`refused`) in the act's own sentence where it would be. */
  preview(asked: unknown): WindowPreview | WindowRefused;
  /** The records whose words are `{ words, limit?, kinds?, inKind?, from?, archived?, near? }`, as the seat sees them (`PortStore.find`): what a search box asks. */
  find(asked: unknown): WindowFound | WindowRefused;
  /** One page of the app's history, `{ before?, from?, limit? }`, as the seat is served it (`PortStore.historyPage`): newest first, a page's `earlier` asked for the one before it, or forward from `from`, a page's `later` for the one after it. */
  history(asked: unknown): WindowHistory | WindowRefused;
  /** What a `since` this socket was handed says, as an act's `ifUnchangedSince` for its host to ask the store with; undefined for one sealed for another socket's seat or store, changed, or made up. A host takes an act's `ifUnchangedSince` from a page only this way, never as a number the page sent. */
  since(token: unknown): number | undefined;
  /** Closes one of this socket's windows; an id it does not hold is passed over. */
  close(window: unknown): void;
  /** Closes every window of the socket: the socket is gone, or its seat changed. */
  end(): void;
  /** Told each change that reaches one of this socket's windows. */
  onUpdate(listener: (told: WindowTold) => void): () => void;
  /** Told each change that reaches one of this socket's record windows. */
  onRecordUpdate(listener: (told: RecordWindowTold) => void): () => void;
  /** How many windows the socket holds open. */
  readonly windows: number;
}

/** What a find answers a page: as `search` answers, its matches held to `windowPage`. */
export interface WindowFound {
  readonly ok: true;
  readonly asOf: number;
  readonly hits: SearchResult["hits"];
  readonly words: string;
  readonly conditions: SearchResult["conditions"];
  readonly searched: SearchResult["searched"];
  readonly byKind: SearchResult["byKind"];
  readonly total: number;
  /** The matching records' ids in rank order, the first `windowPage` of them. */
  readonly matched: readonly string[];
  /** Whether more records matched than `matched` holds. */
  readonly moreMatched?: true;
  readonly stopped?: SearchResult["stopped"];
}

/** What a page of history answers a page. */
export interface WindowHistory {
  readonly ok: true;
  readonly asOf: number;
  readonly ops: readonly Operation[];
  /** Where the page before this one ends: asked as `before` for it; absent at the first change the port pages back to. */
  readonly earlier?: number;
  /** Where the page after this one begins: asked as `from` for it; absent at the head. */
  readonly later?: number;
}

/** What a host hands `windowAskOf`. */
export interface WindowAskOptions {
  /** The app's tier, over the defaults: the store's own (`StoreOptions.limits`) where none is handed. */
  readonly limits?: AppLimitsTier;
  /** Milliseconds now, for `windowOpensPerSecond`; `performance.now` by default. */
  readonly now?: () => number;
  /** Told what a socket's listener threw: never thrown into the change being told, so no other socket misses it. `console.error` by default. */
  readonly onError?: (error: unknown) => void;
  /**
   * The secret cursors are sealed with, at least 32 characters, kept by the
   * host and never sent to a page. A cursor sealed under it is good on any
   * door the host opens with the same key and `cursorScope`, after a
   * restart too. Where none is handed, the door draws its own, and its
   * cursors are good on it alone.
   */
  readonly cursorKey?: string;
  /**
   * The app's store the cursors are sealed for, as the host names it: one
   * name a store, never two apps' (the app's id where the host keeps one
   * store an app). Asked for with `cursorKey`: a cursor names a place in
   * one app's records, and one sealed for another app's store is refused,
   * whatever key sealed it.
   */
  readonly cursorScope?: string;
}

/** The window limits a door holds to. */
export type WindowLimits = Pick<AppLimits, "windowsPerSocket" | "windowsPerSeat" | "windowsPerApp" | "windowsForVisitors" | "windowOpensPerSecond" | "windowPage" | "recordNeighbors" | "asksPerSecond">;

/** The door over a store: a socket for each seat a host signs in, and how many windows are open across them. */
export interface WindowAsk {
  /** A socket for the seat its host signed in. The seat is held as handed, for the socket's life: no ask names another. */
  connect(seat: Principal, options?: WindowConnectOptions): WindowSocket;
  /** The limits its windows are held to. */
  readonly limits: WindowLimits;
  /** How many windows sockets hold open, every socket's together. */
  readonly windows: number;
  /** How many windows it holds open on the store: windows asked alike by one seat are one. */
  readonly storeWindows: number;
  /** Stops hearing the store and closes every window; a socket connected after is refused. */
  close(): void;
}

const count = (n: number): string => n.toLocaleString("en-US");

const INVALID = "This is not a list a window can open: it names a kind, how many records a page holds, and where the last page ended.";
const INVALID_CATCH_UP = "This is not what a window held: it names the seq it was held as of and the ids it drew, no more of them than its page holds.";
const INVALID_KIND = "This is not a kind a count can be asked of.";
const INVALID_RECORD = "This is not a record window: it names a record by its id, and how many of each relation's links it holds.";

/** The most acts one ask of what may be done, or one gesture previewed, may name. */
const MOST_ASKED = 64;
/** How many acts asked of, or previewed, one token of `asksPerSecond` pays for. */
const ASKED_A_TOKEN = 8;
/** The most characters an act's arguments may take as JSON, in an ask or a preview. */
const MOST_ARGS = 64 * 1024;

const INVALID_MAY = `This is not an ask of what may be done: it names at most ${MOST_ASKED} acts, each by its name, with the record it is on and the arguments known so far.`;
const INVALID_PREVIEW = `This is not a gesture a preview can be asked of: it names at most ${MOST_ASKED} acts, each by its name, with its arguments.`;

/** The most characters of a kind's name, or a held id, an ask may carry. */
const MOST_NAME = 256;
/** The most records one read of a kind a host shows a seat whole judges: past it, the page ends and its count is "at least". */
const HELD_BUDGET = 2_000;
/** The most rounds the held windows are told within one change, where their listeners keep changing them. */
const MOST_ROUNDS = 16;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
const isName = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= MOST_NAME;

/** How an ask is narrowed and put in order, held to the kind for the seat (`judgeKindAsk`), or the sentence it is refused in. */
type Narrowing = { readonly where?: readonly WhereTerm[]; readonly order?: readonly OrderTerm[] } | { readonly says: string };

/**
 * An ask read from what a page sent: the kind, the page size held to
 * `windowPage`, how it is narrowed and put in order as the seat reads the
 * kind's declaration (`narrowing`), and a cursor sealed for that ask alone.
 * Each field is read once and nothing else of it is read, so no field it
 * carries reaches the store.
 */
function askOf(
  raw: unknown,
  page: number,
  narrowing: (kind: string, raw: Readonly<Record<string, unknown>>) => Narrowing | undefined,
  opened: (kind: string, arrangement: SeatPageAsk["arrangement"], narrowed: Pick<SeatPageAsk, "where" | "order">, cursor: unknown) => CursorPosition | undefined,
): { readonly ask: SeatPageAsk; readonly cut: boolean } | { readonly says: string } | undefined {
  if (!isRecord(raw)) return undefined;
  const kind = raw["kind"];
  const limit = raw["limit"];
  const after = raw["after"];
  const arrangement = raw["arrangement"];
  if (!isName(kind)) return undefined;
  if (typeof limit !== "number" || !Number.isFinite(limit) || limit < 0) return undefined;
  // The order and groups the app declares, or rank order: a page names no sort or group of its own.
  if (arrangement !== undefined && arrangement !== "declared") return undefined;
  const narrowed = narrowing(kind, raw);
  if (!narrowed) return undefined;
  if ("says" in narrowed) return narrowed;
  // A list in its declared arrangement is arranged as its app declares it, never narrowed or put in another order.
  if (arrangement !== undefined && (narrowed.where || narrowed.order)) return undefined;
  const ask: { kind: string; limit: number; after?: Cursor; arrangement?: "declared"; where?: readonly WhereTerm[]; order?: readonly OrderTerm[] } = { kind, limit: Math.min(Math.floor(limit), page), ...(arrangement ? { arrangement } : {}), ...narrowed };
  let cut = false;
  if (after !== undefined) {
    // Only a cursor the host sealed for this seat and this very ask is one: anything else is refused as a malformed ask is.
    const position = opened(kind, ask.arrangement, narrowed, after);
    if (!position) return undefined;
    const cursor = rawCursor(position);
    try {
      cursorKey(cursor, layout.K.ofKind(kind));
    } catch {
      return undefined;
    }
    ask.after = cursor;
    cut = position.cut;
  }
  return { ask, cut };
}

/** The most characters `where` and `order` may take together, as JSON. */
const MOST_NARROWING = 16 * 1024;
/** The most fields a list is put in order by. */
const MOST_ORDER_TERMS = 8;
/** The most records a list's relation terms name together: each reads its links under a budget of its own. */
const MOST_RELATION_IDS = 16;

const isWhereValue = (value: unknown): value is WhereValue => typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value));

/**
 * How a list of a kind the seat reads nothing of is narrowed and put in
 * order, read from its shape alone, as its declaration is never judged:
 * each key a field, each order a field. A kind the seat sees none of and
 * one the app does not declare are answered alike.
 */
function shapedNarrowing(where: unknown, order: unknown): { readonly where?: readonly WhereTerm[]; readonly order?: readonly OrderTerm[] } {
  const terms: WhereTerm[] = [];
  if (isRecord(where))
    for (const [field, wanted] of Object.entries(where)) {
      const values = Array.isArray(wanted) ? [...(wanted as unknown[])] : [wanted];
      if (values.length === 0 || values.length > 200 || !values.every(isWhereValue)) continue;
      terms.push({ field, values: values as WhereValue[] });
    }
  const named = typeof order === "string" ? [order] : Array.isArray(order) ? [...(order as unknown[])] : [];
  const orders = named.flatMap((one): OrderTerm[] => (typeof one === "string" && one.length > 0 ? [{ field: one.startsWith("-") ? one.slice(1) : one, down: one.startsWith("-") }] : []));
  return canonical(terms, orders);
}

/** Terms as a window keeps them: each key once, in the order of its name, its values each once in one order, so asks alike are one ask; the order as asked. */
function canonical(where: readonly WhereTerm[], order: readonly OrderTerm[]): { readonly where?: readonly WhereTerm[]; readonly order?: readonly OrderTerm[] } {
  const byValue = (a: WhereValue, b: WhereValue): number => {
    const x = JSON.stringify(a);
    const y = JSON.stringify(b);
    return x < y ? -1 : x > y ? 1 : 0;
  };
  const values = <V extends WhereValue>(one: readonly V[]): V[] => [...new Map(one.map((value) => [JSON.stringify(value), value])).values()].sort(byValue);
  const terms = where
    .map((term): WhereTerm => ("field" in term ? { field: term.field, values: values(term.values) } : { relation: term.relation, direction: term.direction, values: values(term.values) }))
    .sort((a, b) => {
      const x = "field" in a ? a.field : a.relation;
      const y = "field" in b ? b.field : b.relation;
      return x < y ? -1 : x > y ? 1 : 0;
    });
  // A field ordered by again never changes the order: each once, where it first is.
  const orders = order.filter((term, at) => order.findIndex((one) => one.field === term.field) === at).map((term) => ({ field: term.field, down: term.down }));
  return { ...(terms.length > 0 ? { where: terms } : {}), ...(orders.length > 0 ? { order: orders } : {}) };
}

/** What narrows an ask and puts it in order, as text: what its cursors are sealed for and its windows are shared by. */
const narrowingKey = (ask: Pick<SeatPageAsk, "where" | "order">): string => (ask.where === undefined && ask.order === undefined ? "" : JSON.stringify([ask.where ?? [], ask.order ?? []]));

/** Whether a list's cursor names a place rather than a record: one arranged as its app declares it, or put in an order of its own. */
const placed = (ask: SeatPageAsk): boolean => ask.arrangement !== undefined || ask.order !== undefined;

/** A record window's ask read from what a page sent: the id, and its neighbors held to `recordNeighbors`; nothing else of it is read. */
function recordAskOf(raw: unknown, most: number): RecordWindowAsk | undefined {
  if (!isRecord(raw)) return undefined;
  const id = raw["id"];
  const neighbors = raw["neighbors"];
  if (!isName(id)) return undefined;
  if (typeof neighbors !== "number" || !Number.isFinite(neighbors) || neighbors < 0) return undefined;
  return { id, neighbors: Math.min(Math.floor(neighbors), most) };
}

/** What a window held, read from what a page sent: as of a seq, the ids it drew, no more than its page holds. */
function sinceOf(raw: unknown, limit: number): { readonly from: number; readonly held: readonly string[] } | undefined {
  if (!isRecord(raw)) return undefined;
  const from = raw["from"];
  const held = raw["held"];
  if (!isCount(from) || !Array.isArray(held) || held.length > limit) return undefined;
  const ids = [...(held as unknown[])];
  if (ids.length > limit || !ids.every(isName)) return undefined;
  return { from, held: ids as string[] };
}

/** A refusal's sentence as a page is told it: one over the app's limits in words that say no total (`OVER_THE_APPS_LIMITS`). */
const saidToPage = (error: unknown): string => refusalOf(error).sentence;

/** An answer of what may be done as a page is told it: one refused over the app's limits in words that say no total. */
const answerToPage = (answer: MayRunAnswer): MayRunAnswer => (answer.answer === "refused" && answer.reason === "limit" && answer.message !== LARGER_THAN_ONE_CHANGE ? { ...answer, message: OVER_THE_APPS_LIMITS } : answer);

/** An act's arguments as plain data, read once: a JSON object within `MOST_ARGS`, or undefined where they are not one. */
function argsOf(raw: unknown): Record<string, unknown> | undefined {
  if (!isRecord(raw)) return undefined;
  try {
    const text = JSON.stringify(raw);
    if (text === undefined || text.length > MOST_ARGS) return undefined;
    const args: unknown = JSON.parse(text);
    return isRecord(args) ? (args as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** Asks of what may be done, read from what a page sent: each act's name, the record it is on and its arguments, nothing else of them. */
/** The most characters of the words a find is asked. */
const MOST_WORDS = 500;
/** The most kinds, or records the person is on, a find names. */
const MOST_FIND_NAMES = 64;
/** What one find, and one page of history, spends of a socket's asks: each reads as many asks would. */
const FIND_COST = 4 * ASKED_A_TOKEN;
const HISTORY_COST = 2 * ASKED_A_TOKEN;
/** How many changes back from the head a page of history may begin for each ask more it spends. */
const HISTORY_DEPTH_A_TOKEN = 1_000;
const INVALID_FIND = `This is not something a find can be asked: words, of at most ${MOST_WORDS} characters, and at most ${MOST_FIND_NAMES} kinds and records named.`;
const INVALID_HISTORY = "This is not a page of history that can be asked for: where it ends, as a change's place in the log, and how many changes it holds.";

/** A find read from what a page sent, field by field: nothing else of it reaches the store. */
function findAskOf(raw: unknown, page: number): { readonly words: string; readonly options: PortFindAsk } | undefined {
  if (!isRecord(raw)) return undefined;
  const words = raw["words"];
  if (typeof words !== "string" || words.length > MOST_WORDS) return undefined;
  const names = (value: unknown): readonly string[] | undefined | false => {
    if (value === undefined) return undefined;
    if (!Array.isArray(value) || value.length > MOST_FIND_NAMES || !value.every(isName)) return false;
    return [...(value as string[])];
  };
  const kinds = names(raw["kinds"]);
  const from = names(raw["from"]);
  if (kinds === false || from === false) return undefined;
  const limit = raw["limit"];
  if (limit !== undefined && (!isCount(limit) || limit < 1)) return undefined;
  const inKind = raw["inKind"];
  if (inKind !== undefined && !isName(inKind)) return undefined;
  const archived = raw["archived"];
  if (archived !== undefined && archived !== true && archived !== false && archived !== "all") return undefined;
  const near = raw["near"];
  if (near !== undefined && typeof near !== "boolean") return undefined;
  return {
    words,
    options: {
      limit: Math.min(limit ?? 20, page),
      ...(kinds ? { kinds } : {}),
      ...(from ? { from } : {}),
      ...(inKind !== undefined ? { inKind } : {}),
      ...(archived !== undefined ? { archived } : {}),
      ...(near !== undefined ? { near } : {}),
    },
  };
}

/** A page of history read from what a page sent. */
function historyAskOf(raw: unknown): PortHistoryAsk | undefined {
  if (raw === undefined) return {};
  if (!isRecord(raw)) return undefined;
  const before = raw["before"];
  const from = raw["from"];
  const limit = raw["limit"];
  if (before !== undefined && !isCount(before)) return undefined;
  if (from !== undefined && !isCount(from)) return undefined;
  if (limit !== undefined && (!isCount(limit) || limit < 1)) return undefined;
  return { ...(before !== undefined ? { before } : {}), ...(from !== undefined ? { from } : {}), ...(limit !== undefined ? { limit } : {}) };
}

function mayAsksOf(raw: unknown): readonly MayRunAsk[] | undefined {
  if (!isRecord(raw) || !Array.isArray(raw["asks"])) return undefined;
  const given = [...(raw["asks"] as unknown[])];
  if (given.length > MOST_ASKED) return undefined;
  const asks: MayRunAsk[] = [];
  for (const one of given) {
    if (!isRecord(one) || !isName(one["act"])) return undefined;
    const record = one["record"];
    if (record !== undefined && !isName(record)) return undefined;
    const args = one["args"] === undefined ? undefined : argsOf(one["args"]);
    if (one["args"] !== undefined && !args) return undefined;
    asks.push({ act: one["act"], ...(record !== undefined ? { record } : {}), ...(args ? { args } : {}) });
  }
  return asks;
}

/** A gesture to preview, read from what a page sent: each act's name and arguments, nothing else of them. */
function previewCallsOf(raw: unknown): readonly PortAct[] | undefined {
  if (!isRecord(raw) || !Array.isArray(raw["calls"])) return undefined;
  const given = [...(raw["calls"] as unknown[])];
  if (given.length > MOST_ASKED) return undefined;
  const calls: PortAct[] = [];
  for (const one of given) {
    if (!isRecord(one) || !isName(one["name"])) return undefined;
    const args = argsOf(one["args"]);
    if (!args) return undefined;
    calls.push({ name: one["name"], args });
  }
  return calls;
}

/** The id a cursor ends on, within a kind: undefined where it is not a cursor of the kind. */
function cursorId(cursor: Cursor, kind: string): string | undefined {
  try {
    const tuple = decodeKey(cursorKey(cursor, layout.K.ofKind(kind)));
    return tuple.length === 4 && tuple[1] === kind && typeof tuple[3] === "string" ? tuple[3] : undefined;
  } catch {
    return undefined;
  }
}

const endsOn = (cursor: Cursor, kind: string, id: string | undefined): boolean => id !== undefined && cursorId(cursor, kind) === id;

const countSaid = (count: Count): Count => ({ count: count.count, exact: count.exact, asOf: count.asOf });

/** A record window's links as a socket is told them: each count as of what the socket was told, never the app's seq. */
const linksSaid = (links: readonly RecordLinks[], asOf: number): RecordLinks[] => links.map((one) => ({ relation: one.relation, direction: one.direction, ids: one.ids, count: { count: one.count.count, exact: one.count.exact, asOf } }));

/** A page as the door holds it, before a socket is handed it: the store's cursor and seq, which only the socket's sealed cursor and own count leave. */
interface PageRead {
  readonly items: readonly AnyGraphNode[];
  /** Where it ended, as the store says it, and whether there because the read stopped under its budget. */
  readonly cursor?: CursorPosition;
  readonly count: Count;
  readonly asOf: number;
  readonly partly?: true;
  readonly groups?: readonly SeatPageGroup[];
  readonly unsorted?: true;
  readonly ungrouped?: true;
  readonly lost?: true;
}

/** The most bytes of a key a cursor seals: what one block of its padding holds (`window-cursor.ts`), so every cursor is one length. */
const MOST_SEALED_KEY = 636;

/**
 * Where a page ended, as a cursor seals it: the key whole where one block
 * holds it; otherwise the record's rank with no id, as bytes, which sorts
 * after every id at that rank and before the next rank's, its rank being
 * its alone: the next page reads on past that record, as from its own key,
 * whatever its id holds.
 */
function fitted(cursor: Cursor, kind: string, cut: boolean): CursorPosition {
  let tuple: ReturnType<typeof decodeKey>;
  try {
    const key = cursorKey(cursor, layout.K.ofKind(kind));
    if (key.length <= MOST_SEALED_KEY) return { after: cursor.after, cut };
    tuple = decodeKey(key);
  } catch {
    return { after: cursor.after, cut };
  }
  if (tuple.length !== 4 || typeof tuple[3] !== "string") return { after: cursor.after, cut };
  return { after: cursorAfter(encodeKey([tuple[0]!, tuple[1]!, tuple[2]!, new Uint8Array(0)]), 0).after, cut: true };
}

/** Where a held list's entry a cursor ends on stands, by its key whole or as a cursor fits it (`fitted`); -1 where none. */
function heldAt(entries: readonly { readonly after: string }[], kind: string, after: string): number {
  const at = entries.findIndex((entry) => entry.after === after);
  return at >= 0 ? at : entries.findIndex((entry) => entry.after.length > after.length && fitted({ after: entry.after, asOf: 0 }, kind, false).after === after);
}

/** A page as a window says it: never which index led, nor whether records the seat may not see changed. */
function pageSaid(page: Pick<SeatPage, "kind" | "items" | "cursor" | "count" | "asOf" | "partly" | "arranged" | "ordered" | "groups" | "unsorted" | "ungrouped" | "lost">): PageRead {
  // A cursor ending elsewhere than on the page's last record ends where the read stopped under its budget; an arranged list's names a place on it, whole.
  const cursor = page.cursor ? (page.arranged || page.ordered ? { after: page.cursor.after, cut: false } : fitted(page.cursor, page.kind, !endsOn(page.cursor, page.kind, page.items.at(-1)?.id))) : undefined;
  return {
    items: page.items,
    ...(cursor ? { cursor } : {}),
    count: countSaid(page.count),
    asOf: page.asOf,
    ...(page.partly ? { partly: true as const } : {}),
    ...(page.groups ? { groups: page.groups } : {}),
    ...(page.unsorted ? { unsorted: true as const } : {}),
    ...(page.ungrouped ? { ungrouped: true as const } : {}),
    ...(page.lost ? { lost: true as const } : {}),
  };
}

/** The raw cursor a sealed one is handed to the store as: its seq is never read by a window, so every cursor at one place is one. */
const rawCursor = (position: CursorPosition): Cursor => ({ after: position.after, asOf: 0 });

const refused = (reason: WindowRefusalReason, words: string): WindowRefused => ({ ok: false, reason, words });

interface Socket {
  readonly seat: Principal;
  /** What its windows count against: the seat's, or the socket's own where the seat is the one every signed-out visitor shares. */
  readonly seatKey: string;
  readonly visitor: boolean;
  /** The kinds its host shows it whole (`heldKinds`). */
  readonly heldKinds: ReadonlySet<string>;
  /** This socket's windows by id, each the shared window it is told from. */
  readonly windows: Map<string, Shared | RecordShared>;
  readonly listeners: Set<(told: WindowTold) => void>;
  readonly recordListeners: Set<(told: RecordWindowTold) => void>;
  /** Which socket of the door it is, for what its windows are told under. */
  readonly serial: number;
  /** Its windows' ids, counted on this socket alone: no id says how many windows other sockets opened. */
  next: number;
  /** How many changes it was told: what every answer and change it is told says it is as of. */
  seq: number;
  tokens: number;
  filled: number;
  /** Its asks of what may be done and what a gesture would do, a bucket apart from its windows'. */
  readonly asks: Bucket;
  ended: boolean;
}

/**
 * ONE WINDOW ON THE STORE, shared by every socket's window a seat asked
 * alike: told once a change, and each told. Where the kind is one a host
 * shows the seat whole, there is no window on the store: after every change
 * the kind is read again for the seat, once for all its windows of it, and
 * each told against what it was last shown.
 */
interface Shared {
  readonly key: string;
  /** The store's window, where the seat's own sight shows it the kind. */
  readonly opened?: PortWindow;
  readonly seat: Principal;
  readonly ask: SeatPageAsk;
  readonly visitor: boolean;
  /** The sockets' windows told from it, by socket and window id. */
  readonly told: Map<string, { readonly socket: Socket; readonly window: string }>;
  /** The count last told. */
  said: string;
  /** Where a host shows the seat the kind whole: what it was last shown, and each record as JSON by id. */
  shown?: { page: PageRead; readonly json: Map<string, string>; stale?: boolean; instant: number | undefined };
}

/** ONE RECORD WINDOW ON THE STORE, shared by every socket's record window a seat asked alike. */
interface RecordShared {
  readonly key: string;
  readonly record: PortRecordWindow;
  readonly visitor: boolean;
  readonly told: Map<string, { readonly socket: Socket; readonly window: string }>;
}

const toldKey = (socket: Socket, window: string): string => `${socket.serial}:${window}`;

/** A kind a host shows a seat whole, read once a change: each record it is served, in rank order, with the cursor that ends on it. */
interface HeldList {
  readonly entries: readonly { readonly node: AnyGraphNode; readonly key: Key; readonly after: string }[];
  /** More records of the kind lie past the budget, unread. */
  readonly cut: boolean;
  /** The sight clock's instant it was read at: once the clock moves it is read again. */
  readonly instant: number | undefined;
  /** The seq it was read at: what a page of it says it is as of. */
  readonly asOf: number;
}

/** A seat as its windows are counted: who it is, not whatever else its host put in it. */
const whoOf = (seat: Principal): string => JSON.stringify([seat.kind, seat.id ?? null, seat.onBehalfOf?.kind ?? null, seat.onBehalfOf?.id ?? null]);

const monotonic = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now());

const stateOf = (ask: SeatPageAsk): string => JSON.stringify([ask.kind, ask.limit, ask.after?.after ?? null, ask.after?.asOf ?? null, ask.arrangement ?? null, narrowingKey(ask)]);

/** A group as a window compares it, as `countKey` a count: never the seq its count was read at. */
const groupsKey = (groups: readonly SeatPageGroup[] | undefined, order: readonly string[] | undefined): string =>
  groups === undefined && order === undefined ? "" : JSON.stringify([order ?? null, (groups ?? []).map((group) => [group.value, group.label, group.count.count, group.count.exact, group.closed, group.shut, group.onPage])]);

/** A group as a socket is told it: its count as of what the socket was told. */
const groupsSaid = (groups: readonly SeatPageGroup[], asOf: number): SeatPageGroup[] => groups.map((group) => ({ value: group.value, label: group.label, count: { count: group.count.count, exact: group.count.exact, asOf }, closed: group.closed, shut: group.shut, onPage: group.onPage }));

/** A count as a window compares it: how many and whether exact, never the seq it was read at, which moves with every change anywhere. */
const countKey = (count: Count): string => `${count.count}:${count.exact}`;

const jsonOf = (page: PageRead): Map<string, string> => new Map(page.items.map((node) => [node.id, JSON.stringify(node)]));

/** How many asks a second one person may make across all their sockets, as many sockets' worth as this. */
const SEAT_SOCKETS_OF_ASKS = 3;

interface Bucket {
  tokens: number;
  filled: number;
}

/**
 * THE DOOR OVER A STORE SERVED THROUGH ITS PORT: every window, page and
 * catch-up a page asks for, for the seat its host signed the socket in as,
 * held to the app's limits. It hears the store's windows once and tells
 * each socket its own.
 */
export function windowAskOf<S extends AnySchema>(store: PortStore<S>, options: WindowAskOptions = {}): WindowAsk {
  const windows = portWindows(store);
  const tier = options.limits ? limitsOf(options.limits) : store.limitsHeld;
  const limits: WindowLimits = {
    windowsPerSocket: tier.windowsPerSocket,
    windowsPerSeat: tier.windowsPerSeat,
    windowsPerApp: tier.windowsPerApp,
    windowsForVisitors: Math.min(tier.windowsForVisitors, tier.windowsPerApp),
    windowOpensPerSecond: tier.windowOpensPerSecond,
    windowPage: Math.min(tier.windowPage, HOST_WINDOW_MOST),
    recordNeighbors: Math.min(tier.recordNeighbors, HOST_WINDOW_MOST),
    asksPerSecond: tier.asksPerSecond,
  };
  const now = options.now ?? monotonic;
  if (options.cursorKey !== undefined && (typeof options.cursorScope !== "string" || options.cursorScope.length === 0)) throw new TypeError("A cursor key is handed with the store it seals for (`cursorScope`): a cursor names a place in one app's records.");
  const seal = cursorSeal(options.cursorKey ?? freshCursorKey());
  // Where the door drew its own key, its cursors are its own already.
  const scope = options.cursorKey !== undefined ? options.cursorScope! : "";
  const onError = options.onError ?? ((error: unknown) => console.error(error));
  const reported = (error: unknown): void => {
    try {
      onError(error);
    } catch {
      // A host's own report that throws stops nothing either.
    }
  };
  /** Each window on the store a seat holds, by the key it is counted under, and how many of its sockets' windows hold it. */
  const states = new Map<string, Map<string, number>>();
  /** Each person's asks a second, across their sockets, and how many sockets they hold: kept past their last socket until it has filled again, so a page that connects again starts no fuller. */
  const seatBuckets = new Map<string, Bucket & { sockets: number; readonly asks: Bucket }>();
  /** Every signed-out visitor's asks a second together: as many sockets' worth as their windows are (`windowsForVisitors`). */
  const visitorRate = limits.windowOpensPerSecond * Math.max(1, Math.ceil(limits.windowsForVisitors / Math.max(1, limits.windowsPerSocket)));
  const visitorsBucket: Bucket = { tokens: visitorRate, filled: now() };
  const visitorAskRate = limits.asksPerSecond * Math.max(1, Math.ceil(limits.windowsForVisitors / Math.max(1, limits.windowsPerSocket)));
  const visitorsAsks: Bucket = { tokens: visitorAskRate, filled: now() };
  /** A person's bucket no socket holds that has filled again is let go. */
  const sweepBuckets = (at: number): void => {
    if (seatBuckets.size < 1_000) return;
    const rate = limits.windowOpensPerSecond * SEAT_SOCKETS_OF_ASKS;
    for (const [key, bucket] of seatBuckets) {
      if (bucket.sockets > 0) continue;
      fill(bucket, rate, at);
      fill(bucket.asks, limits.asksPerSecond * SEAT_SOCKETS_OF_ASKS, at);
      if (bucket.tokens >= rate && bucket.asks.tokens >= limits.asksPerSecond * SEAT_SOCKETS_OF_ASKS) seatBuckets.delete(key);
    }
  };
  /** The windows on the store, by seat and ask, and by the store's window id. */
  const shared = new Map<string, Shared>();
  const byStore = new Map<string, Shared>();
  /** The record windows on the store, by seat and ask, and by the store's window id. */
  const recordShared = new Map<string, RecordShared>();
  const recordByStore = new Map<string, RecordShared>();
  let visitorWindows = 0;
  let windowsOpen = 0;
  let closed = false;
  /** Whether an ask's cursor ends on a record the seat is shown now, at the key it is kept at: a cursor a page made up, or one ending on a record it may not see, is refused as one that is not a cursor. */
  const endsOnShown = (seat: Principal, ask: SeatPageAsk): boolean => {
    const id = ask.after && cursorId(ask.after, ask.kind);
    if (!id) return false;
    const node = store.shownTo(seat, id);
    const record = node && store.recordOf(id);
    return !!record && node!.kind === ask.kind && cursorAfter(layout.K.entry(ask.kind, record.rank, id), 0).after === ask.after!.after;
  };

  /** What a kind a host shows a seat whole held as of the last change, by seat and kind: read once a change for every window and ask. */
  const heldLists = new Map<string, HeldList>();
  /** The sight clock's instant one pass over the held windows, or one ask, reads at: read once, so a clock that moves every call reads a kind once for them all. */
  let fixed: { readonly instant: number | undefined } | undefined;
  const atOneInstant = <T>(read: () => T): T => {
    if (fixed) return read();
    fixed = { instant: store.sightInstant };
    try {
      return read();
    } finally {
      fixed = undefined;
    }
  };

  /**
   * A KIND A HOST SHOWS THE SEAT WHOLE, as the seat is served it: every
   * record of it in rank order, each served or passed over, under the
   * budget. Read once a change for a seat and kind.
   */
  const heldList = (seat: Principal, kind: string): HeldList => {
    const asked = JSON.stringify([seatKeyOf(seat), kind]);
    const instant = fixed ? fixed.instant : store.sightInstant;
    const kept = heldLists.get(asked);
    if (kept && kept.instant === instant && kept.asOf === store.head) return kept;
    const asOf = store.head;
    let list: HeldList = { entries: [], cut: false, instant, asOf };
    if (store.isUnsighted(kind)) {
      const ids: string[] = [];
      let cut = false;
      let after: Cursor | undefined;
      reading: for (;;) {
        const page = store.scanKind(kind, { reason: "held-kind read", limit: 256, ...(after ? { after } : {}) });
        for (const id of page.items) {
          if (ids.length >= HELD_BUDGET) {
            cut = true;
            break reading;
          }
          ids.push(id);
        }
        if (!page.cursor) break;
        after = page.cursor;
      }
      const entries: { node: AnyGraphNode; key: Key; after: string }[] = [];
      for (const record of store.load(ids)) {
        const node = record && store.served(seat, record.node, record.wrote);
        if (!record || !node) continue;
        const key = layout.K.entry(kind, record.rank, record.node.id);
        entries.push({ node, key, after: cursorAfter(key, 0).after });
      }
      list = { entries, cut, instant, asOf };
    }
    heldLists.set(asked, list);
    return list;
  };

  /**
   * A page of a kind a host shows the seat whole: the records it is served
   * past `after`, which must end on one of them (`exact`), or, read again
   * for an open window, past where it ended. The cursor is the last served
   * record's; the count every record it is served.
   */
  const heldPage = (seat: Principal, ask: SeatPageAsk, exact: boolean): PageRead | undefined => {
    if (ask.where !== undefined || ask.order !== undefined) return heldNarrowed(seat, ask, exact);
    const { entries, cut, asOf } = heldList(seat, ask.kind);
    let start = 0;
    if (ask.after) {
      const after = ask.after.after;
      if (exact) {
        // A record whose key one block of a cursor does not hold is named by its key shortened (`fitted`).
        const at = heldAt(entries, ask.kind, after);
        // A cursor a page made up, or one ending on a record the seat is not served now, is refused as one that is not a cursor at all.
        if (at < 0) return undefined;
        start = at + 1;
      } else {
        const key = cursorKey(ask.after, layout.K.ofKind(ask.kind));
        while (start < entries.length && compareKeys(entries[start]!.key, key) <= 0) start++;
      }
    }
    const items = entries.slice(start, start + ask.limit).map((entry) => entry.node);
    const more = start + ask.limit < entries.length;
    const ends = items.length > 0 ? entries[start + items.length - 1]!.after : ask.after?.after;
    return {
      items,
      ...(more && ends !== undefined ? { cursor: fitted({ after: ends, asOf: 0 }, ask.kind, false) } : {}),
      count: { count: entries.length, exact: !cut, asOf },
      asOf,
      ...(cut && !more ? { partly: true as const } : {}),
    };
  };

  /**
   * A page of a kind a host shows the seat whole, narrowed and put in
   * order (`narrowedPage`) from every record of it the seat is served. In
   * rank order a cursor must end on one of them (`exact`), as `heldPage`
   * holds it; in an order of its own it names a place in that order.
   */
  const heldNarrowed = (seat: Principal, ask: SeatPageAsk, exact: boolean): PageRead | undefined => {
    const { entries, cut, asOf } = heldList(seat, ask.kind);
    let after: Key | undefined;
    if (ask.after) {
      if (!placed(ask) && exact) {
        const at = heldAt(entries, ask.kind, ask.after.after);
        if (at < 0) return undefined;
        after = entries[at]!.key;
      } else
        try {
          after = cursorKey(ask.after, layout.K.ofKind(ask.kind));
        } catch {
          return undefined;
        }
    }
    const linked = linkedOf(store, seat, ask.where ?? []);
    const page = narrowedPage(entries, { where: ask.where ?? [], order: ask.order ?? [], limit: ask.limit, ...(after ? { after } : {}) }, linked.of);
    const whole = !cut && !linked.cut;
    return {
      items: page.items.map((entry) => entry.node),
      ...(page.cursor ? { cursor: placed(ask) ? { after: cursorAfter(page.cursor, 0).after, cut: false } : fitted({ after: cursorAfter(page.cursor, 0).after, asOf: 0 }, ask.kind, false) } : {}),
      count: { count: page.count, exact: whole, asOf },
      asOf,
      ...(!whole && !page.cursor ? { partly: true as const } : {}),
      ...(page.lost ? { lost: true as const } : {}),
    };
  };

  /** Each socket's window on a shared one told; a listener that throws is told to `onError`, never to the change. */
  const tell = (one: Shared, update: Omit<WindowTold, "window">): void => {
    for (const [key, { socket, window }] of [...one.told]) {
      if (socket.ended) continue;
      const asOf = ++socket.seq;
      const told: WindowTold = { window, ...update, asOf, count: { ...update.count, asOf }, ...(update.groups ? { groups: groupsSaid(update.groups, asOf) } : {}) };
      for (const listener of [...socket.listeners]) {
        // A window its socket closed while others were told is told nothing more.
        if (!one.told.has(key)) break;
        try {
          listener(told);
        } catch (error) {
          reported(error);
        }
      }
    }
  };

  /** Each socket's record window on a shared one told, as `tell` tells a list window. */
  const tellRecord = (one: RecordShared, update: RecordWindowUpdate): void => {
    for (const [key, { socket, window }] of [...one.told]) {
      if (socket.ended) continue;
      const asOf = ++socket.seq;
      const told: RecordWindowTold = { window, asOf, entered: update.entered, changed: update.changed, left: update.left, links: linksSaid(update.links, asOf), count: { ...countSaid(update.count), asOf }, ...(update.partly ? { partly: true as const } : {}) };
      for (const listener of [...socket.recordListeners]) {
        if (!one.told.has(key)) break;
        try {
          listener(told);
        } catch (error) {
          reported(error);
        }
      }
    }
  };

  const stopRecords = windows.onRecordWindow((update: RecordWindowUpdate) => {
    const one = recordByStore.get(update.window);
    if (one) tellRecord(one, update);
  });

  const stopWindows = windows.onWindow((update: WindowUpdate) => {
    const one = byStore.get(update.window);
    if (!one) return;
    const count = countSaid(update.count);
    const said = countKey(count) + groupsKey(update.groups, update.order);
    // A change that moved nothing the seat is served tells it nothing: no window hears that records it may not see changed.
    if (update.entered.length === 0 && update.changed.length === 0 && update.left.length === 0 && said === one.said) return;
    one.said = said;
    tell(one, { asOf: update.asOf, entered: update.entered, changed: update.changed, left: update.left, count, ...(update.order ? { order: update.order } : {}), ...(update.groups ? { groups: update.groups } : {}), ...(update.lost ? { lost: true as const } : {}) });
  });

  // After every change, and every move of the sight clock: each kind a host shows a seat whole is read again for that seat, once, and each of its windows told what moved.
  // A change a listener makes while the held windows are told is told once this pass is done, so every socket hears the changes in the order they were made.
  let passing = false;
  let again = false;
  const stopMatched = windows.onMatched(() => {
    if (passing) {
      // What the pass read is as of before this change: read again from here, and the change told once the pass is done.
      again = true;
      heldLists.clear();
      return;
    }
    if (![...shared.values()].some((one) => one.shown)) {
      heldLists.clear();
      return;
    }
    heldLists.clear();
    drain(pass);
  });


  /**
   * Reads the held windows (`first`, then every one again while a listener
   * told keeps changing them), a change a listener makes meanwhile told
   * once the read in progress is done, so every socket hears changes in the
   * order they were made. A listener that changes the kind on every change
   * it hears is told so many rounds, and the rest is told to `onError`: no
   * change it makes holds the host.
   */
  const drain = (first: () => void): void => {
    passing = true;
    try {
      for (let round = 0; ; round++) {
        again = false;
        if (round > 0) heldLists.clear();
        try {
          atOneInstant(round === 0 ? first : pass);
        } catch (error) {
          for (const one of shared.values()) if (one.shown) one.shown.stale = true;
          reported(error);
        }
        if (!again) break;
        if (round + 1 >= MOST_ROUNDS) {
          for (const one of shared.values()) if (one.shown) one.shown.stale = true;
          reported(new Error(`A listener changed what its windows show on each of ${MOST_ROUNDS} rounds; what it changed since is told with the next change.`));
          heldLists.clear();
          break;
        }
      }
    } finally {
      passing = false;
    }
  };

  const pass = (): void => {
    for (const one of [...shared.values()]) refresh(one);
  };

  /** A held window read again for its seat, and its sockets told what moved since it last showed. */
  const refresh = (one: Shared): void => {
    {
      const shown = one.shown;
      if (!shown) return;
      try {
        const page = heldPage(one.seat, one.ask, false)!;
        const json = jsonOf(page);
        const entered = page.items.filter((node) => !shown.json.has(node.id));
        const changed = page.items.filter((node) => shown.json.has(node.id) && shown.json.get(node.id) !== json.get(node.id));
        const left = [...shown.json.keys()].filter((id) => !json.has(id));
        // A list put in an order of its own is told its order, since a change may move a record within it.
        const order = placed(one.ask) ? page.items.map((node) => node.id) : undefined;
        const said = countKey(page.count) + (order ? JSON.stringify(order) : "");
        shown.page = page;
        shown.instant = heldList(one.seat, one.ask.kind).instant;
        shown.stale = false;
        shown.json.clear();
        for (const [id, text] of json) shown.json.set(id, text);
        if (entered.length === 0 && changed.length === 0 && left.length === 0 && said === one.said) return;
        one.said = said;
        tell(one, { asOf: page.asOf, entered, changed, left, count: countSaid(page.count), ...(order ? { order } : {}) });
      } catch (error) {
        shown.stale = true;
        reported(error);
      }
    }
  };

  /** Fills a bucket as far as the clock has gone past where it last stood: a clock that steps back fills nothing. */
  const fill = (bucket: Bucket, rate: number, at: number): void => {
    if (at > bucket.filled) {
      bucket.tokens = Math.min(rate, bucket.tokens + ((at - bucket.filled) * rate) / 1000);
      bucket.filled = at;
    }
  };

  /** Takes one ask from the socket's bucket and its person's, or says it asked too many this second. */
  const spend = (socket: Socket): WindowRefused | undefined => {
    const rate = limits.windowOpensPerSecond;
    const at = now();
    fill(socket, rate, at);
    const seat = socket.visitor ? visitorsBucket : seatBuckets.get(socket.seatKey);
    if (seat) fill(seat, socket.visitor ? visitorRate : rate * SEAT_SOCKETS_OF_ASKS, at);
    if (socket.tokens < 1 || (seat && seat.tokens < 1)) return refused("limit", `A page may ask for ${count(rate)} windows, pages or counts a second, and this one asked for more. Ask again in a moment.`);
    socket.tokens -= 1;
    if (seat) seat.tokens -= 1;
    return undefined;
  };

  /** Takes `cost` asks of what may be done from the socket's bucket and its person's, or says it asked too many this second. */
  const spendAsks = (socket: Socket, cost: number): WindowRefused | undefined => {
    const rate = limits.asksPerSecond;
    const at = now();
    fill(socket.asks, rate, at);
    const seat = socket.visitor ? visitorsAsks : seatBuckets.get(socket.seatKey)?.asks;
    if (seat) fill(seat, socket.visitor ? visitorAskRate : rate * SEAT_SOCKETS_OF_ASKS, at);
    if (socket.asks.tokens < cost || (seat && seat.tokens < cost)) return refused("limit", `A page may ask ${count(rate)} times a second what may be done or what a change would do, and this one asked more. Ask again in a moment.`);
    socket.asks.tokens -= cost;
    if (seat) seat.tokens -= cost;
    return undefined;
  };
  /** What an ask of `n` acts costs: one token for each `ASKED_A_TOKEN`, at least one. */
  // Never more than the bucket holds: an ask of many acts on a tier of few asks is still answered, once a second.
  const costOf = (n: number): number => Math.max(1, Math.min(Math.ceil(n / ASKED_A_TOKEN), Math.floor(limits.asksPerSecond)));

  /** Whether one more window may open for the socket, or the limit it would pass. */
  const room = (socket: Socket, key: string): WindowRefused | undefined => {
    if (socket.windows.size >= limits.windowsPerSocket) return refused("limit", `A page may hold ${count(limits.windowsPerSocket)} windows open at once, and this one holds that many. Close one to open another.`);
    const seat = states.get(socket.seatKey);
    if (!seat?.has(key) && (seat?.size ?? 0) >= limits.windowsPerSeat) return refused("limit", `One person may hold ${count(limits.windowsPerSeat)} different windows open at once, across every page they have open, and you hold that many. Close one to open another.`);
    // A window the asker's own person holds already adds none, nor one only its own seat can hold (its key is its seat's: `seatKeyOf`); any other is judged against the app's limits.
    if (seat?.has(key) || ((shared.has(key) || recordShared.has(key)) && !(socket.visitor && visitorAskerOf(socket.seat) === undefined))) return undefined;
    if (socket.visitor && visitorWindows >= limits.windowsForVisitors) return refused("limit", `People who are not signed in may hold ${count(limits.windowsForVisitors)} different windows open at once between them, and they hold that many now. Try again in a moment.`);
    if (shared.size + recordShared.size >= limits.windowsPerApp) return refused("limit", `This app may hold ${count(limits.windowsPerApp)} different windows open at once, and it holds that many now. Try again in a moment.`);
    return undefined;
  };

  /** Whether the socket reads a kind as its host shows it whole: handed for it, and a kind no sight names, declared and on. */
  // A seat bounded by another's sight sees no more than both: what its host shows it whole is not shown it.
  const holds = (socket: Socket, kind: string): boolean => socket.heldKinds.has(kind) && !isBounded(socket.seat) && store.isUnsighted(kind);

  const release = (socket: Socket, window: string): void => {
    const one = socket.windows.get(window);
    if (!one) return;
    socket.windows.delete(window);
    one.told.delete(toldKey(socket, window));
    windowsOpen--;
    const seat = states.get(socket.seatKey);
    const holding = seat?.get(one.key) ?? 0;
    if (seat && holding > 1) seat.set(one.key, holding - 1);
    else if (seat) {
      seat.delete(one.key);
      if (seat.size === 0) states.delete(socket.seatKey);
    }
    if (one.told.size === 0) {
      if ("record" in one) {
        recordShared.delete(one.key);
        recordByStore.delete(one.record.id);
        windows.closeWindow(one.record.id);
      } else {
        shared.delete(one.key);
        if (one.opened) {
          byStore.delete(one.opened.id);
          windows.closeWindow(one.opened.id);
        }
      }
      if (one.visitor) visitorWindows--;
    }
  };

  /** The kinds a socket's host shows it whole that a record window reads so: none for a seat bounded by another's sight, and only kinds no sight names. */
  const heldOf = (socket: Socket): readonly string[] => (isBounded(socket.seat) ? [] : [...socket.heldKinds].filter((kind) => store.isUnsighted(kind)).sort());

  /** Opens a record window the socket asked for, held to every limit: its id on the socket and its page as the seat is served it now. */
  const openRecordFor = (socket: Socket, ask: RecordWindowAsk): { readonly window: string; readonly one: RecordShared } | WindowRefused => {
    const heldKinds = heldOf(socket);
    const key = JSON.stringify([seatKeyOf(socket.seat), "record", heldKinds, ask.id, ask.neighbors]);
    // Over a limit, nothing is read, and nothing is brought to the present first.
    const before = room(socket, key);
    if (before) return before;
    const open = recordShared.get(key);
    // A record window open already is brought to the present before its page is handed on.
    if (open) {
      let followed: boolean;
      try {
        followed = windows.followWindow(open.record.id);
      } catch (error) {
        reported(error);
        followed = false;
      }
      if (socket.ended) return refused("invalid", "This page's connection was closed; nothing was read.");
      if (!followed) return refused("limit", "This window cannot be read just now. Try again in a moment.");
    }
    const over = room(socket, key);
    if (over) return over;
    let one = recordShared.get(key);
    if (!one) {
      const record = windows.openRecordWindow(socket.seat, ask, { heldKinds });
      one = { key, record, visitor: socket.visitor, told: new Map() };
      recordShared.set(key, one);
      recordByStore.set(record.id, one);
      if (one.visitor) visitorWindows++;
    }
    let seat = states.get(socket.seatKey);
    if (!seat) states.set(socket.seatKey, (seat = new Map()));
    seat.set(key, (seat.get(key) ?? 0) + 1);
    const window = `w${++socket.next}`;
    socket.windows.set(window, one);
    one.told.set(toldKey(socket, window), { socket, window });
    windowsOpen++;
    return { window, one };
  };

  /** Opens a window the socket asked for, held to every limit: its id on the socket and its page as the seat is served it now. */
  const openFor = (socket: Socket, ask: SeatPageAsk, cut: boolean): { readonly window: string; readonly page: PageRead } | WindowRefused => {
    const held = holds(socket, ask.kind);
    // Windows are shared by seats served alike (`seatKeyOf`): two tabs of one person, whatever else their host put in each.
    const key = JSON.stringify([seatKeyOf(socket.seat), held, stateOf(ask)]);
    // Over a limit, nothing is read, and nothing is brought to the present first.
    const before = room(socket, key);
    if (before) return before;
    // A window open already is brought to the present before its page is handed on, and only it: a judgment the clock turned since, or a change not yet told, is never handed to a new socket.
    const open = shared.get(key);
    if (open?.opened) {
      let followed: boolean;
      try {
        followed = windows.followWindow(open.opened.id);
      } catch (error) {
        reported(error);
        followed = false;
      }
      if (socket.ended) return refused("invalid", "This page's connection was closed; nothing was read.");
      if (!followed) return refused("limit", "This window cannot be read just now. Try again in a moment.");
    } else if (open?.shown && (open.shown.instant !== (fixed ? fixed.instant : store.sightInstant) || open.shown.page.asOf !== store.head)) open.shown.stale = true;
    // A held window a change was not told to is read again, and its sockets told, before anything is counted or its page handed on; one that still cannot be read is not handed on.
    const behind = shared.get(key);
    if (behind?.shown?.stale) {
      // Inside a pass, read again in place: a change a listener makes meanwhile is told once the pass is done.
      if (passing) refresh(behind);
      else drain(() => refresh(behind));
      if (socket.ended) return refused("invalid", "This page's connection was closed; nothing was read.");
      if (shared.get(key)?.shown?.stale) return refused("limit", "This window cannot be read just now. Try again in a moment.");
    }
    // A cursor ending on a record must end on one the seat is shown now; one ending where a read stopped under its budget names a place, not a record.
    // An arranged list's cursor names a place on it, sealed for it: it is taken whether or not a record stands there now.
    // A list put in an order of its own names a place in that order, as an arranged one does.
    if (!held && ask.after && !cut && !placed(ask) && !endsOnShown(socket.seat, ask)) return refused("invalid", INVALID);
    let one = shared.get(key);
    // Over a limit, nothing is read.
    const over = room(socket, key);
    if (over) return over;
    // A held kind's cursor must end on a record the seat is served now, whether or not a window of it is open.
    const shown = held && !one ? heldPage(socket.seat, ask, true) : undefined;
    if (held && !one && !shown) return refused("invalid", INVALID);
    if (held && one && ask.after && !placed(ask) && heldAt(heldList(socket.seat, ask.kind).entries, ask.kind, ask.after.after) < 0) return refused("invalid", INVALID);
    if (!one) {
      const opened = held ? undefined : windows.openWindow(socket.seat, ask);
      one = {
        key,
        ...(opened ? { opened } : {}),
        seat: socket.seat,
        ask,
        visitor: socket.visitor,
        told: new Map(),
        said: shown ? countKey(shown.count) + (placed(ask) ? JSON.stringify(shown.items.map((node) => node.id)) : "") : countKey(opened!.page.count) + (opened!.page.arranged || opened!.page.narrowed ? groupsKey(opened!.page.groups, opened!.page.items.map((node) => node.id)) : ""),
        ...(shown ? { shown: { page: shown, json: jsonOf(shown), instant: heldList(socket.seat, ask.kind).instant } } : {}),
      };
      shared.set(key, one);
      if (opened) byStore.set(opened.id, one);
      if (one.visitor) visitorWindows++;
    }
    let seat = states.get(socket.seatKey);
    if (!seat) states.set(socket.seatKey, (seat = new Map()));
    seat.set(key, (seat.get(key) ?? 0) + 1);
    const window = `w${++socket.next}`;
    socket.windows.set(window, one);
    one.told.set(toldKey(socket, window), { socket, window });
    windowsOpen++;
    return { window, page: one.shown ? one.shown.page : pageSaid(one.opened!.page) };
  };

  const sockets = Object.assign(new Set<Socket>(), { serial: 0 });

  const endSocket = (socket: Socket): void => {
    if (socket.ended) return;
    for (const window of [...socket.windows.keys()]) release(socket, window);
    socket.listeners.clear();
    socket.recordListeners.clear();
    socket.ended = true;
    sockets.delete(socket);
    const seat = seatBuckets.get(socket.seatKey);
    if (seat) seat.sockets--;
  };

  return {
    limits,
    get windows() {
      return windowsOpen;
    },
    get storeWindows() {
      return shared.size + recordShared.size;
    },
    close() {
      if (closed) return;
      closed = true;
      stopWindows();
      stopRecords();
      stopMatched();
      for (const socket of [...sockets]) endSocket(socket);
    },
    connect(seat: Principal, connected: WindowConnectOptions = {}): WindowSocket {
      if (closed) throw new Error("This door was closed; a socket connected now would be told nothing.");
      if (!isRecord(seat) || typeof seat.kind !== "string") throw new TypeError("A socket is connected as the seat its host signed it in as.");
      if (seat.kind === "system" && seat.onBehalfOf === undefined) throw new TypeError("A socket is a person's or an agent's: the system opens no window.");
      const given = isRecord(connected) ? connected.heldKinds : undefined;
      const heldKinds = Array.isArray(given) ? [...(given as unknown[])].filter((kind): kind is string => typeof kind === "string") : [];
      const visitor = isSharedSeat(seat);
      // The seat every signed-out visitor shares is counted a socket at a time: one visitor's windows are never another's.
      const serial = ++sockets.serial;
      const seatKey = visitor ? JSON.stringify(["visitor", serial]) : whoOf(seat);
      const at = now();
      const socket: Socket = { seat, seatKey, visitor, serial, next: 0, heldKinds: new Set(heldKinds), windows: new Map(), listeners: new Set(), recordListeners: new Set(), seq: 0, tokens: limits.windowOpensPerSecond, filled: at, asks: { tokens: limits.asksPerSecond, filled: at }, ended: false };
      sockets.add(socket);
      if (!visitor) {
        sweepBuckets(at);
        const bucket = seatBuckets.get(seatKey);
        if (bucket) bucket.sockets++;
        else seatBuckets.set(seatKey, { tokens: limits.windowOpensPerSecond * SEAT_SOCKETS_OF_ASKS, filled: at, sockets: 1, asks: { tokens: limits.asksPerSecond * SEAT_SOCKETS_OF_ASKS, filled: at } });
      }
      const ended = (): WindowRefused => refused("invalid", "This page's connection was closed; nothing was read.");
      // The instant an answer was judged at, sealed for the app's store and who the seat is served as: a page reads nothing from it.
      const sinceBound = JSON.stringify([scope, seatKeyOf(socket.seat), "since"]);
      const sinceRange = prefixRange(["since"]);
      const sealSince = (head: number): string => seal.seal(sinceBound, { after: cursorAfter(encodeKey(["since", String(head)]), 0).after, cut: false });
      // A cursor is sealed for the app's store, who the seat is served as, whether its host shows it the kind whole, and the kind.
      // A list in its declared arrangement is a list of its own: a cursor of one is no cursor of the other.
      // A list narrowed or put in order is a list of its own too: a cursor of one ask is no cursor of another.
      const boundOf = (kind: string, arrangement: SeatPageAsk["arrangement"], narrowed: Pick<SeatPageAsk, "where" | "order">): string => JSON.stringify([scope, seatKeyOf(socket.seat), holds(socket, kind), kind, ...(arrangement ? [arrangement] : []), ...(narrowed.where || narrowed.order ? [narrowingKey(narrowed)] : [])]);
      // The kinds this seat reads nothing of: no sight shows it any of them, and its host shows it none of them whole.
      const keptFromSeat = { has: (kind: string): boolean => !holds(socket, kind) && store.leadFor(socket.seat, kind).by === "nothing" };
      /**
       * How an ask is narrowed and put in order, held to the kind's
       * declaration as this seat reads it (`judgeKindAsk`): a field or
       * relation kept from it is one the kind does not have, refused in the
       * same sentence before anything is read. A kind it reads nothing of is
       * answered as a kind the app does not declare, its ask judged by its
       * shape alone.
       */
      const narrowing = (kind: string, raw: Readonly<Record<string, unknown>>): Narrowing | undefined => {
        const where = raw["where"];
        const order = raw["order"];
        if (where === undefined && order === undefined) return {};
        let size: number;
        try {
          size = JSON.stringify([where ?? null, order ?? null]).length;
        } catch {
          return undefined;
        }
        if (size > MOST_NARROWING || (Array.isArray(order) && order.length > MOST_ORDER_TERMS)) return undefined;
        const judged: KindAskJudged = judgeKindAsk(store.options.app.schema, kind, { ...(where !== undefined ? { where } : {}), ...(order !== undefined ? { order } : {}) }, keptFromSeat, { ...(store.policy ? { policy: store.policy } : {}), principal: socket.seat });
        if (!judged.ok) return { says: judged.says };
        if (judged.hidden) return shapedNarrowing(where, order);
        if (judged.where.reduce((ids, term) => ids + ("relation" in term ? term.values.length : 0), 0) > MOST_RELATION_IDS) return undefined;
        return canonical(judged.where, judged.order);
      };
      const asked = (raw: unknown) => askOf(raw, limits.windowPage, narrowing, (kind, arrangement, narrowed, cursor) => seal.open(boundOf(kind, arrangement, narrowed), cursor));
      // A kind a host shows the seat whole is read in rank order alone, or narrowed and put in order; never in its declared arrangement.
      const read = (raw: unknown) => {
        const one = asked(raw);
        return one && !("says" in one) && one.ask.arrangement !== undefined && holds(socket, one.ask.kind) ? undefined : one;
      };
      /** An ask refused: not one a window can answer, or, in the judge's sentence, one that names what the kind does not have for this seat. */
      const refusedAsk = (one: { readonly says: string } | undefined): WindowRefused => refused("invalid", one ? one.says : INVALID);
      /** A page as this socket is handed it: its cursor sealed for it, as of what it was told. */
      const handed = (ask: SeatPageAsk, page: PageRead): WindowPage => ({
        items: page.items,
        ...(page.cursor ? { cursor: seal.seal(boundOf(ask.kind, ask.arrangement, ask), page.cursor) } : {}),
        count: { ...page.count, asOf: socket.seq },
        asOf: socket.seq,
        ...(page.partly ? { partly: true as const } : {}),
        ...(page.groups ? { groups: groupsSaid(page.groups, socket.seq) } : {}),
        ...(page.unsorted ? { unsorted: true as const } : {}),
        ...(page.ungrouped ? { ungrouped: true as const } : {}),
        ...(page.lost ? { lost: true as const } : {}),
      });
      /** A record window's page as this socket is handed it: as of what it was told. */
      const recordHanded = (record: PortRecordWindow): RecordWindowPage => {
        const page = record.page;
        return {
          id: page.id,
          ...(page.record ? { record: page.record } : {}),
          neighbors: page.neighbors,
          links: linksSaid(page.links, socket.seq),
          count: { ...countSaid(page.count), asOf: socket.seq },
          asOf: socket.seq,
          ...(page.partly ? { partly: true as const } : {}),
        };
      };
      return {
        get windows() {
          return socket.windows.size;
        },
        open(asked) {
          return atOneInstant(() => {
            if (socket.ended) return ended();
            const spent = spend(socket);
            if (spent) return spent;
            const asking = read(asked);
            if (!asking || "says" in asking) return refusedAsk(asking);
            const done = openFor(socket, asking.ask, asking.cut);
            if ("ok" in done) return done;
            return { ok: true, window: done.window, ...handed(asking.ask, done.page) };
          });
        },
        page(asked) {
          return atOneInstant(() => {
            if (socket.ended) return ended();
            const spent = spend(socket);
            if (spent) return spent;
            const asking = read(asked);
            if (!asking || "says" in asking) return refusedAsk(asking);
            const { ask, cut } = asking;
            if (!holds(socket, ask.kind)) return ask.after && !cut && !placed(ask) && !endsOnShown(socket.seat, ask) ? refused("invalid", INVALID) : { ok: true, ...handed(ask, pageSaid(store.listPage(socket.seat, ask))) };
            const page = heldPage(socket.seat, ask, true);
            return page ? { ok: true, ...handed(ask, page) } : refused("invalid", INVALID);
          });
        },
        catchUp(asked, since) {
          return atOneInstant(() => {
            if (socket.ended) return ended();
            const spent = spend(socket);
            if (spent) return spent;
            const asking = read(asked);
            if (!asking || "says" in asking) return refusedAsk(asking);
            const was = sinceOf(since, asking.ask.limit);
            if (!was) return refused("invalid", INVALID_CATCH_UP);
            const done = openFor(socket, asking.ask, asking.cut);
            if ("ok" in done) return done;
            const page = handed(asking.ask, done.page);
            // Every record it held that is on the page is sent again as it is served now: which of them an op touched is never said, since a touch to what the seat may not see would say it.
            const holding = new Set(was.held);
            const onPage = new Set(page.items.map((node) => node.id));
            return { ok: true, window: done.window, ...page, entered: page.items.filter((node) => !holding.has(node.id)), changed: page.items.filter((node) => holding.has(node.id)), left: was.held.filter((id) => !onPage.has(id)) };
          });
        },
        openRecord(asked) {
          return atOneInstant(() => {
            if (socket.ended) return ended();
            const spent = spend(socket);
            if (spent) return spent;
            const ask = recordAskOf(asked, limits.recordNeighbors);
            if (!ask) return refused("invalid", INVALID_RECORD);
            const done = openRecordFor(socket, ask);
            if ("ok" in done) return done;
            return { ok: true, window: done.window, ...recordHanded(done.one.record) };
          });
        },
        catchUpRecord(asked, since) {
          return atOneInstant(() => {
            if (socket.ended) return ended();
            const spent = spend(socket);
            if (spent) return spent;
            const ask = recordAskOf(asked, limits.recordNeighbors);
            if (!ask) return refused("invalid", INVALID_RECORD);
            // What a record window holds: the record, and its neighbors of every relation each way.
            const was = sinceOf(since, 1 + ask.neighbors * 2 * store.relations.length);
            if (!was) return refused("invalid", INVALID_CATCH_UP);
            const done = openRecordFor(socket, ask);
            if ("ok" in done) return done;
            const page = recordHanded(done.one.record);
            const drawn = page.record ? [page.record, ...page.neighbors] : [];
            // Every record it held that is on it now is sent again as it is served now, as a list window's catch-up sends it.
            const holding = new Set(was.held);
            const onPage = new Set(drawn.map((node) => node.id));
            return { ok: true, window: done.window, ...page, entered: drawn.filter((node) => !holding.has(node.id)), changed: drawn.filter((node) => holding.has(node.id)), left: was.held.filter((id) => !onPage.has(id)) };
          });
        },
        count(kind, where) {
          return atOneInstant(() => {
            if (socket.ended) return ended();
            const spent = spend(socket);
            if (spent) return spent;
            if (!isName(kind)) return refused("invalid", INVALID_KIND);
            // Narrowed, as a list's `where` is: held to the kind as the seat reads it, refused alike for what it lacks and what is kept from the seat.
            const narrowed = where === undefined ? {} : narrowing(kind, { where });
            if (!narrowed) return refused("invalid", INVALID_KIND);
            if ("says" in narrowed) return refused("invalid", narrowed.says);
            const ask: SeatPageAsk = { kind, limit: 0, ...(narrowed.where ? { where: narrowed.where } : {}) };
            const counted = holds(socket, kind) ? heldPage(socket.seat, ask, false)!.count : countSaid(narrowed.where ? store.listPage(socket.seat, ask).count : store.countSeen(socket.seat, kind));
            return { ok: true, count: { ...counted, asOf: socket.seq } };
          });
        },
        may(asked) {
          return atOneInstant(() => {
            if (socket.ended) return ended();
            const asks = mayAsksOf(asked);
            const spent = spendAsks(socket, costOf(asks?.length ?? 1));
            if (spent) return spent;
            if (!asks) return refused("invalid", INVALID_MAY);
            let judged: { readonly asOf: number; readonly answers: readonly MayRunAnswer[] };
            try {
              judged = mayRun(store, socket.seat, asks);
            } catch (error) {
              return refused("refused", saidToPage(error));
            }
            if (socket.ended) return ended();
            return { ok: true, asOf: socket.seq, since: sealSince(judged.asOf), answers: judged.answers.map(answerToPage) };
          });
        },
        preview(asked) {
          return atOneInstant(() => {
            if (socket.ended) return ended();
            const calls = previewCallsOf(asked);
            const spent = spendAsks(socket, costOf(calls?.length ?? 1));
            if (spent) return spent;
            if (!calls) return refused("invalid", INVALID_PREVIEW);
            const done = preview(store, calls, { author: socket.seat });
            if (!done.ok) return refused("refused", saidToPage(done.error));
            if (socket.ended) return ended();
            return { ok: true, asOf: socket.seq, since: sealSince(done.asOf), records: done.records, links: done.links, said: done.said };
          });
        },
        find(asked) {
          return atOneInstant(() => {
            if (socket.ended) return ended();
            const spent = spendAsks(socket, costOf(FIND_COST));
            if (spent) return spent;
            const ask = findAskOf(asked, limits.windowPage);
            if (!ask) return refused("invalid", INVALID_FIND);
            let found: PortFound;
            try {
              found = find(store, socket.seat, ask.words, ask.options);
            } catch (error) {
              return refused("refused", saidToPage(error));
            }
            if (socket.ended) return ended();
            const matched = found.matched.slice(0, limits.windowPage);
            return {
              ok: true,
              asOf: socket.seq,
              hits: found.hits,
              words: found.words,
              conditions: found.conditions,
              searched: found.searched,
              byKind: found.byKind,
              total: found.total,
              matched,
              ...(found.matched.length > matched.length ? { moreMatched: true as const } : {}),
              ...(found.stopped ? { stopped: found.stopped } : {}),
            };
          });
        },
        history(asked) {
          return atOneInstant(() => {
            if (socket.ended) return ended();
            const ask = historyAskOf(asked);
            // A page further back reads the log back to it from now: it costs as far as it reaches.
            // So does a page forward from a seq before the port's moments, read along from as far back as the port pages.
            const depth = ask?.before !== undefined ? Math.max(0, store.head - ask.before) : ask?.from !== undefined && ask.from < momentsFrom(store) ? Math.max(0, store.head - ask.from) : 0;
            const spent = spendAsks(socket, costOf(HISTORY_COST + Math.floor(depth / HISTORY_DEPTH_A_TOKEN) * ASKED_A_TOKEN));
            if (spent) return spent;
            if (!ask) return refused("invalid", INVALID_HISTORY);
            let page: PortHistoryPage;
            try {
              page = historyPage(store, socket.seat, ask);
            } catch (error) {
              return refused("refused", saidToPage(error));
            }
            if (socket.ended) return ended();
            return { ok: true, asOf: socket.seq, ops: page.ops, ...(page.earlier !== undefined ? { earlier: page.earlier } : {}), ...(page.later !== undefined ? { later: page.later } : {}) };
          });
        },
        since(token) {
          const position = seal.open(sinceBound, token);
          if (!position || position.cut) return undefined;
          try {
            const tuple = decodeKey(cursorKey({ after: position.after, asOf: 0 }, sinceRange));
            const head = tuple.length === 2 && typeof tuple[1] === "string" && /^(0|[1-9][0-9]*)$/.test(tuple[1]) ? Number(tuple[1]) : undefined;
            return head !== undefined && Number.isSafeInteger(head) ? head : undefined;
          } catch {
            return undefined;
          }
        },
        close(window) {
          if (typeof window === "string") release(socket, window);
        },
        end() {
          endSocket(socket);
        },
        onUpdate(listener) {
          socket.listeners.add(listener);
          return () => void socket.listeners.delete(listener);
        },
        onRecordUpdate(listener) {
          socket.recordListeners.add(listener);
          return () => void socket.recordListeners.delete(listener);
        },
      };
    },
  };
}
