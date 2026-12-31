import type { Epoch } from "./log.js";
import type { Operation } from "./types.js";
import { WITHHELD_AUTHOR } from "./withheld.js";
import { SERVING } from "../serving-part.js";

/**
 * WHETHER A STORE KEEPS ANY RECORD AS BUSY (`Operation.keptBusy`), asked
 * without reading what it keeps: what a page draws with asks this, and
 * what is kept and how a seat is served it are `@graview/core/serving`'s
 * (`ops/kept-busy.ts`).
 */

/** What a store keeps of one record kept as Busy: what of it is kept so, through which op, and what it read once kept so. */
export interface BusyMark {
  readonly id: string;
  readonly fields: readonly string[];
  readonly edges?: readonly string[];
  /** The seq of the last op that kept it so: everything up to and through it is served as it read after it. */
  readonly through: number;
  /** Each field kept as Busy as it read after `through`; a field not here was not set. */
  readonly values: Readonly<Record<string, unknown>>;
  /** The record's links kept as Busy, as it held them after `through` (`edgeId`). */
  readonly links?: readonly string[];
}

/** Every record kept as Busy, by id. */
export type BusyMarks = ReadonlyMap<string, BusyMark>;

/** Whether an op keeps a record as Busy: said, and by the host's own system (never by one served withheld). */
export const keepsBusy = (op: Pick<Operation, "keptBusy" | "author">): boolean => op.keptBusy !== undefined && op.author?.kind === "system" && op.author.id !== WITHHELD_AUTHOR.id;

interface LogLike {
  all(): readonly Operation[];
  epochs(): readonly Epoch[];
}

const HOLDS = new WeakMap<object, { readonly length: number; readonly last: Operation | undefined; readonly first: Operation | undefined; readonly epochs: number; readonly lastEpoch: Epoch | undefined; readonly holds: boolean }>();

/** What a log's Busy is read from: its ops and its epochs, one read of each. */
export function busyReadOf(log: LogLike): { readonly ops: readonly Operation[]; readonly epochs: readonly Epoch[] } {
  return { ops: log.all(), epochs: log.epochs() };
}

/** Whether a log keeps any record as Busy: an op that keeps one, or an epoch that carried one. Read again only for what is new. */
export function logHoldsBusy(log: LogLike): boolean {
  const { ops, epochs } = busyReadOf(log);
  const held = HOLDS.get(log);
  if (held && held.first === ops[0] && held.epochs === epochs.length && held.lastEpoch === epochs.at(-1)) {
    if (held.length === ops.length && held.last === ops.at(-1)) return held.holds;
    if (held.length < ops.length && ops[held.length - 1] === held.last) {
      const holds = held.holds || ops.slice(held.length).some(keepsBusy);
      HOLDS.set(log, { ...held, length: ops.length, last: ops.at(-1), holds });
      return holds;
    }
  }
  const holds = epochs.some((epoch) => (epoch.keptBusy?.length ?? 0) > 0) || ops.some(keepsBusy);
  HOLDS.set(log, { length: ops.length, last: ops.at(-1), first: ops[0], epochs: epochs.length, lastEpoch: epochs.at(-1), holds });
  return holds;
}

/** Marks a store is told of beyond its own log, or the store whose marks they are where they could not be read when lent. */
export const LENT = new WeakMap<object, BusyMarks | { readonly from: object }>();

/** Lends a store made of part of another (a moment of it, an epoch alone) the marks of the whole. */
export function lendBusyMarks(store: object, marks: BusyMarks): void {
  if (marks.size > 0) LENT.set(store, marks);
}

/** Lends a store made of part of another the marks `from` keeps: read now where they can be, else when the store is served. */
export function lendBusyOf(store: object, from: { readonly log: unknown }): void {
  if (!holdsBusy(from)) return;
  const part = SERVING.part;
  if (part) lendBusyMarks(store, part.busyMarksOf(from));
  else LENT.set(store, { from });
}

/** Whether a store keeps any record as Busy: its log, or what it was lent. */
export function holdsBusy(store: { readonly log: unknown }): boolean {
  return LENT.has(store) || logHoldsBusy(store.log as LogLike);
}
