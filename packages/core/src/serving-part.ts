import type { GraphEdge, GraphSnapshot } from "./graph/types.js";
import type { Judged, Records } from "./permissions/sight.js";
import { FIELD_SIGHT } from "./permissions/sight.js";
import type { Principal } from "./permissions/types.js";
import { seatOf } from "./seat-of.js";
import type { BusyMark, BusyMarks } from "./ops/busy-held.js";
import type { Latest, PresentNow, SeatLens, TalkApart } from "./ops/withheld.js";
import type { Epoch } from "./ops/log.js";
import type { Operation } from "./ops/types.js";

/**
 * WHAT ONLY A STORE THAT SERVES SEATS RUNS, apart from what a page draws
 * with, in two pieces a server loads each on its own, so a bundle keeps
 * only the pieces it loads:
 *
 * - `present` — a seat served the app as it is now (`servesPast`), filled
 *   in by `@graview/core/serving/present`;
 * - `busy` — what a store keeps as Busy (`Operation.keptBusy`), filled in
 *   by `@graview/core/serving/busy`.
 *
 * `@graview/core/serving` loads both; `@graview/ship`'s server entries,
 * `@graview/core/storage` and the hub's runtime load it, and so does a page
 * that holds its whole store and seats somebody in it who needs it.
 *
 * Until a piece is loaded, a store asked to serve what needs it — a seat
 * served the app as it is now, or any seat but the owner and the host a log
 * that keeps something as Busy — refuses (`ServingPartNotLoaded`, naming
 * the piece) rather than serve it otherwise. A store that holds only what
 * its host served one seat (`FIELD_SIGHT.served`, `openRemote`'s) is served
 * as it holds it: the host judged it.
 */
export interface ServingPieces {
  readonly present: PresentPiece;
  readonly busy: BusyPiece;
}

/** A seat served the app as it is now (`servesPast`): `@graview/core/serving/present`'s. */
export interface PresentPiece {
  presentNow(store: Pick<Judged, "graph" | "log"> & { readonly schema?: unknown }, principal: Principal, lens: Pick<SeatLens, "served">): PresentNow;
  presentServed(store: Judged, principal: Principal, ops: readonly Operation[]): readonly Operation[];
  presentBase(base: GraphSnapshot, lens: SeatLens): GraphSnapshot;
  presentOnly(ops: readonly Operation[], lens: SeatLens, latest?: Latest, given?: readonly Operation[]): Operation[];
  /** A room's messages as the seat is served them in this store, and who acts as a persona: nobody's account but its own. */
  talkApart(store: object, principal: Principal, person: (id: string) => boolean): TalkApart;
  /** Whether a seat may be told a string that is no record's id (`quotesSeen`). */
  quotes(store: Pick<Judged, "graph" | "log" | "schema">, records: Records, text: string, sees: ((id: string) => boolean) | undefined, seat: Principal): boolean;
  /** Whether new ops make a record hidden from the seat that a text already served quotes (`quotedIn`). */
  quoted(texts: ReadonlySet<string>, ops: readonly Operation[], judged: ReadonlyMap<string, boolean>, sees: (id: string) => boolean, store: Pick<Judged, "graph" | "log" | "schema">, records: Records): boolean;
  /** What is kept as Busy (`busied`, as the busy piece serves it), under no batch but the seat's own. */
  busyApart(store: Judged, principal: Principal, all: readonly Operation[], served: readonly Operation[], busied: readonly Operation[], marks: BusyMarks): readonly Operation[];
}

/** What a store keeps as Busy (`Operation.keptBusy`): `@graview/core/serving/busy`'s. */
export interface BusyPiece {
  busyMarksOf(store: object): BusyMarks;
  busyMarksIn(log: { all(): readonly Operation[]; epochs(): readonly Epoch[] }): BusyMarks;
  busyMarksOver(ops: readonly Operation[], base: GraphSnapshot, seeds?: BusyMarks): BusyMarks;
  mergedMark(was: BusyMark | undefined, next: BusyMark): BusyMark;
  busyMarksSaidNow(ops: readonly Operation[], now: (id: string) => { readonly node: Readonly<Record<string, unknown>> | undefined; readonly links: readonly GraphEdge[] }, seeds?: BusyMarks): BusyMarks;
  busyAll(log: object, marks: BusyMarks, all: readonly Operation[]): readonly Operation[];
  busyOps(ops: readonly Operation[], marks: BusyMarks | undefined): readonly Operation[];
  busyBase<G extends GraphSnapshot>(snapshot: G, seq: number, marks: BusyMarks | undefined): G;
  busyNode<N extends { readonly id: string }>(node: N, seq: number, marks: BusyMarks | undefined): N;
  busyLinkShown(edge: GraphEdge, seq: number, marks: BusyMarks | undefined): boolean;
  busyAt(seq: number, marks: BusyMarks | undefined): boolean;
  busyMarksBehind(marks: BusyMarks, seq: number): BusyMark[];
  takesBackBusy(ops: readonly Operation[], marks: BusyMarks): boolean;
}

/** The name of one piece. */
export type ServingPieceName = keyof ServingPieces;

/** Each piece, filled in by its own entry under `@graview/core/serving`. */
export const SERVING: { -readonly [P in ServingPieceName]?: ServingPieces[P] } = {};

/** What a store says when it is asked to serve a seat through a piece of `@graview/core/serving` that is not loaded: the piece, and the entry that loads it. */
export class ServingPartNotLoaded extends Error {
  override readonly name = "ServingPartNotLoaded";
  constructor(readonly piece: ServingPieceName) {
    super(`To serve this seat, import "@graview/core/serving/${piece}" where the store is opened`);
  }
}

/** Whether a store, or the store a seat's view is of, holds only what its host served one seat. */
function heldServed(store: object): boolean {
  if (FIELD_SIGHT.served.has(store)) return true;
  const behind = seatOf(store as never)?.store;
  return behind !== undefined && behind !== store && FIELD_SIGHT.served.has(behind);
}

/**
 * A piece: where it is loaded, it; for a store (`of`) that holds only what
 * its host served one seat, none, since its host already did; otherwise a
 * refusal that names it.
 */
function pieceOf<P extends ServingPieceName>(piece: P, of?: object): ServingPieces[P] | undefined {
  const found = SERVING[piece];
  if (found) return found as ServingPieces[P];
  if (of !== undefined && heldServed(of)) return undefined;
  throw new ServingPartNotLoaded(piece);
}

/** The present piece, where it is loaded; otherwise a refusal that names it. */
export const presentPiece = (): PresentPiece => pieceOf("present")!;
/** The busy piece, where it is loaded; otherwise a refusal that names it. */
export const busyPiece = (): BusyPiece => pieceOf("busy")!;
/** The present piece to serve a store's seat through (`pieceOf`). */
export const presentPieceFor = (store: object): PresentPiece | undefined => pieceOf("present", store);
/** The busy piece to serve a store's seat through (`pieceOf`). */
export const busyPieceFor = (store: object): BusyPiece | undefined => pieceOf("busy", store);
