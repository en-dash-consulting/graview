import { isUnset, splicedRecord } from "../graph/primitives.js";
import type { Primitive } from "../graph/primitives.js";
import type { AnyGraphNode } from "../graph/types.js";
import type { Operation } from "../ops/types.js";
import { COPY_EVERY, HISTORY_FROM, historyKnownWhole, historyWholeAt, keepLinkMoment, keepMoments, keepTrail, SNAPSHOT_ORDER_AT, type KeptCopy, type KeptMoment } from "./history-kept.js";
import { decodeKey, decodeNumber, encodeNumber, type Key } from "./key.js";
import { decodeRecord, parsed, Pending, wroteGoneKey, type KeptRecord, type Wrote } from "./kept.js";
import { layout } from "./layouts.js";
import { logStartOf } from "./log-start.js";
import { holdMigrationWritesOver } from "./migration-hold.js";
import { takeBackMoment } from "./moment-back.js";
import { keptHead, type StoragePort, type Write } from "./port.js";
import { actingAs } from "../permissions/policy.js";
import type { Principal } from "../permissions/types.js";

/*
 * A PORT'S HISTORY BUILT AGAIN BELOW WHERE IT BEGINS (Graview HQ
 * feature:f-port-history-rebuilt-after-rollback). The moments a page of the
 * history is judged on (`layout.H`) are whole from `HISTORY_FROM` to the
 * head; a version that could not tell they were whole at the head (0.4.16
 * and older over a port 0.4.17 wrote, which moves no mark) begins them again
 * at its own next change, and a build that keeps no history leaves a change
 * without any. The rows below are still in the port, and the log with them
 * where no trim took it, so the history can reach further back than
 * `HISTORY_FROM` says.
 *
 * The steps walk down from where the moments are whole, one change at a
 * time: a change whose trail is kept (`layout.H.trail`, written with its
 * moments in one batch) kept them all; a change without one is read from the
 * log and its moments written as the store writes them (`keepMoments`), from
 * the records it touched as they stood just after it, which the moments
 * above it already say, each of its primitives taken back as the store in
 * memory takes it back. Each step lowers `HISTORY_FROM` only to a change
 * whose moments, and every one above it, are kept, in a batch held to the
 * head it read: a change written meanwhile is refused nothing, and the step
 * is refused and taken again. Where the log is trimmed, or a change cannot
 * be written again, the steps stop there and say so.
 */

/** Why the history reaches no further back than it does. */
export type HistoryGapReason =
  /** The log begins there: the changes before it were trimmed, their moments with them. */
  | "log-start"
  /** The change before it is not in the log, though the log begins further back. */
  | "change-missing"
  /** The change before it kept no moments, and who had written a record it changed or took out cannot be said from what the port keeps. */
  | "writers-unknown";

/** Where the history stops short of seq 0, and why. */
export interface HistoryGap {
  /** The first seq the history reaches: no change before it is judged on its moments. */
  readonly seq: number;
  readonly reason: HistoryGapReason;
  /** The same, in words a host may show its staff. */
  readonly words: string;
}

/** What one step of building the history again did (`stepHistoryRebuild`). */
export interface HistoryRebuildStep {
  /** Whether the history reaches as far back as it can: another step changes nothing until the port is written again. */
  readonly done: boolean;
  /** The seq the history reaches back to now: where the moments are whole from (`momentsFrom`), or where the log begins where that is later; the head where they are not whole up to it. */
  readonly from: number;
  /** The head the step read. */
  readonly head: number;
  /** The changes this step found their moments kept for. */
  readonly checked: number;
  /** The changes this step wrote the moments of again, from the log. */
  readonly rewritten: number;
  /** About how many rows it read. */
  readonly read: number;
  /** Where the history stops short of seq 0, once `done`; none where it reaches back to the first change. */
  readonly stopped?: HistoryGap;
}

const encoder = new TextEncoder();

/** How many rows a step reads at most, and how long it reads, unless the host says (as `stepIndexRebuild`). */
const STEP_ROWS = 1000;
const STEP_WALL_MS = 1000;
/** How many trails a step reads at a time. */
const TRAIL_PAGE = 100;

/**
 * ONE STEP OF BUILDING A PORT'S HISTORY AGAIN BELOW WHERE IT BEGINS: from
 * where the moments are whole (the head, where they are not whole up to
 * it), down the log, for at most about `limit` rows and `wallMs` (looking at
 * `now` between changes), each change's moments found kept or written again
 * from the log, and `HISTORY_FROM` moved down to the last change they are
 * whole from, in batches held to the head the step read. A port whose
 * history is whole from the start of its log answers `done` and writes
 * nothing. A host takes steps between requests, as `stepIndexRebuild`'s;
 * one a change got ahead of throws `StorageHeadMovedError`, keeping what its
 * earlier batches wrote, and is taken again.
 *
 * Where a change written again took nothing out of the order a fingerprint
 * reads (`layout.Z`), that order is not said whole across it: built again
 * (`stepSnapshotOrder`) before a fingerprint is taken.
 */
export function stepHistoryRebuild(port: StoragePort, { limit = STEP_ROWS, wallMs = STEP_WALL_MS, now = Date.now }: { readonly limit?: number; readonly wallMs?: number; readonly now?: () => number } = {}): HistoryRebuildStep {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError(`A step reads at least one row, not ${String(limit)}.`);
  if (!(wallMs > 0)) throw new RangeError(`A step reads for some time, not ${String(wallMs)} ms.`);
  // Nothing is built over a port while a change to the app holds its writes.
  holdMigrationWritesOver(port);
  const started = now();
  const head = keptHead(port);
  const start = Math.min(head, logStartOf(port).seq);
  const whole = historyWholeAt((keys) => port.get(keys), head);
  // Every change from `from` to the head kept its moments: what `HISTORY_FROM` says once written.
  let from = whole ?? head;
  let written = whole;
  let checked = 0;
  let rewritten = 0;
  let read = 2;
  const settle = (writes: readonly Write[] = []): void => {
    if (writes.length === 0 && from >= (written ?? head)) return;
    port.batch([...writes, { put: HISTORY_FROM, value: encodeNumber(from) }], { head });
    written = from;
  };
  const answer = (stopped?: Omit<HistoryGap, "words">): HistoryRebuildStep => {
    settle();
    const at = written ?? head;
    const gap = stopped ?? (at <= start && start > 0 ? { seq: start, reason: "log-start" as const } : undefined);
    return { done: stopped !== undefined || at <= start, from: Math.max(at, start), head, checked, rewritten, read, ...(gap ? { stopped: { ...gap, words: gapWords(gap) } } : {}) };
  };
  for (let first = true; from > start && (first || (read < limit && now() - started < wallMs)); first = false) {
    const page = Math.max(1, Math.min(TRAIL_PAGE, from - start, limit - read));
    const seqs = Array.from({ length: page }, (_, at) => from - 1 - at);
    const trails = port.get(seqs.map((seq) => layout.H.trail(seq)));
    read += page;
    for (const [at, seq] of seqs.entries()) {
      if (trails[at] !== undefined) {
        from = seq;
        checked++;
        continue;
      }
      const [entry] = port.get([layout.log.entry(seq)]);
      read++;
      const op = entry === undefined ? undefined : parsed<Operation>(entry);
      if (op?.seq !== seq) return answer({ seq: from, reason: "change-missing" });
      const again = momentsAgain(port, op, start);
      read += again.read;
      if (again.writes === undefined) return answer({ seq: from, reason: "writers-unknown" });
      from = seq;
      rewritten++;
      // A change written again kept nothing of the fingerprint's order: an order made before it is no longer said whole once the moments reach past it (`snapshotOrderWholeIn`).
      const [ordered] = port.get([SNAPSHOT_ORDER_AT]);
      read++;
      settle([...again.writes, ...(ordered !== undefined && decodeNumber(ordered) <= seq ? [{ delete: SNAPSHOT_ORDER_AT }] : [])]);
      // A step that wrote a change again looks at its budget before the next.
      if (read >= limit || now() - started >= wallMs) break;
    }
  }
  return answer();
}

function gapWords(gap: Omit<HistoryGap, "words">): string {
  switch (gap.reason) {
    case "log-start":
      return `The history reaches back to seq ${gap.seq}, where the log begins: the changes before it were trimmed.`;
    case "change-missing":
      return `The history reaches back to seq ${gap.seq}: the change before it is not in the log, so nothing before it can be judged where it stood.`;
    case "writers-unknown":
      return `The history reaches back to seq ${gap.seq}: the change before it kept no history, and who wrote a record it changed or took out cannot be said from what the port keeps.`;
  }
}

/** A group whose records are as they stood just before one change: what the store's own moments are written from. */
class RecordsBefore extends Pending {
  constructor(
    port: StoragePort,
    private readonly before: ReadonlyMap<string, KeptRecord | undefined>,
  ) {
    super(port);
  }

  override record(id: string): KeptRecord | undefined {
    return this.before.get(id);
  }
}

/** The kinds of row a change's moments are written as again: never a record's copy or its count to the next (`layout.H.copy`, `layout.H.since`), which belong to its latest changes. */
const MOMENT_ROWS = new Set(["H", "Hr", "Hl", "Hn", "Hs", "Hq", "Hx"]);
/** Rows that say the last change to say a string or splice a record's text: written again only where no later change did. */
const LAST_SAID = new Set(["Hn", "Hs"]);

/**
 * THE MOMENTS OF A CHANGE THAT KEPT NONE, written as the store writes them:
 * each record it touched as it stood just before it, from the record as it
 * stood just after it (the moments above it say that) with its primitives
 * taken back as the store in memory takes them back, and its links as it
 * made or broke them. Answers no writes where who wrote a record it took out
 * cannot be said.
 */
function momentsAgain(port: StoragePort, op: Operation, start: number): { readonly writes?: readonly Write[]; readonly read: number } {
  let read = 0;
  const before = new Map<string, KeptRecord | undefined>();
  // Each record's primitives, once, in the op's order: an import's thousands are each taken back once.
  const touched = new Map<string, Primitive[]>();
  for (const primitive of op.primitives) {
    const id = primitive.op === "add-node" || primitive.op === "remove-node" ? primitive.node.id : primitive.op === "patch-node" || primitive.op === "splice-text" ? primitive.id : undefined;
    if (id === undefined) continue;
    let own = touched.get(id);
    if (!own) touched.set(id, (own = []));
    own.push(primitive);
  }
  // A copy of a record as it stood, where the changes back to the nearest above are a copy's worth: what keeps this rebuild's reads, and a page's, at most `COPY_EVERY` changes a record.
  const copies: Write[] = [];
  for (const [id, own] of touched) {
    const after = recordAfter(port, id, op.seq + 1);
    read += after.read;
    let node: AnyGraphNode | undefined = after.node;
    // Taken back as the store in memory takes each primitive back; a record taken out is read with its id and kind first, as the port keeps one.
    for (let at = own.length - 1; at >= 0; at--) {
      const one = own[at]!;
      if (one.op === "add-node" || one.op === "remove-node") node = one.op === "add-node" ? undefined : (Object.assign({ id: one.node.id, kind: one.node.kind }, one.node) as AnyGraphNode);
      else if (one.op === "patch-node" && node) node = patched(node, one.before);
      else if (one.op === "splice-text" && node) node = splicedRecord(node, one, true);
    }
    if (!node) {
      before.set(id, undefined);
      continue;
    }
    // Who had written its fields: as just after the change, less the change's own writes; for a record it took out, as the removal kept them.
    let wrote: Wrote | undefined | null = after.wrote;
    if (!after.node) {
      const gone = wroteWhenTakenOut(port, id, op.seq, start);
      read += gone.read;
      wrote = gone.wrote;
    }
    const lookedUp = { read: 0 };
    const unwritten = wrote === null ? null : withoutWritesOf(wrote, op.id, (field) => writerInTheLog(port, id, field, op.seq, start, lookedUp));
    read += lookedUp.read;
    if (unwritten === null) return { read };
    before.set(id, { node, rank: "", seq: 0, ...(unwritten ? { wrote: unwritten } : {}) });
    if (after.changes + 1 >= COPY_EVERY) copies.push({ put: layout.H.copy(id, op.seq), value: encoder.encode(JSON.stringify({ n: node, ...(unwritten ? { w: unwritten } : {}) } satisfies KeptCopy)) });
  }
  const pending = new RecordsBefore(port, before);
  // Whole from the change after it, which is what lets it be written: nothing is read or written of where the moments begin.
  historyKnownWhole(pending, op.seq);
  keepMoments(pending, op);
  for (const primitive of op.primitives) {
    // As the walk back takes a link back: one it made did not stand before it, one it broke did. One its removal of a record took with it is kept by nothing either way: no version before says it stood.
    if (primitive.op === "add-edge") keepLinkMoment(pending, op.seq, primitive.edge, false);
    else if (primitive.op === "remove-edge") keepLinkMoment(pending, op.seq, primitive.edge, true);
  }
  keepTrail(pending, op.seq);
  const writes = pending.writes().filter((write) => "put" in write && MOMENT_ROWS.has(decodeKey(write.put)[0] as string));
  // A string said, or a text spliced, by a later change keeps that change's seq.
  const said = writes.filter((write): write is Extract<Write, { put: Key }> => "put" in write && LAST_SAID.has(decodeKey(write.put)[0] as string));
  const later = new Set<Key>();
  if (said.length > 0) {
    read += said.length;
    for (const [at, value] of port.get(said.map((write) => write.put)).entries()) if (value !== undefined && decodeNumber(value) > op.seq) later.add(said[at]!.put);
  }
  return { writes: [...writes.filter((write) => !("put" in write) || !later.has(write.put)), ...copies], read: read + pending.read };
}

/** A record with a patch's fields as they were before it. */
function patched(node: AnyGraphNode, fields: Readonly<Record<string, unknown>>): AnyGraphNode {
  const next: Record<string, unknown> = { ...node };
  for (const [key, value] of Object.entries(fields)) {
    if (isUnset(value)) delete next[key];
    else next[key] = value;
  }
  return next as AnyGraphNode;
}

/** A record as it stood just before op `seq`, and who had written its fields, from the nearest copy kept at or after it or the record now, each of its moments between taken back. */
function recordAfter(port: StoragePort, id: string, seq: number): { readonly node?: AnyGraphNode; readonly wrote?: Wrote; readonly read: number; /** The changes taken back: those between it and the nearest copy above, or the record now. */ readonly changes: number } {
  const [copied] = [...port.scan({ ...layout.H.copiesFrom(id, seq), limit: 1 })];
  const copy = copied ? parsed<KeptCopy>(copied[1]) : undefined;
  const [kept] = copy ? [undefined] : port.get([layout.records.entry(id)]);
  const record = kept === undefined ? undefined : decodeRecord(kept);
  const start = copy ? { n: copy.n, w: copy.w } : { n: record?.node, w: record?.wrote };
  let node: Record<string, unknown> | undefined = start.n ? { ...start.n } : undefined;
  const wrote: Record<string, Wrote[string]> = { ...(start.w ?? {}) };
  const changes = copied ? layout.H.momentsBetween(id, seq, decodeKey(copied[0])[2] as number) : layout.H.momentsFrom(id, seq);
  let taken = 0;
  for (const [, value] of port.scan({ ...changes, reverse: true, limit: Number.MAX_SAFE_INTEGER })) {
    taken++;
    node = takeBackMoment(id, node, wrote, parsed<KeptMoment>(value));
  }
  return { ...(node ? { node: node as AnyGraphNode } : {}), ...(Object.keys(wrote).length > 0 ? { wrote } : {}), read: 2 + taken, changes: taken };
}

/**
 * Who had written a record's fields when op `seq` took it out, from what the port keeps: the removal's own row, where nothing made the
 * record again since (`wroteGoneKey`); or, where a change since made it again, that record's writers less that change's own. `null` where
 * neither says.
 */
function wroteWhenTakenOut(port: StoragePort, id: string, seq: number, start: number): { readonly wrote: Wrote | undefined | null; readonly read: number } {
  const [next] = [...port.scan({ ...layout.H.momentsFrom(id, seq + 1), limit: 1 })];
  if (!next) {
    const [gone] = port.get([wroteGoneKey(id)]);
    return { wrote: gone === undefined ? undefined : parsed<Wrote>(gone), read: 2 };
  }
  const made = decodeKey(next[0])[2] as number;
  const moment = parsed<KeptMoment>(next[1]);
  const [trail] = port.get([layout.H.trail(made)]);
  if (moment.p[0]?.[0] !== "a" || trail === undefined) return { wrote: null, read: 3 };
  const after = recordAfter(port, id, made + 1);
  if (!after.node) return { wrote: null, read: 3 + after.read };
  const lookedUp = { read: 0 };
  const wrote = withoutWritesOf(after.wrote, parsed<{ readonly q: string }>(trail).q, (field) => writerInTheLog(port, id, field, made, start, lookedUp));
  return { wrote, read: 3 + after.read + lookedUp.read };
}

/**
 * Who had written each field before op `opId`, from who had just after it: its own writes taken off. A field whose every kept writer it was,
 * the one before let go (`c`), is asked of `before`; `null` where that cannot say.
 */
function withoutWritesOf(wrote: Wrote | undefined, opId: string, before: (field: string) => Wrote[string] | null): Wrote | undefined | null {
  if (!wrote) return undefined;
  const out: Record<string, Wrote[string]> = {};
  for (const [field, entry] of Object.entries(wrote)) {
    const e = entry.e.filter(([one]) => one !== opId);
    if (e.length === entry.e.length) out[field] = entry;
    else if (e.length > 0) out[field] = { e, ...(entry.c ? { c: 1 as const } : {}) };
    else if (entry.c) {
      const found = before(field);
      if (found === null) return null;
      out[field] = found;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** How far down the log a field's last writer is looked for, where the port let it go. */
const WRITER_LOOKBACK = 64;

/**
 * Who last wrote a record's field before op `below`, read from the log: the nearest change below it that wrote the field, as the store keeps
 * its writer (`wroteBy`), the ones before it let go. `null` where that cannot be said: no such change within `WRITER_LOOKBACK` of it above
 * where the log begins, one that made or took out the record without writing it, or an undo, whose writer turns on what it took back.
 */
function writerInTheLog(port: StoragePort, id: string, field: string, below: number, start: number, spent: { read: number }): Wrote[string] | null {
  for (let seq = below - 1; seq >= Math.max(start, below - WRITER_LOOKBACK); seq--) {
    const [entry] = port.get([layout.log.entry(seq)]);
    spent.read++;
    if (entry === undefined) return null;
    const op = parsed<Operation>(entry);
    for (let at = op.primitives.length - 1; at >= 0; at--) {
      const one = op.primitives[at]!;
      const writes =
        (one.op === "patch-node" && one.id === id && field in one.after && !isUnset(one.after[field])) || (one.op === "splice-text" && one.id === id && one.field === field) || (one.op === "add-node" && one.node.id === id && field in one.node);
      if (writes) return op.undoes === undefined ? { e: [[op.id, actingAs(op.author as Principal).id ?? null]], c: 1 } : null;
      if ((one.op === "add-node" || one.op === "remove-node") && one.node.id === id) return null;
    }
  }
  return null;
}
