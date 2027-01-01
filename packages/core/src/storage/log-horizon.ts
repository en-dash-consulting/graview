import type { Operation } from "../ops/types.js";
import { decodeKey, decodeNumber, encodeKey, encodeNumber, type Key, type KeyRange } from "./key.js";
import { formatKey, type StoragePort, type Write } from "./port.js";
import { layout } from "./layouts.js";
import { decodeTotals, encodeTotals, json, lastGoneKey, MODULES_KEY, namedBatchKey, parsed, type LastGone, seatBatchKey } from "./kept.js";
import { heldOp } from "./suggestions-kept.js";
import { LOG_START_KEY, type LogStart } from "./log-start.js";

/*
 * THE PORT'S LOG TRIMMED BELOW A HORIZON (Graview HQ
 * feature:f-port-log-horizon). A host that copies each op of the log to an
 * archive of its own (Graview Cloud's R2) drops the ops before a seq `h`
 * once they are archived, so the port's log stops growing with the app's
 * whole history. The log then begins at `h`, as a compacted memory store's
 * log begins at its undo horizon (`store.log.horizon`): `logPage` asked from
 * before it answers from it and says where it begins, an undo of a batch
 * before it is refused in the horizon's words, and a seat's history before
 * it is the host's archive's to serve (`HistoryHost.archived`).
 *
 * What the port keeps besides the log is its checkpoint: each record with
 * who wrote its fields, who made it, what a record taken out was, whom each
 * seat was bound to, the modules on. Only S reads ops behind the horizon by
 * their seq — a suggestion's ops, a decline and the op it took back — so
 * every seq S names is pinned (`Sp`, S's format 2) and kept in place when
 * the ops around it go.
 */


/** What `PortStore.trimLog` is asked: where the host would have the log begin, and how far its archive reaches. */
export interface LogTrimAsk {
  /** The seq the host would have the log begin at: the ops before it go. */
  readonly below: number;
  /** The seq the host's archive holds every op before: the trim never passes it. */
  readonly archived: number;
  /** Seqs somebody is served at or catches up from (a published seq, a page's last seq): the trim stops at the lowest, as a checkpoint's `pins` hold it. */
  readonly pins?: readonly number[];
  /**
   * The most ops one step reads and deletes, each step its own batch, but for
   * a gesture longer than a step, which goes whole in one (an import's, say,
   * as large as it was when it was written): on a
   * SQLite port, one `DELETE … WHERE k >= ? AND k < ?` for each run of ops
   * no index pins, all in the one transaction the port's `batch` is, with
   * the puts that say where the log begins. Default 1,000.
   */
  readonly step?: number;
  /** The wall time, in milliseconds, after which this call starts no further step: a host's alarm calls again and the trim goes on from the seq kept in the port's meta. Default 1,000: a step is synchronous, and a host serving the app from one thread serves nothing else while it runs. */
  readonly budgetMs?: number;
  /** The most steps this call takes: the next call goes on from where it stopped. Default 20. Where the clock does not move inside synchronous code (a Worker's `Date.now()`), this, not `budgetMs`, is what bounds a call. */
  readonly steps?: number;
}

/** Why the horizon is where it is: what held it there. */
export type LogHeldBy = "asked" | "archived" | "undo" | "pin" | "head" | "gesture";

/** What a trim came to. */
export interface LogTrimmed {
  /** The seq the log begins at now. */
  readonly horizon: number;
  /** The seq the trim goes to: where the log begins once it is done. */
  readonly to: number;
  /** What held the horizon at `to`: the ask, the archive, core's undo horizon, a pin, or the head. A batch it would split moves it back to the batch's start; `"gesture"` where the log already begins inside that batch (a port an earlier build trimmed), which stays so until a trim may pass the whole of it. */
  readonly heldBy: LogHeldBy;
  /** Whether the log begins at `to`: false where the call stopped at its `steps` or its `budgetMs`, and the next call goes on. */
  readonly done: boolean;
  /** The ops this call deleted. */
  readonly deleted: number;
  /** The ops this call passed that S still names, kept in place behind the horizon. */
  readonly kept: number;
}


/** Where the modules the log last said are being read back from, for a port written before it kept them under their key: the seq to read down from. */
const MODULES_READ_KEY: Key = encodeKey(["meta", "modules-read"]);

/**
 * ONE STEP OF READING BACK THE MODULES THE LOG LAST SAID, for a port written
 * before it kept them under their key: at most `step` ops read down from
 * the head, or from where the last step stopped, and the set put under its
 * key once found or once the log's start is reached, before any op that
 * may say it goes. Answers whether the key is kept now.
 */
export function modulesStep(port: StoragePort, head: number, start: LogStart, step: number): boolean {
  if (port.get([MODULES_KEY])[0] !== undefined) return true;
  const kept = port.get([MODULES_READ_KEY])[0];
  const to = kept === undefined ? head : decodeNumber(kept);
  const rows = [...port.scan({ ...layout.log.between(start.seq, to), reverse: true, limit: step })];
  for (const [, value] of rows) {
    const said = parsed<Operation>(value).enabledModules;
    if (said !== undefined) {
      port.batch([{ put: MODULES_KEY, value: json(said) }, { delete: MODULES_READ_KEY }], { head });
      return true;
    }
  }
  const last = rows.at(-1);
  if (rows.length < step || !last) {
    port.batch([{ put: MODULES_KEY, value: json(null) }, { delete: MODULES_READ_KEY }], { head });
    return true;
  }
  port.batch([{ put: MODULES_READ_KEY, value: encodeNumber(decodeKey(last[0])[1] as number) }], { head });
  return false;
}

/** Where a port written before S's format 2 is being pinned from: the family of S read and the last key read of it. */
const PINNING_KEY: Key = encodeKey(["meta", "pinning"]);

/** The most ops one step reads and deletes, unless asked. */
export const LOG_TRIM_STEP = 1_000;

/** The most steps one call takes, unless asked: where the clock does not move inside synchronous code (a Worker's), this alone bounds a call. */
export const LOG_TRIM_STEPS = 20;

/** The wall time one call takes steps for, unless asked. */
export const LOG_TRIM_BUDGET_MS = 1_000;


/** The ask's numbers, held to whole seqs: one that is not refuses the trim before anything is read. */
export function checkedAsk(ask: LogTrimAsk): { readonly below: number; readonly archived: number; readonly pins: readonly number[]; readonly step: number; readonly steps: number; readonly budgetMs: number } {
  const whole = (name: string, value: unknown): number => {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new RangeError(`A trim's ${name} is a seq: a whole number, 0 or more.`);
    return value;
  };
  const below = whole("below", ask.below);
  const archived = whole("archived", ask.archived);
  const pins = (ask.pins ?? []).map((pin) => whole("pin", pin));
  const step = ask.step === undefined ? LOG_TRIM_STEP : Math.min(whole("step", ask.step) || 1, 10_000);
  const steps = ask.steps === undefined ? LOG_TRIM_STEPS : whole("steps", ask.steps);
  const budgetMs = ask.budgetMs === undefined ? LOG_TRIM_BUDGET_MS : whole("budgetMs", ask.budgetMs);
  return { below, archived, pins, step, steps, budgetMs };
}

/** Whether every seq S names is pinned: S in format 2, and no pinning of a port written before it under way. */
export function pinsKept(port: StoragePort): boolean {
  const format = port.get([formatKey("S")])[0];
  return format !== undefined && decodeNumber(format) >= 2 && port.get([PINNING_KEY])[0] === undefined;
}

/** The smallest key after `key`. */
const past = (key: Key): Key => {
  const next = new Uint8Array(key.length + 1);
  next.set(key);
  return next;
};

/**
 * ONE STEP OF PINNING A PORT WRITTEN BEFORE S'S FORMAT 2: the first says S
 * is in format 2, so a version that keeps no pins refuses the port from
 * then on, and every op this one writes pins its own; each after reads up
 * to `step` keys of a family of S that names a seq, from where the last
 * stopped, and pins each seq. Held to the head, as every batch is.
 */
export function pinningStep(port: StoragePort, head: number, step: number): void {
  const writes: Write[] = [];
  const kept = port.get([PINNING_KEY])[0];
  const format = port.get([formatKey("S")])[0];
  if (kept === undefined && (format === undefined || decodeNumber(format) < 2)) {
    writes.push({ put: formatKey("S"), value: encodeNumber(2) }, { put: PINNING_KEY, value: Uint8Array.of(0) });
    port.batch(writes, { head });
    return;
  }
  if (kept === undefined) return;
  const family = kept[0]!;
  const ranges = layout.S.seqRanges();
  const range: KeyRange = ranges[family]!;
  const from = kept.length > 1 ? past(kept.subarray(1)) : range.from;
  const rows = [...port.scan({ from, to: range.to, limit: step })];
  for (const [key, value] of rows) {
    // Sq keeps the seq as its value; S and Sd in their keys, after the text they are kept under.
    const seq = family === 2 ? decodeNumber(value) : (decodeKey(key)[2] as number);
    if (typeof seq === "number") writes.push({ put: layout.S.pinned(seq), value: new Uint8Array(0) });
  }
  const last = rows.at(-1)?.[0];
  if (rows.length >= step && last) writes.push({ put: PINNING_KEY, value: Uint8Array.of(family, ...last) });
  else if (family + 1 < ranges.length) writes.push({ put: PINNING_KEY, value: Uint8Array.of(family + 1) });
  else writes.push({ delete: PINNING_KEY });
  port.batch(writes, { head });
}

/**
 * ONE STEP OF THE TRIM: the ops from where the log begins up to `step` of
 * them, short of `to` and of the first op kept for its days, never ending
 * inside a gesture (one longer than a step is taken whole in its step, or
 * not at all where an op of it is kept for its days), deleted in one batch held to the head, but for those
 * S pins; the log's bytes taken off the app's totals where it keeps them;
 * and where the log begins now, with the time and gesture of the op before
 * it. Answers what it deleted and kept.
 */
export function trimStep(port: StoragePort, head: number, start: LogStart, to: number, step: number, keepsTotals: boolean, keptForDays: (op: Operation) => boolean): { readonly start: LogStart; readonly deleted: number; readonly kept: number; readonly held?: true } {
  const held = { start, deleted: 0, kept: 0, held: true } as const;
  // The op the log begins at, alone first: where it is kept for its days, nothing goes, and no more is read.
  const first = port.get([layout.log.entry(start.seq)])[0];
  if (first === undefined || keptForDays(parsed<Operation>(first))) return held;
  let end = Math.min(to, start.seq + step);
  let ops = [...port.scan({ ...layout.log.between(start.seq, end), limit: end - start.seq })];
  // No further than the first op kept for its days, where core's undo horizon by days is.
  const young = ops.findIndex(([, value]) => keptForDays(parsed<Operation>(value)));
  if (young === 0) return held;
  if (young > 0) {
    ops = ops.slice(0, young);
    end = start.seq + young;
  }
  // A step short of `to` ends where a gesture begins, so the log never begins inside one.
  if ((end < to || young > 0) && ops.length > 0) {
    const batches = ops.map(([, value]) => parsed<Operation>(value).batch);
    const next = port.get([layout.log.entry(end)])[0];
    const after = next === undefined ? undefined : parsed<Operation>(next).batch;
    let cut = ops.length;
    while (cut > 0 && batches[cut - 1] === (cut === ops.length ? after : batches[cut])) cut--;
    if (cut > 0) {
      ops = ops.slice(0, cut);
      end = start.seq + cut;
    } else if (young > 0) return held;
    else {
      // The window is one gesture that goes on past it: read on to its end, and take it whole only where no op of it is kept for its days and it ends by `to`.
      const batch = batches[0];
      let at = end;
      for (let more = true; more; ) {
        const page = [...port.scan({ ...layout.log.between(at, to), limit: step })];
        more = page.length === step;
        for (const row of page) {
          const op = parsed<Operation>(row[1]);
          if (op.batch !== batch) {
            more = false;
            break;
          }
          if (keptForDays(op)) return held;
          ops.push(row);
          at++;
        }
      }
      const beyond = port.get([layout.log.entry(at)])[0];
      if (at >= to && beyond !== undefined && parsed<Operation>(beyond).batch === batch) return held;
      end = at;
    }
  }
  const pinned = new Set([...port.scan({ ...layout.S.pinnedBetween(start.seq, end), limit: end - start.seq })].map(([key]) => decodeKey(key)[1] as number));
  const writes: Write[] = [];
  let run: number | undefined;
  let bytes = 0;
  let deleted = 0;
  let last: Operation | undefined;
  const forgotten = new Set<string>();
  const close = (at: number): void => {
    if (run !== undefined && at > run) writes.push({ deleteRange: layout.log.between(run, at) });
    run = undefined;
  };
  for (const [key, value] of ops) {
    const seq = decodeKey(key)[1] as number;
    if (seq === end - 1) last = parsed<Operation>(value);
    if (pinned.has(seq)) {
      close(seq);
      // Kept as a store holding it behind its horizon is handed it: its links made and broken and what it suggested, voted, accepted or took back, not what it wrote to records.
      const op = parsed<Operation>(value);
      // A suggestion's own op is kept as it was: whether it changed anything is what its decline is judged by.
      const held = op.suggests === undefined ? json(heldOp(op)) : value;
      if (held.length < value.length) {
        writes.push({ put: key, value: held });
        bytes += value.length - held.length;
      }
      continue;
    }
    run ??= seq;
    bytes += value.length;
    deleted++;
    // A batch an asker named goes with its ops: the step never ends inside a gesture.
    const batch = parsed<Operation>(value).batch;
    if (batch !== undefined && !forgotten.has(batch)) {
      forgotten.add(batch);
      // And where its seat's name for it was kept, which the batch's own entry says.
      const named = port.get([namedBatchKey(batch)])[0];
      const by = named === undefined ? undefined : parsed<{ readonly n?: string; readonly s?: string }>(named);
      if (by?.n !== undefined && by.s !== undefined) writes.push({ delete: seatBatchKey(by.n, by.s) });
      writes.push({ delete: namedBatchKey(batch) });
    }
  }
  close(end);
  // A record taken out before where the log begins now is judged as the kind it was, as a compacted store judges it (`lastGoneKey`).
  const removed = [...new Set(ops.flatMap(([, value]) => parsed<Operation>(value).primitives.flatMap((primitive) => (primitive.op === "remove-node" ? [primitive.node.id] : []))))];
  port.get(removed.map(lastGoneKey)).forEach((value, at) => {
    if (value !== undefined && parsed<LastGone>(value).s < end) writes.push({ delete: lastGoneKey(removed[at]!) });
  });
  if (keepsTotals && bytes > 0) {
    const totals = decodeTotals(port.get([layout.N.totals()])[0]);
    writes.push({ put: layout.N.totals(), value: encodeTotals({ ...totals, logBytes: Math.max(0, totals.logBytes - bytes) }) });
  }
  const now: LogStart = { seq: end, ...(last?.at !== undefined ? { at: last.at } : {}), ...(last?.batch !== undefined ? { batch: last.batch } : {}) };
  writes.push({ put: LOG_START_KEY, value: json(now) });
  port.batch(writes, { head });
  return { start: now, deleted, kept: ops.length - deleted };
}
