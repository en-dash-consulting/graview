import type { BusyMark } from "./busy-held.js";
import { assertKnownPrimitives } from "../format-error.js";
import { bareOp } from "./inverse.js";
import { Graph } from "../graph/graph.js";
import type { GraphSnapshot } from "../graph/types.js";
import type { AnySchema, NodeOfSchema } from "../schema/schema.js";
import { madeOwnPerson } from "../permissions/policy.js";
import type { Batch, Operation } from "./types.js";
import type { KeptDecline } from "./tidying.js";

/**
 * A POINT THE LOG CAN BE FOLDED FROM (FR-27): the graph as it stood, and
 * the seq of the first op that folds onto it.
 *
 * A log that spans a declaration change cannot be folded from empty under
 * the new declaration, because the ops before the change wrote the old
 * shape. So each declaration version begins an epoch: ship records one when
 * a migration runs, with the migrated graph as its base, and one for the
 * seed a store first opened on, which was never an operation. Verifying
 * folds from the last epoch, and undo does not reach back across an epoch
 * that changed the declaration.
 */
export interface Epoch {
  /** The seq of the first op folded onto `base`; every op before it is history behind the base. */
  readonly seq: number;
  /** The graph at that point. */
  readonly base: GraphSnapshot;
  /** The declaration version the epoch begins, when one is known. */
  readonly version?: number;
  /**
   * What changed to begin it, in a sentence ("migration 1→2: size words
   * become bed counts"). Present when the declaration changed; undo does
   * not cross an epoch that has one. A seed, or a store from before epochs
   * adopting what it holds, begins an epoch without one.
   */
  readonly change?: string;
  /** When it began. */
  readonly at?: string;
  /**
   * THE UNDO HORIZON (FR-23): this epoch is a checkpoint, and the ops
   * before its seq were archived. A log restored with it begins at its seq,
   * a normal open loads it and the ops after it and nothing older, and undo
   * does not reach behind it. Absent on every other epoch.
   */
  readonly horizon?: true;
  /**
   * WHO MADE EACH RECORD BEHIND IT, on a checkpoint (`horizon`): record id
   * to the id of the seat that first added it, as `recordsOf` reads the
   * log. A store opened on the checkpoint and the tail never reads the
   * archived ops, so without this an `own` sight with nothing but the log
   * to go on would forget them. Written by `store.checkpoint`, carried by
   * every adapter as part of the epoch, never served to a seat. Optional:
   * a checkpoint without it (written before it existed, or handed over
   * bare) knows its makers from the horizon on.
   */
  readonly creators?: Readonly<Record<string, string>>;
  /**
   * WHOM EACH SEAT WAS BOUND TO BEHIND IT, on a checkpoint (`horizon`, Roadmap
   * f-invite-binds-existing-person): seat to the record of the people kind,
   * a binding since ended included, so who made or touched a record is said
   * as that person after the ops that bound them went to the archive.
   * Written by `store.checkpoint`, never served to a seat. Optional: a
   * checkpoint without it knows only the bindings its graph still holds.
   */
  readonly bound?: Readonly<Record<string, string>>;
  /**
   * WHAT EACH RECORD BEHIND IT WAS, on a checkpoint (`horizon`, FR-199):
   * record id to kind, for every record made or removed before its seq that
   * its graph does not hold — the ones removed behind the horizon. A store
   * opened on the checkpoint never reads the ops that made them, so without
   * this a field still naming one names, to it, no record at all, and the
   * seat view would serve the hidden record's id to a seat that may not see
   * its kind. Written by `store.checkpoint` (`{}` when there is none),
   * carried by every adapter as part of the epoch, never served to a seat.
   * Absent on a checkpoint written before it existed: a store opened on one
   * judges an id it cannot place as a record of the kind its id names.
   */
  readonly removed?: Readonly<Record<string, string>>;
  /**
   * WHO WROTE EACH FIELD OF ITS GRAPH THAT NAMES A RECORD, on a checkpoint
   * (`horizon`, FR-199): record id to field to the seat that wrote the
   * value it holds. A seat is served its own words, so a field it wrote
   * naming a record it may not see is served as written; a store opened on
   * the checkpoint never reads the op that wrote it, and without this
   * clears it. Written by `store.checkpoint`, never served to a seat; a
   * checkpoint without it serves such a field cleared, whoever wrote it.
   */
  readonly writers?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /**
   * WHAT PEOPLE DECLINED BEHIND IT, on a checkpoint (`horizon`): what each
   * decline means (`meaningKey`) to who said it and when (`KeptDecline`,
   * `declinesIn` on `@graview/core/tidying`). The undo or the unlink that
   * said it goes to the archive with the change it took back, and without
   * this the app's own actor would make that change again the next night.
   * Written by `store.checkpoint` when there is one, carried from the
   * checkpoint before; never served to a seat. Absent (none, or written
   * before it existed), a store knows the declines its tail holds, as it did.
   */
  readonly declines?: Readonly<Record<string, KeptDecline>>;
  /**
   * THE CHANGES FROM OTHER APPS BEHIND IT, on a checkpoint (`horizon`, Graview
   * HQ feature:f-far-act-made-once-everywhere): each `far:<key>` batch to
   * what it was (`KeptFar`). A far act's door makes a key once, and reads
   * the batch to know it did; without this a key whose change went to the
   * archive would be made again. Written by `store.checkpoint`, carried from
   * the checkpoint before; never served to a seat.
   */
  readonly far?: Readonly<Record<string, KeptFar>>;
  /**
   * THE MODULES ON AT ITS SEQ, on a checkpoint (`horizon`, FR-12): the set
   * the last op before it to say one left (`enabledModules`), or the one
   * the checkpoint before it kept. The op that turned a module off goes to
   * the archive with the ops before it, and without this a store opened on
   * the checkpoint and the tail would turn every module back on. Written by
   * `store.checkpoint` when the log said a set; a store reads it when no op
   * in its tail says another. Absent (no set was ever said, or written
   * before it existed), the store's starting set stands, as it did.
   */
  readonly enabledModules?: readonly string[];
  /**
   * HOW FAR READERS WERE SERVED AT ITS SEQ, on a checkpoint (`horizon`,
   * Roadmap f-publishing-lifecycle): the `publishedThrough` of the last
   * publish before it that stands, or the one the checkpoint before it
   * kept. The publish op goes to the archive with the ops before it, and
   * without this a store opened on the checkpoint, or one whose latest
   * publish was undone, would know of no publish at all. Written by
   * `store.checkpoint` in an app that publishes, once something was.
   */
  readonly publishedThrough?: number;
  /**
   * THE RECORDS KEPT AS BUSY BEHIND IT, on a checkpoint (`horizon`): each
   * record a connection kept as Busy by a change before its seq, what of it
   * is kept so, and what it read once kept so (`BusyMark`). The change that
   * said it goes to the archive with the ops before it, and without this a
   * store opened on the checkpoint would serve what the archive holds of
   * the record as it was before. Written by `store.checkpoint`, carried from
   * the checkpoint before; never served to a seat but the owner's.
   */
  readonly keptBusy?: readonly BusyMark[];
  /**
   * WHETHER `keptBusy` IS EVERY RECORD KEPT AS BUSY BEHIND IT, on a
   * checkpoint: written by `store.checkpoint` where it read every one,
   * over a checkpoint that said so of its own. Absent on one written before
   * it, or over one that did not say it: a seat but the owner's and the
   * host's is served nothing behind an archive that begins there.
   */
  readonly keptBusyWhole?: true;
  /**
   * THE APP AS READERS WERE SERVED IT BEHIND IT, on a checkpoint
   * (`horizon`, Roadmap f-publishing-lifecycle): a checkpoint at each
   * published seq before its seq that readers are, or may again be,
   * served — the one standing there (`publishedThrough`) and the one each
   * publish in the tail goes through — oldest first, each without one of
   * its own. Readers are served the app as it stood at the last publish,
   * and undoing a publish takes them back to the one before; that past
   * folded from the log, and without this a compaction could never pass
   * the publish an undo goes back to. Written by `store.checkpoint` in an
   * app that publishes, carried by every adapter as part of the epoch,
   * never served to a seat. Absent (nothing behind it, or written before
   * it existed), readers are served what the log folds.
   */
  readonly published?: readonly Epoch[];
  /**
   * EVERY PART ABOVE WRITTEN WHERE THERE WAS SOMETHING TO KEEP, on a
   * checkpoint (`horizon`, Graview HQ feature:f-port-opens-from-checkpoint):
   * written by `store.checkpoint`, so a part absent from it kept nothing.
   * Absent on a checkpoint written before it existed, or handed over in
   * part, where a part absent may be one it never kept: a port is filled
   * from one only where its host says so (`fillFromCheckpoint`'s
   * `incomplete`).
   */
  readonly whole?: true;
}

/**
 * WHAT ONLY THE STORE KEEPS OF AN EPOCH: the parts it judges by and never
 * serves — what each record taken out behind it was, who wrote what, the
 * app as readers were served it, what people declined, whom each seat was
 * bound to, and the changes from other apps. Every epoch a seat is served,
 * and every one a host hands outside the installation, goes without them
 * (`epochForExport`). A part added to `Epoch` that only the store judges by
 * is added here.
 */
export const STORE_ONLY_EPOCH_FIELDS = Object.freeze(["removed", "writers", "published", "declines", "bound", "far"] as const);

/** One of `STORE_ONLY_EPOCH_FIELDS`. */
export type StoreOnlyEpochField = (typeof STORE_ONLY_EPOCH_FIELDS)[number];

/**
 * AN EPOCH AS IT LEAVES THE STORE: without what only the store keeps
 * (`STORE_ONLY_EPOCH_FIELDS`), and so never saying it is `whole`. What a
 * seat is served of an epoch, and what a host keeps of one in a bundle a
 * person downloads or uploads.
 */
export function epochForExport<E extends Epoch>(epoch: E): Omit<E, StoreOnlyEpochField | "whole"> {
  const out = { ...epoch } as Record<string, unknown>;
  for (const field of STORE_ONLY_EPOCH_FIELDS) delete out[field];
  delete out["whole"];
  delete out["keptBusyWhole"];
  return out as Omit<E, StoreOnlyEpochField | "whole">;
}

/** A change from another app a checkpoint kept (`Epoch.far`): its first op, who made it and for whom, and whether it was a suggestion. */
export interface KeptFar {
  readonly op: string;
  /** The author's id, as the op names it. */
  readonly author?: string;
  /** Whom the author acted for, by id. */
  readonly for?: string;
  readonly suggested?: true;
}

/**
 * WHAT A COMPACTION MOVED OUT OF THE LOG (FR-23): the ops before the
 * horizon, and the epochs before it, oldest first. An adapter keeps them
 * where a normal open does not load them (`loadArchive`), and a full export
 * puts them back in front of the tail.
 */
export interface LogArchive {
  readonly ops: readonly Operation[];
  readonly epochs: readonly Epoch[];
}

const beginsPastZero = (op: Operation): string =>
  `Op "${op.id}" has seq ${op.seq}, so the log begins at seq ${op.seq}: a log that begins past 0 begins at its undo horizon, and none was given (a checkpoint epoch, or { horizon })`;

/**
 * The append-only log. Nothing here mutates or removes an entry: an undo is
 * a new op carrying the inverse, so history is never destroyed and the log
 * doubles as an audit trail of what an agent did on your behalf.
 *
 * A LOG BEGINS AT ITS HORIZON (FR-23). Its seqs are contiguous from there:
 * from 0 for a whole log, from the checkpoint's seq for one compacted
 * behind an undo horizon, whose older ops an adapter archived.
 */
export class OperationLog {
  private ops: Operation[] = [];
  private marks: Epoch[] = [];
  private start = 0;

  /**
   * The seq the next op takes, which is how long the log is counting what
   * a compaction archived (FR-23). The log holds `length - horizon` ops.
   */
  get length(): number {
    return this.start + this.ops.length;
  }

  /**
   * THE SEQ THE LOG BEGINS AT (FR-23): 0 for a whole log, the checkpoint's
   * seq for one compacted behind an undo horizon. The ops before it are
   * archived, not here.
   */
  get horizon(): number {
    return this.start;
  }

  /** The ops this log holds, oldest first: from its horizon on. */
  all(): readonly Operation[] {
    return this.ops;
  }

  /** The ops from `seq` on; from the horizon when `seq` is behind it. */
  opsFrom(seq: number): readonly Operation[] {
    return this.ops.slice(Math.max(0, seq - this.start));
  }

  append(op: Operation): void {
    if (op.seq !== this.length) {
      throw new Error(this.length === 0 && op.seq > 0 ? beginsPastZero(op) : `Op "${op.id}" has seq ${op.seq} but the log is ${this.length} long`);
    }
    // A primitive a newer build wrote is refused here, not skipped where it is folded (`NewerFormatError`).
    assertKnownPrimitives(op);
    // Format 2 whatever wrote it: an inverse that is its primitives' own is not kept (`bareOp`).
    this.ops.push(bareOp(op));
  }

  /**
   * Restores a log and its epochs from storage, checking the sequence is
   * intact. A COMPACTED LOG (FR-23) begins at its horizon: the seq of the
   * checkpoint among `epochs` (the last one marked `horizon`), or
   * `options.horizon` for a log handed over without its base, as a client
   * hydrating on a snapshot is. Its first op must carry that seq, and no
   * epoch may be older than it. Without either, a log begins at 0.
   */
  static from(ops: readonly Operation[], epochs: readonly Epoch[] = [], options: { readonly horizon?: number } = {}): OperationLog {
    const log = new OperationLog();
    const checkpoint = [...epochs].reverse().find((epoch) => epoch.horizon);
    const horizon = options.horizon ?? checkpoint?.seq ?? 0;
    if (!Number.isInteger(horizon) || horizon < 0) throw new Error(`A log cannot begin at seq ${horizon}`);
    if (checkpoint && options.horizon !== undefined && checkpoint.seq !== options.horizon) {
      throw new Error(`A log said to begin at seq ${options.horizon} has its checkpoint at seq ${checkpoint.seq}`);
    }
    const first = ops[0];
    if (first && horizon > 0 && first.seq !== horizon) {
      throw new Error(`A log compacted at seq ${horizon} begins with op "${first.id}" at seq ${first.seq}`);
    }
    log.start = horizon;
    for (const op of ops) log.append(op);
    for (const epoch of epochs) log.markEpoch(epoch);
    return log;
  }

  /**
   * TAKES ANOTHER LOG WHOLESALE (FR-53): its ops, its epochs and its
   * horizon, checked exactly as `from` checks them, in place of what this
   * log held. For a client that resynced and takes the server's history as
   * the server has it (`Store.adopt`); like `truncate`, it is not for
   * history another store has seen. All or nothing: a log that is not
   * intact is refused and this one is as it was.
   */
  replace(ops: readonly Operation[], epochs: readonly Epoch[] = [], options: { readonly horizon?: number } = {}): void {
    const next = OperationLog.from(ops, epochs, options);
    this.ops = next.ops;
    this.marks = next.marks;
    this.start = next.start;
  }

  /** The epochs this log can be folded from, oldest first. */
  epochs(): readonly Epoch[] {
    return this.marks;
  }

  /** The checkpoint the log begins at (FR-23): the last epoch marked `horizon`, if any. */
  horizonEpoch(): Epoch | undefined {
    for (let at = this.marks.length - 1; at >= 0; at--) if (this.marks[at]!.horizon) return this.marks[at];
    return undefined;
  }

  /** The epoch the current graph folds from, if any was marked. */
  lastEpoch(): Epoch | undefined {
    return this.marks.at(-1);
  }

  /**
   * Begins an epoch at `epoch.seq`, usually the log's current length: the
   * next op folds onto `epoch.base`. Epochs are in order and none starts
   * past the end of the log.
   */
  markEpoch(epoch: Epoch): void {
    if (!Number.isInteger(epoch.seq) || epoch.seq < 0 || epoch.seq > this.length) {
      throw new Error(`An epoch at seq ${epoch.seq} starts past the end of a log ${this.length} long`);
    }
    if (epoch.seq < this.start) {
      throw new Error(`An epoch at seq ${epoch.seq} is behind the horizon at seq ${this.start}: it went to the archive with the ops before it`);
    }
    const last = this.lastEpoch();
    if (last && epoch.seq < last.seq) {
      throw new Error(`An epoch at seq ${epoch.seq} comes before the last one, at seq ${last.seq}`);
    }
    this.marks.push(epoch);
  }

  /**
   * ROLLS THE LOG BACK TO `length`, for ops that were only ever
   * provisional: an optimistic client's pending tail, cut back before the
   * server's ops land under it (`Store.rebase`). This is the one way an
   * entry leaves the log, and it is not for history: ops another store has
   * seen are undone by appending, never cut. Refuses to cut behind an epoch.
   * Returns what was cut, oldest first.
   */
  truncate(length: number): Operation[] {
    if (!Number.isInteger(length) || length < this.start || length > this.length) {
      throw new Error(`Cannot cut a log ${this.length} long back to ${length}`);
    }
    const last = this.lastEpoch();
    if (last && last.seq > length) {
      throw new Error(`Cannot cut the log back to ${length}: an epoch begins at seq ${last.seq}`);
    }
    return this.ops.splice(length - this.start);
  }

  /**
   * THE GRAPH AS IT STOOD AT `seq`, AS AN EPOCH TO FOLD FROM (FR-23): the
   * base of the last epoch at or before it, with the ops up to it folded
   * on. An epoch already at `seq` is that graph and is kept as it is,
   * declaration change and all. Marked `horizon`, so `compact` can make it
   * the undo horizon. `at` is when the last op before it was made.
   */
  checkpointAt<S extends AnySchema>(schema: S, seq: number, options: { validate?: boolean } = {}): Epoch {
    return this.foldThrough(schema, [seq], { ...options, to: seq }).checkpoints[0]!;
  }

  /**
   * ONE FOLD, STOPPING ON THE WAY (Graview HQ feature:f-large-apps-framework):
   * the checkpoint at each seq of `stops`, as `checkpointAt` makes each,
   * from a single fold — from the last epoch at or before the first stop,
   * onto each later epoch's base as it is reached, and on to `to` (the head
   * when unsaid), whose graph is returned with them. A store that verified
   * and then made a checkpoint, and one for each published seq behind it,
   * folded its tail once for each. `held` says whether any op it folded
   * was a write held as written (FR-28, `foldOp`).
   */
  foldThrough<S extends AnySchema>(schema: S, stops: readonly number[], options: { validate?: boolean; to?: number } = {}): { readonly checkpoints: readonly Epoch[]; readonly graph: Graph<S>; readonly held: boolean } {
    const to = options.to ?? this.length;
    for (const seq of [...stops, to]) {
      if (!Number.isInteger(seq) || seq < this.start || seq > this.length) {
        throw new Error(`No checkpoint at seq ${seq}: this log holds seqs ${this.start} to ${this.length}`);
      }
    }
    const sorted = [...new Set(stops)].sort((a, b) => a - b);
    if (sorted.length > 0 && sorted.at(-1)! > to) throw new Error(`No checkpoint at seq ${sorted.at(-1)}: the fold stops at seq ${to}`);
    const first = sorted[0] ?? to;
    let from = [...this.marks].reverse().find((epoch) => epoch.seq <= first);
    if (!from && this.start > 0) throw new Error(`A log compacted at seq ${this.start} does not fold from empty: fold from its checkpoint`);
    const graphOf = (epoch: Epoch | undefined) => Graph.from(schema, (epoch?.base ?? { nodes: [], edges: [] }) as GraphSnapshot<NodeOfSchema<S>>, options.validate !== undefined ? { validate: options.validate } : {});
    let graph = graphOf(from);
    const later = this.marks.filter((epoch) => epoch.seq > (from?.seq ?? 0) && epoch.seq <= to);
    const made = new Map<number, Epoch>();
    let next = 0;
    let stop = 0;
    let held = false;
    for (let seq = from?.seq ?? 0; ; seq++) {
      // An epoch here is the graph here: its base, folded on from (the last of several at one seq, as `checkpointAt` takes it).
      while (later[next]?.seq === seq) {
        graph = graphOf((from = later[next++]!));
        // What was held behind an epoch does not reach the graph past it, as `verify()` folds from the last epoch alone.
        held = false;
      }
      if (sorted[stop] === seq) {
        stop++;
        if (from?.seq === seq) made.set(seq, { ...from, horizon: true });
        else {
          const at = this.ops[seq - 1 - this.start]?.at ?? from?.at;
          made.set(seq, { seq, base: graph.snapshot(), ...(from?.version !== undefined ? { version: from.version } : {}), ...(at !== undefined ? { at } : {}), horizon: true });
        }
      }
      if (seq >= to) break;
      if (foldOp(graph, this.ops[seq - this.start]!)) held = true;
    }
    return { checkpoints: stops.map((seq) => made.get(seq)!), graph, held };
  }

  /**
   * MOVES THE UNDO HORIZON TO `checkpoint` (FR-23). The ops before its seq
   * leave the log, with the epochs before it; the checkpoint becomes the
   * first epoch, and the log begins at its seq. What left is returned,
   * oldest first, for an adapter to archive: nothing here forgets history,
   * it only stops carrying it. The graph is untouched, and still folds
   * from the checkpoint with the ops after it.
   */
  compact(checkpoint: Epoch): LogArchive {
    if (!Number.isInteger(checkpoint.seq) || checkpoint.seq < this.start || checkpoint.seq > this.length) {
      throw new Error(`Cannot compact at seq ${checkpoint.seq}: this log holds seqs ${this.start} to ${this.length}`);
    }
    const ops = this.ops.slice(0, checkpoint.seq - this.start);
    const epochs = this.marks.filter((epoch) => epoch.seq < checkpoint.seq);
    this.ops = this.ops.slice(checkpoint.seq - this.start);
    this.marks = [{ ...checkpoint, horizon: true }, ...this.marks.filter((epoch) => epoch.seq > checkpoint.seq)];
    this.start = checkpoint.seq;
    return { ops, epochs };
  }

  get(id: string): Operation | undefined {
    return this.ops.find((op) => op.id === id);
  }

  /** Ops that have not been inverted by a later op. */
  live(): Operation[] {
    const undone = this.undoneIds();
    return this.ops.filter((op) => !undone.has(op.id));
  }

  /**
   * An op stands unless a LIVE op undoes it. That one sentence is the whole
   * redo mechanism: undoing an undo makes the undo itself not live, which
   * revives its target. Undoers always follow their target, so resolving
   * from the end of the log backwards terminates in one pass.
   */
  undoneIds(): Set<string> {
    return undoneIn(this.ops);
  }

  opsInBatch(batchId: string): Operation[] {
    return this.ops.filter((op) => op.batch === batchId);
  }

  batches(): Batch[] {
    return batchesOf(this.ops, this.undoneIds());
  }

  /**
   * Rebuilds the graph by folding every op forward: from empty, or, given
   * `from`, from that epoch's base with the ops from its seq on (FR-27),
   * up to the op before seq `to` when that is given. A compacted log folds
   * only from its checkpoint or an epoch after it (FR-23).
   *
   * Each op lands as it landed when it was made: a write is judged as a
   * write (a default filled in on the way in is filled in again), an undo
   * puts back what was there. An op an older declaration accepted and this
   * one does not is HELD AS WRITTEN rather than refusing the whole history
   * (FR-28) — `validateGraph` says what no longer fits. Only an op that
   * cannot apply at all (a patch to a record that is not there) fails.
   */
  fold<S extends AnySchema>(schema: S, options: { validate?: boolean; from?: Epoch; to?: number } = {}): Graph<S> {
    const from = options.from?.seq ?? 0;
    if (from < this.start) {
      throw new Error(
        options.from
          ? `An epoch at seq ${from} is behind the horizon at seq ${this.start}: fold from the checkpoint`
          : `A log compacted at seq ${this.start} does not fold from empty: fold from its checkpoint`,
      );
    }
    const base = (options.from?.base ?? { nodes: [], edges: [] }) as GraphSnapshot<NodeOfSchema<S>>;
    const graph = Graph.from(schema, base, options.validate !== undefined ? { validate: options.validate } : {});
    const to = options.to ?? this.length;
    for (const op of this.ops.slice(from - this.start, Math.max(0, to - this.start))) foldOp(graph, op);
    return graph;
  }

  /** Serializable form for a persistence adapter. */
  toJSON(): Operation[] {
    return [...this.ops];
  }
}


/**
 * ONE OP FOLDED ONTO A GRAPH, as `fold` lands each: an undo puts back what
 * was there, a write is judged as a write, and one an older declaration
 * accepted and this one does not is held as written (FR-28) — which it
 * says, by returning true.
 */
export function foldOp<S extends AnySchema>(graph: Graph<S>, op: Operation): boolean {
  let held = false;
  if (op.undoes !== undefined) graph.applyPrimitives(op.primitives, { restoring: true });
  else {
    try {
      graph.applyPrimitives(op.primitives);
    } catch {
      graph.applyPrimitives(op.primitives, { restoring: true });
      held = true;
    }
  }
  // Each record it wrote says when, and who, as it did when the op was made (`touched.ts`).
  graph.touch(op);
  return held;
}

/**
 * What `checkUndo` reads of a log: its ops, which of them are undone, and
 * its epochs. An `OperationLog` is one; so is a log as one seat may see it.
 */
export interface LogReading {
  /** The ops it holds: from the undo horizon on, when the log was compacted (FR-23). */
  all(): readonly Operation[];
  undoneIds(): Set<string>;
  epochs(): readonly Epoch[];
}

/** The ops of a list that a live op undoes (`OperationLog.undoneIds`). */
export function undoneIn(ops: readonly Operation[]): Set<string> {
  const undoers = new Map<string, string[]>();
  for (const op of ops) {
    if (!op.undoes) continue;
    const list = undoers.get(op.undoes);
    if (list) list.push(op.id);
    else undoers.set(op.undoes, [op.id]);
  }

  const live = new Map<string, boolean>();
  for (let i = ops.length - 1; i >= 0; i--) {
    const op = ops[i]!;
    const mine = undoers.get(op.id) ?? [];
    live.set(op.id, !mine.some((id) => live.get(id) === true));
  }

  return new Set(ops.filter((op) => live.get(op.id) === false).map((op) => op.id));
}

/**
 * WHAT A GESTURE OF SEVERAL ACTS SAYS, where its caller said nothing of it:
 * each act's own sentence, once, in the order they ran — "Link A to B; Link
 * C to D" — and past three, the first two and how many more. It said the
 * first alone, so a batch that linked twelve records read in history as one
 * link (Roadmap f-lifelogics-findings).
 */
function opsSaid(ops: readonly Operation[]): string {
  const said = [...new Set(ops.map((op) => op.intent))];
  return said.length <= 3 ? said.join("; ") : `${said.slice(0, 2).join("; ")}; and ${said.length - 2} more`;
}

/** Ops grouped into the gestures they were made in, in the order each began. */
export function batchesOf(ops: readonly Operation[], undone: ReadonlySet<string>): Batch[] {
  const order: string[] = [];
  const grouped = new Map<string, Operation[]>();
  for (const op of ops) {
    const list = grouped.get(op.batch);
    if (list) list.push(op);
    else {
      grouped.set(op.batch, [op]);
      order.push(op.batch);
    }
  }
  return order.map((id) => {
    const ops = grouped.get(id) ?? [];
    const first = ops[0]!;
    // A profile's person made in passing is no part of what the gesture said, nor of what an undo takes back (`madeOwnPerson`).
    const acted = ops.length > 1 ? ops.filter((op) => !madeOwnPerson(op)) : ops;
    return {
      id,
      author: first.author,
      // What the gesture was for, when its caller said; else its ops' own sentences — every one of a few, the first two and a count of many.
      intent: first.batchIntent ?? opsSaid(acted),
      at: first.at,
      ...(first.lineage ? { lineage: first.lineage } : {}),
      ops,
      undone: acted.every((op) => undone.has(op.id)),
    };
  });
}
