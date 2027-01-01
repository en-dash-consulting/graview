import type { GraphEdge, GraphSnapshot } from "./graph/types.js";
import type { Judged } from "./permissions/sight.js";
import { FIELD_SIGHT } from "./permissions/sight.js";
import type { Principal } from "./permissions/types.js";
import { seatOf } from "./seat-of.js";
import type { BusyMark, BusyMarks } from "./ops/busy-held.js";
import type { Latest, PresentNow, SeatLens, TalkApart } from "./ops/withheld.js";
import type { Epoch } from "./ops/log.js";
import type { Author, Operation } from "./ops/types.js";

/**
 * WHAT ONLY A STORE THAT SERVES SEATS RUNS, apart from what a page draws
 * with: a seat served the app as it is now (`servesPast`), and what a
 * store keeps as Busy (`Operation.keptBusy`). `@graview/core/serving`
 * fills `SERVING.part` in as it loads; `@graview/ship`'s server entries,
 * `@graview/core/storage` and the hub's runtime load it, and so does a page
 * that holds its whole store and seats somebody in it who needs it.
 *
 * Until it is loaded, a store asked to serve such a seat, or to serve any
 * seat but the owner and the host a log that keeps something as Busy,
 * refuses (`ServingPartNotLoaded`) rather than serve it otherwise. A store
 * that holds only what its host served one seat (`FIELD_SIGHT.served`,
 * `openRemote`'s) is served as it holds it: the host judged it.
 */
export interface ServingPart {
  presentNow(store: Pick<Judged, "graph" | "log"> & { readonly schema?: unknown }, principal: Principal, lens: Pick<SeatLens, "served">): PresentNow;
  presentServed(store: Judged, principal: Principal, ops: readonly Operation[]): readonly Operation[];
  presentBase(base: GraphSnapshot, lens: SeatLens): GraphSnapshot;
  presentOnly(ops: readonly Operation[], lens: SeatLens, latest?: Latest, given?: readonly Operation[]): Operation[];
  busyMarksOf(store: object): BusyMarks;
  busyMarksIn(log: { all(): readonly Operation[]; epochs(): readonly Epoch[] }): BusyMarks;
  busyAll(log: object, marks: BusyMarks, all: readonly Operation[]): readonly Operation[];
  busyApart(store: Judged, principal: Principal, all: readonly Operation[], served: readonly Operation[], marks: BusyMarks): readonly Operation[];
  busyOps(ops: readonly Operation[], marks: BusyMarks | undefined): readonly Operation[];
  busyBase<G extends GraphSnapshot>(snapshot: G, seq: number, marks: BusyMarks | undefined): G;
  busyNode<N extends { readonly id: string }>(node: N, seq: number, marks: BusyMarks | undefined): N;
  busyLinkShown(edge: GraphEdge, seq: number, marks: BusyMarks | undefined): boolean;
  busyAt(seq: number, marks: BusyMarks | undefined): boolean;
  busyMarksBehind(marks: BusyMarks, seq: number): BusyMark[];
  takesBackBusy(ops: readonly Operation[], marks: BusyMarks): boolean;
  talkApart(principal: Principal, someone: (author: Author) => Author, person: (id: string) => boolean, schema?: { tryDefinition(kind: string): unknown }): TalkApart;
  someoneIn(store: object, author: Author): Author;
}

/** Filled in by `@graview/core/serving`. */
export const SERVING: { part?: ServingPart } = {};

/** What a store says when it is asked to serve a seat through `@graview/core/serving`, and it is not loaded. */
export class ServingPartNotLoaded extends Error {
  override readonly name = "ServingPartNotLoaded";
  constructor() {
    super('This store cannot serve this seat: import "@graview/core/serving" where the store is opened');
  }
}

/** Whether a store, or the store a seat's view is of, holds only what its host served one seat. */
function heldServed(store: object): boolean {
  if (FIELD_SIGHT.served.has(store)) return true;
  const behind = seatOf(store as never)?.store;
  return behind !== undefined && behind !== store && FIELD_SIGHT.served.has(behind);
}

/** The part, where it is loaded; otherwise a refusal. */
export function servingPart(): ServingPart {
  const part = SERVING.part;
  if (!part) throw new ServingPartNotLoaded();
  return part;
}

/**
 * The part to serve a store's seat through: where it is loaded, it; for a
 * store that holds only what its host served one seat, none, since its
 * host already did; otherwise a refusal.
 */
export function servingFor(store: object): ServingPart | undefined {
  const part = SERVING.part;
  if (part) return part;
  if (heldServed(store)) return undefined;
  throw new ServingPartNotLoaded();
}
