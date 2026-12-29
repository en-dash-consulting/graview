import type { GraphDiff } from "./graph/diff.js";
import { GraphError } from "./graph/graph.js";
import type { GraphSnapshot } from "./graph/types.js";
import { untouched } from "./graph/touched.js";
import { LIMITS, type AppLimits, type AppLimitsTier, type LimitedStore } from "./limits-hook.js";
import { HOST_WINDOW_MOST } from "./host/held.js";
import type { Operation } from "./ops/types.js";

/*
 * `@graview/core/limits` — AN APP'S LIMITS ARE DATA (Graview HQ
 * feature:f-limits-as-data; docs/larger-apps.md, D6 and section 7 item 9).
 *
 * How much one app may hold, how much one change may carry, and how far
 * one read pages were constants scattered through core and ship, and the
 * caps a host keeps (Graview Cloud's records an app may hold) lived in the
 * host's own code. They are one shape here, `AppLimits`, with the
 * framework's defaults (`DEFAULT_LIMITS`). A host hands its tier — a plan's
 * numbers, any part of the shape — to the store (`StoreOptions.limits`,
 * `holdToLimits`) or to ship (`HandlerOptions.limits`), and what it names
 * stands over the default while the rest keep theirs (`limitsOf`).
 *
 * A store held to limits refuses whole a change over them (`LimitError`):
 * one op over `perOp`, or a write that would take the app past `records`
 * or `graphBytes`. A store held to none refuses nothing it did not refuse
 * before; what pages its reads is the defaults (`limitsHeldBy`).
 *
 * Loading this module fills the store's hooks (`limits-hook.ts`), so a
 * page that never holds an app to a plan carries none of it: ship's server
 * loads it, and so does a host that hands a store `limits`. No `node:`
 * builtin, no zod, nothing of the checker.
 */

export type { AppLimits, AppLimitsTier } from "./limits-hook.js";

const MB = 1024 * 1024;

/**
 * The framework's limits, which a host's tier stands over. A host kind's
 * window is a page's too (its list says "Showing the first 500"), so its
 * number is kept where the page reads it, `HOST_WINDOW_MOST`, and read
 * from there: a page carries none of this object.
 */
export const DEFAULT_LIMITS: AppLimits = Object.freeze({
  records: 20_000,
  graphBytes: 64 * MB,
  tailOps: 50_000,
  tailBytes: 32 * MB,
  perOp: Object.freeze({ primitives: 10_000, bytes: 4 * MB }),
  seatWindow: HOST_WINDOW_MOST,
  historyPage: 50,
  copyReach: 300,
  fieldsPage: 200,
  pastCut: 200,
  migrationReplans: 3,
  windowsPerSocket: 48,
  windowsPerSeat: 128,
  windowsPerApp: 2_000,
  windowsForVisitors: 500,
  windowOpensPerSecond: 20,
  windowPage: 200,
  recordNeighbors: 24,
  asksPerSecond: 10,
});

const counted = (value: unknown, fallback: number): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback);

/** A host's tier over the defaults: each limit it names (a whole number, zero or more) in place of the default's, every other the default's. */
export function limitsOf(tier: AppLimitsTier | undefined): AppLimits {
  if (!tier) return DEFAULT_LIMITS;
  const d = DEFAULT_LIMITS;
  return {
    records: counted(tier.records, d.records),
    graphBytes: counted(tier.graphBytes, d.graphBytes),
    tailOps: counted(tier.tailOps, d.tailOps),
    tailBytes: counted(tier.tailBytes, d.tailBytes),
    perOp: { primitives: counted(tier.perOp?.primitives, d.perOp.primitives), bytes: counted(tier.perOp?.bytes, d.perOp.bytes) },
    seatWindow: counted(tier.seatWindow, d.seatWindow),
    historyPage: counted(tier.historyPage, d.historyPage),
    copyReach: counted(tier.copyReach, d.copyReach),
    fieldsPage: counted(tier.fieldsPage, d.fieldsPage),
    pastCut: counted(tier.pastCut, d.pastCut),
    migrationReplans: counted(tier.migrationReplans, d.migrationReplans),
    windowsPerSocket: counted(tier.windowsPerSocket, d.windowsPerSocket),
    windowsPerSeat: counted(tier.windowsPerSeat, d.windowsPerSeat),
    windowsPerApp: counted(tier.windowsPerApp, d.windowsPerApp),
    windowsForVisitors: counted(tier.windowsForVisitors, d.windowsForVisitors),
    windowOpensPerSecond: counted(tier.windowOpensPerSecond, d.windowOpensPerSecond),
    windowPage: counted(tier.windowPage, d.windowPage),
    recordNeighbors: counted(tier.recordNeighbors, d.recordNeighbors),
    asksPerSecond: counted(tier.asksPerSecond, d.asksPerSecond),
  };
}

/** Which limit a change was refused at. */
export type LimitCode = "records" | "graphBytes" | "perOp.primitives" | "perOp.bytes";

/** A number as a person reads it: "20,000". */
const count = (n: number): string => n.toLocaleString("en-US");

/** Bytes as a person reads them: "820 bytes", "120 KB", "3.4 MB". */
export function bytesWords(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / MB).toFixed(bytes < 10 * MB ? 1 : 0).replace(/\.0$/, "")} MB`;
}

const said = (code: LimitCode, limit: number, at: number): string => {
  switch (code) {
    case "records":
      return `This app may hold ${count(limit)} records, and this change would make it ${count(at)}. Nothing was changed.`;
    case "graphBytes":
      return `This app's records may take ${bytesWords(limit)}, and this change would make them ${bytesWords(at)}. Nothing was changed.`;
    case "perOp.primitives":
      return `One change may make ${count(limit)} changes to records and links, and this one makes ${count(at)}. Nothing was changed; make it in smaller parts.`;
    case "perOp.bytes":
      return `One change may be ${bytesWords(limit)}, and this one is ${bytesWords(at)}. Nothing was changed; make it in smaller parts.`;
  }
};

/**
 * A CHANGE OVER THE APP'S LIMITS, refused whole: nothing of it was kept.
 * `code` names the limit, `limit` is its number and `at` what the change
 * would have made it. A `GraphError`, so a caller that caught the store's
 * refusals catches this; `refusalOf` reads it as `limit`, in its sentence.
 */
export class LimitError extends GraphError {
  readonly code: LimitCode;
  readonly limit: number;
  readonly at: number;
  constructor(code: LimitCode, limit: number, at: number) {
    super(said(code, limit, at));
    // `refusalOf` reads a limit by this name, so a page that never loads this module still says one as `limit`.
    this.name = "LimitError";
    this.code = code;
    this.limit = limit;
    this.at = at;
  }
}

/** How many bytes a value takes written as JSON, in UTF-8. */
export function jsonBytes(value: unknown): number {
  const text = JSON.stringify(value) ?? "";
  let bytes = text.length;
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    if (code >= 0x80) bytes += code >= 0x800 && (code < 0xd800 || code > 0xdfff) ? 2 : 1;
  }
  return bytes;
}

/**
 * WHAT THIS MODULE KEEPS OF A STORE: the limits it is held to, the bytes
 * its records and links take once measured — kept up to date as changes
 * land — and what the change being kept makes them, as it was judged.
 * A few numbers a store, never anything a record.
 */
interface Held {
  limits: AppLimits | undefined;
  bytes: number | undefined;
  pending: { readonly diff: GraphDiff; readonly bytes: number } | undefined;
  /** What its log past the checkpoint takes, counted through `through` (the seq after the last op counted, `last`), from `horizon`. */
  tail?: { readonly horizon: number; readonly through: number; readonly last: Operation | undefined; readonly bytes: number };
}
// One map for every copy of this entry loaded (a linked build beside an installed one): the hooks are shared, so what they read is too.
const HELD = (LIMITS.held ??= new WeakMap()) as WeakMap<object, Held>;
const heldOf = (store: object): Held => {
  let held = HELD.get(store);
  if (!held) HELD.set(store, (held = { limits: undefined, bytes: undefined, pending: undefined }));
  return held;
};

/** Holds a store to a host's tier over the defaults from now on (`StoreOptions.limits` does it at open; ship's `HandlerOptions.limits` with this); `undefined` holds it to none. */
export function holdToLimits(store: object, tier: AppLimitsTier | undefined): void {
  heldOf(store).limits = tier ? limitsOf(tier) : undefined;
}

/** The limits a store is held to, or the defaults where it is held to none: what pages its reads (`seatWindow`, `copyReach`, `fieldsPage`). */
export function limitsHeldBy(store: object): AppLimits {
  return HELD.get(store)?.limits ?? DEFAULT_LIMITS;
}

/** Whether a change over its limits is refused by this store: its host gave it a tier. */
export function isHeldToLimits(store: object): boolean {
  return HELD.get(store)?.limits !== undefined;
}

/** The bytes one record takes as JSON: what was written to it, not when or by whom it was last touched, which the graph stamps on it silently. */
const recordBytes = (node: object): number => jsonBytes(untouched(node));

/** The bytes a graph's records and links take as JSON (`recordBytes` a record). */
function bytesOfGraph(graph: GraphSnapshot): number {
  let bytes = 0;
  for (const node of graph.nodes) bytes += recordBytes(node);
  for (const edge of graph.edges) bytes += jsonBytes(edge);
  return bytes;
}

/** How many bytes a change moved what its records and links take: what it touched, each record as it is after against what it was. */
function bytesMoved(diff: GraphDiff): number {
  let bytes = 0;
  for (const node of diff.addedNodes) bytes += recordBytes(node);
  for (const node of diff.removedNodes) bytes -= recordBytes(node);
  for (const change of diff.changedNodes) bytes += recordBytes(change.after) - recordBytes(change.before);
  for (const edge of diff.addedEdges) bytes += jsonBytes(edge);
  for (const edge of diff.removedEdges) bytes -= jsonBytes(edge);
  return bytes;
}

/**
 * A CHANGE HELD TO THE APP'S LIMITS, applied and logged, before it is
 * kept: each op within `perOp`, and the app within `records` and
 * `graphBytes` after it. One over any throws a `LimitError` naming it, and
 * the store puts the whole change back. A write that takes the app no
 * further past `records` or `graphBytes` is kept for them, even where the
 * app is over one already (a tier lowered under it): taking records out,
 * or making them smaller, is not refused for what the app holds. What it
 * costs is what the change touched; the bytes are measured whole once, the
 * first time a held store keeps a change, from the graph as it stood.
 */
function judge(store: LimitedStore, ops: readonly Operation[], diff: GraphDiff, before: () => GraphSnapshot): void {
  const held = HELD.get(store);
  const limits = held?.limits;
  if (!held || !limits) return;
  for (const op of ops) {
    if (op.primitives.length > limits.perOp.primitives) throw new LimitError("perOp.primitives", limits.perOp.primitives, op.primitives.length);
    const bytes = jsonBytes(op);
    if (bytes > limits.perOp.bytes) throw new LimitError("perOp.bytes", limits.perOp.bytes, bytes);
  }
  const records = store.graph.size.nodes;
  if (records > limits.records && diff.addedNodes.length > diff.removedNodes.length) throw new LimitError("records", limits.records, records);
  // Kept before anything is refused, so a store over its bytes is not measured whole again at each change refused.
  const was = (held.bytes ??= bytesOfGraph(before()));
  const moved = bytesMoved(diff);
  if (moved > 0 && was + moved > limits.graphBytes) throw new LimitError("graphBytes", limits.graphBytes, was + moved);
  held.pending = { diff, bytes: was + moved };
}

LIMITS.hold = holdToLimits;
LIMITS.judge = judge;
// What it holds, once measured, moved by each change it keeps — told before anybody listening, so no listener's throw skips it; a rollback, a rebase or an adopt is told as what it left, once.
LIMITS.told = (store, diff) => {
  const held = HELD.get(store);
  if (!held) return;
  const pending = held.pending;
  held.pending = undefined;
  if (pending?.diff === diff) held.bytes = pending.bytes;
  else if (held.bytes !== undefined) held.bytes += bytesMoved(diff);
};
LIMITS.twin = (from, to) => {
  const held = HELD.get(from);
  if (!held) return;
  // Measured on the store itself, once, so a rehearsal of it never measures the whole graph again.
  if (held.limits && typeof (from as Partial<MeasuredStore>).snapshot === "function") measured(from as MeasuredStore, held);
  HELD.set(to, { ...held, pending: undefined });
};

/** What the app holds against its limits, as `limitsUsage` measures it. */
export interface LimitsUsage {
  readonly records: number;
  readonly graphBytes: number;
  readonly tailOps: number;
  readonly tailBytes: number;
  /** The limits measured against: the store's, or the defaults. */
  readonly limits: AppLimits;
  /** Whether the store refuses a change over them (`StoreOptions.limits`), or only says them. */
  readonly held: boolean;
  /**
   * HOW FULL THE APP'S HISTORY IS: `tailBytes` — its log as the host keeps
   * it, past the last checkpoint, which an archive moves out — as a whole
   * percent of `limits.tailBytes`, rounded down, so 75 is never said of a
   * history short of three quarters. Absent where that limit is 0.
   */
  readonly historyPercent?: number;
}

/** What a store reads for its usage: its graph whole, once, and its log past the checkpoint. */
interface MeasuredStore extends LimitedStore {
  snapshot(): GraphSnapshot;
  readonly log: { readonly horizon: number; readonly length?: number; opsFrom(seq: number): readonly Operation[] };
}

/** The bytes a store holds, measured whole the once (the census's one whole read here), then moved by each change that lands. */
function measured(store: MeasuredStore, held: Held): number {
  return (held.bytes ??= bytesOfGraph(store.snapshot()));
}

/**
 * WHAT THE APP HOLDS AGAINST ITS LIMITS: its records, the bytes its
 * records and links take as JSON, and the ops (and their bytes) its log
 * keeps past the last checkpoint. The bytes are measured whole the first
 * time they are asked, then moved by each change the store tells of.
 */
export function limitsUsage(store: MeasuredStore): LimitsUsage {
  const held = heldOf(store);
  const graphBytes = measured(store, held);
  const length = lengthOf(store);
  const tailBytes = tailBytesOf(store, held, length);
  const limits = held.limits ?? DEFAULT_LIMITS;
  const historyPercent = percentOf(tailBytes, limits.tailBytes);
  return { records: store.graph.size.nodes, graphBytes, tailOps: length - store.log.horizon, tailBytes, limits, held: held.limits !== undefined, ...(historyPercent !== undefined ? { historyPercent } : {}) };
}

/**
 * The bytes the log takes past its checkpoint, counted as it grows: the
 * ops since the last count, each once, never the whole log again — unless
 * the log was compacted, cut back or taken wholesale since (its horizon
 * moved, it is shorter, or the op last counted is not the one there now).
 */
function tailBytesOf(store: MeasuredStore, held: Held, length: number): number {
  const { log } = store;
  const horizon = log.horizon;
  const was = held.tail;
  let bytes = 0;
  let fresh: readonly Operation[] | undefined;
  let counted = false;
  if (was && was.horizon === horizon && was.through > horizon && was.through <= length) {
    // Read from the last op counted on, so it is seen to be the same op still: only the new ones past it are measured.
    const from = log.opsFrom(was.through - 1);
    if (from[0] === was.last) {
      bytes = was.bytes;
      fresh = from.slice(1);
      counted = true;
    }
  }
  fresh ??= log.opsFrom(horizon);
  for (const op of fresh) bytes += jsonBytes(op);
  const last = fresh.length > 0 ? fresh.at(-1) : counted ? was!.last : undefined;
  held.tail = { horizon, through: length, last, bytes };
  return bytes;
}

/** The seq the next op takes: the log's own length, or, for a log that says none, its horizon and the ops it holds. */
const lengthOf = (store: MeasuredStore): number => (typeof store.log.length === "number" ? store.log.length : store.log.horizon + store.log.opsFrom(store.log.horizon).length);

/** A whole percent of a limit, rounded down; undefined for a limit of 0. */
const percentOf = (used: number, limit: number): number | undefined => (limit > 0 ? Math.floor((used * 100) / limit) : undefined);

/** How full the history is when it is said to whoever may change the app: three quarters of its limit. */
export const HISTORY_SAID_FROM = 75;

/**
 * HOW FULL THE APP'S HISTORY IS, IN WORDS, for whoever may change the app:
 * "This app's history is 26 MB of its 32 MB (81%). Write fewer, shorter
 * changes until it is archived." — said from three quarters of the limit
 * (`HISTORY_SAID_FROM`), and undefined below it or where the limit is 0.
 * Its history is the log as the host keeps it past the last checkpoint
 * (`tailBytes`) against the host's limit for it (`limits.tailBytes`):
 * `limitsUsage`, a port's own `limitsUsage()`, or a host's own numbers in
 * the same shape, so every host says it in the same words.
 */
export function historyWords(usage: { readonly tailBytes: number; readonly limits: { readonly tailBytes: number } }): string | undefined {
  const limit = usage.limits.tailBytes;
  const percent = percentOf(usage.tailBytes, limit);
  if (percent === undefined || percent < HISTORY_SAID_FROM) return undefined;
  const advice = "Write fewer, shorter changes until it is archived.";
  if (percent >= 100) return `This app's history is full: ${bytesWords(usage.tailBytes)} of its ${bytesWords(limit)} (${percent}%). ${advice}`;
  return `This app's history is ${bytesWords(usage.tailBytes)} of its ${bytesWords(limit)} (${percent}%). ${advice}`;
}

/** What an app holds against its limits, a line each, as `describeApp` says it. */
export function usageWords(usage: LimitsUsage): string[] {
  const of = (used: number, limit: number) => (limit > 0 ? ` (${Math.round((used / limit) * 100)}%)` : "");
  const { limits } = usage;
  return [
    `Records: ${count(usage.records)} of ${count(limits.records)}${of(usage.records, limits.records)}.`,
    `Its records and links: ${bytesWords(usage.graphBytes)} of ${bytesWords(limits.graphBytes)}${of(usage.graphBytes, limits.graphBytes)}.`,
    `The log past its last checkpoint: ${count(usage.tailOps)} of ${count(limits.tailOps)} ops, ${bytesWords(usage.tailBytes)} of ${bytesWords(limits.tailBytes)}.`,
    `One change: at most ${count(limits.perOp.primitives)} changes to records and links, and ${bytesWords(limits.perOp.bytes)}.`,
    usage.held ? "A change over these is refused whole." : "The store refuses nothing at these limits: its host has given it none to hold.",
  ];
}
