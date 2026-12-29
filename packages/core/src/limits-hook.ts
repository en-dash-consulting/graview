import type { GraphDiff } from "./graph/diff.js";
import type { GraphSnapshot } from "./graph/types.js";
import type { Operation } from "./ops/types.js";

/*
 * WHAT THE STORE ASKS OF AN APP'S LIMITS (Graview HQ feature:f-limits-as-data).
 * A page opens an app far more often than a host holds one to a plan, so
 * the store carries only the shape and these hooks;
 * `@graview/core/limits` fills them when it is loaded — ship's server does,
 * and so does a host that hands a store `limits`. Unloaded, a store is held
 * to nothing for its size, and one handed `limits` says to load it.
 */

/** How much one app may hold and one change may carry, and how much one read answers. */
export interface AppLimits {
  /** The most records the app may hold, those set aside among them. A write that would hold more is refused. */
  readonly records: number;
  /** The most bytes its records (as written, not when or by whom each was last touched) and links may take as JSON. A write that would take more is refused. */
  readonly graphBytes: number;
  /** The most ops a host keeps in its log past the last checkpoint before it compacts. Said, never refused. */
  readonly tailOps: number;
  /** The most bytes those ops may take, written as JSON. Said, never refused. */
  readonly tailBytes: number;
  /** The most one op may carry: its changes to records and links (`primitives`) and its bytes as JSON. One over either is refused whole. */
  readonly perOp: { readonly primitives: number; readonly bytes: number };
  /** The most records of one kind its host keeps that a seat is read at once (`HOST_WINDOW_MOST` is the default). */
  readonly seatWindow: number;
  /** The most changes one page of history answers, for a host's history read. */
  readonly historyPage: number;
  /** The most ops since a page's kept copy that copy is weighed across before the whole state is sent in its place (`COPY_REACH` is the default). */
  readonly copyReach: number;
  /** The most records one ask for long text (`GET /graview/fields`) may name (`FIELDS_MOST` is the default). */
  readonly fieldsPage: number;
  /** The most of a host kind's records past a seat's cut one read of its window asks for again by id (`HOST_PAST_CUT_MOST` is the default). */
  readonly pastCut: number;
  /** How many times an hour a change to the app may be planned again with its writes held, once acknowledged (`applyPortMigration`); past that, its preview is planned again with writes open. */
  readonly migrationReplans: number;
  /** The most windows one socket (one page, as its host signed it in) may hold open at once on an app served through its port (`windowAskOf`). */
  readonly windowsPerSocket: number;
  /** The most different windows one seat may hold open across all its sockets: windows asked alike (the same kind, page size and cursor) count once, since they share one state. */
  readonly windowsPerSeat: number;
  /** The most different windows the whole app may hold open, every seat's together. */
  readonly windowsPerApp: number;
  /** The most different windows the seat every signed-out visitor shares may hold open, every visitor's together: what is left of `windowsPerApp` is the members'. */
  readonly windowsForVisitors: number;
  /** How many windows, pages and counts one socket may ask for in a second, a few more at once where it asked none for a while (a bucket that fills at this rate and holds this many). */
  readonly windowOpensPerSecond: number;
  /** The most records one window's page may hold: an ask for more is served this many. Never more than `HOST_WINDOW_MOST`. */
  readonly windowPage: number;
  /** The most records at the far ends of one relation's links, each way, one record window holds: an ask for more is served this many, and the rest counted. */
  readonly recordNeighbors: number;
  /** How many asks of what a seat may do or what a gesture would do (`mayRun`, `preview`) one socket may make in a second (a bucket that fills at this rate and holds this many), eight acts asked of or previewed a token; spent apart from `windowOpensPerSecond`. */
  readonly asksPerSecond: number;
}

/** A host's tier: any part of `AppLimits`, `perOp` by its parts too. What it names stands over the default; the rest keep theirs. */
export type AppLimitsTier = { readonly [K in keyof AppLimits]?: AppLimits[K] extends object ? Partial<AppLimits[K]> : AppLimits[K] };

/** What the hooks read of a store: its graph, as it stands now. */
export interface LimitedStore {
  readonly graph: { getNode(id: string): unknown; readonly size: { readonly nodes: number; readonly edges: number } };
}

/** The hooks `@graview/core/limits` fills, shared by every copy of core loaded. */
export const LIMITS: {
  /** Holds a store to a host's tier from now on; `undefined` holds it to none. */
  hold?: (store: object, tier: AppLimitsTier | undefined) => void;
  /** A change applied and logged, judged before it is kept: throws a `LimitError` when it is over a limit the store is held to. */
  judge?: (store: LimitedStore, ops: readonly Operation[], diff: GraphDiff, before: () => GraphSnapshot) => void;
  /** A change the store kept, told before anybody listening: what it holds moves by it. */
  told?: (store: LimitedStore, diff: GraphDiff) => void;
  /** What every copy of the entry keeps of each store, one map for all. */
  held?: WeakMap<object, unknown>;
  /** A rehearsal of a store, held as it is. */
  twin?: (from: object, to: object) => void;
} = ((globalThis as Record<symbol, object | undefined>)[Symbol.for("@graview/core:limits")] ??= {}) as never;
