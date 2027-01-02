import { everBound } from "../seen.js";
import { holdsBusy, LENT } from "../ops/busy-held.js";
import { busyPieceFor, type BusyPiece } from "../serving-part.js";
import type { BusyMark } from "../ops/busy-held.js";
import { Graph } from "../graph/graph.js";
import { type VerifyResult, sameSnapshot, verifyFold } from "../integrity.js";
import type { Epoch } from "../ops/log.js";
import type { Operation } from "../ops/types.js";
import { DECLINES } from "../ops/tidying.js";
import { namesUnseen } from "../ops/withheld.js";
import { writersBehind } from "../ops/writers.js";
import { behind, recordsOf } from "../permissions/sight.js";
import type { AnySchema } from "../schema/schema.js";
import { linkedRelations } from "../schema/linked.js";
import { PUBLISHING, onPublish } from "../publish.js";
import { FORMATS } from "../format-error.js";
import { formatStamp } from "../formats.js";
import type { CompactOptions, Store } from "../store.js";
import { FAR_KEPT, LINK_WRITERS, given, ownBatchCount } from "./common.js";

/*
 * HISTORY AND THE LOG: what the log holds past its horizon, a fold proved
 * against the graph (`verify`), and the checkpoints and compaction that
 * move the horizon on (`checkpoint`, `compact`). Each is a
 * `Store` method, moved here whole, its `this` the store.
 */

export const LOG_METHODS = {
  /**
   * Winds the default op and batch counters past the ids of `ops`, and past
   * the horizon (FR-23). EVERY PATH THAT TAKES OPS CALLS IT (FR-204): the
   * constructor and `adopt` with the whole log, `receive`, `rebase` and
   * `append` with the ops they took. A store opened on part of a log that
   * received the rest went on minting from where the part ended, and named
   * its next change with an id the rest held: undoing one of the pair
   * undid both, a client dropped the second as already known, and a backup
   * holding both could not be imported.
   *
   * THE BATCH COUNTER COUNTS ONLY ITS OWN BATCHES: `<kind>:<tag>:<n>` under
   * this store's tag, `n` as wide as a server takes from a client (up to
   * 12 digits), the only ones its next could be named as. A batch named
   * otherwise — another client's, a host's, a withheld op's
   * `withheld:<16 hex>` — never collides with one it mints, and the digits
   * that end it are not a count.
   *
   * THE OP COUNTER COUNTS ONLY IDS OF THE SHAPE IT MINTS: `op<n>`, `n` up
   * to 15 digits (`op<tag>-<n>` once it mints under a tag of its own), so a
   * count stays an exact integer. An id named otherwise — a host's own,
   * another writer's — is never one it mints, whatever digits end it. Each
   * counter, once as high as it goes, mints on under a tag drawn again.
   */
  countPast<S extends AnySchema>(this: Store<S>, ops: readonly Operation[]): void {
    const opShape = this.opTag === undefined ? /^op(\d{1,15})$/ : new RegExp(`^op${this.opTag}-(\\d{1,15})$`);
    const opCount = (id: unknown): number => {
      const digits = typeof id === "string" ? opShape.exec(id) : null;
      return digits ? Number(digits[1]) : 0;
    };
    for (const op of ops) {
      this.counter = Math.max(this.counter, ownBatchCount(this.batchTag, op.batch));
      this.opCount = Math.max(this.opCount, opCount(op.id));
    }
    // Behind an undo horizon (FR-23) are ids the log no longer holds: count on past them all.
    if (this.log.horizon > 0) this.opCount = Math.max(this.opCount, this.log.length);
  },

  verify<S extends AnySchema>(this: Store<S>): VerifyResult {
    const from = this.log.lastEpoch();
    return verifyFold(this.schema, this.log.opsFrom(from?.seq ?? 0), this.graph.snapshot(), {
      validate: this.validate,
      ...(from ? { base: from.base } : {}),
    });
  },

  checkpoint<S extends AnySchema>(this: Store<S>, options: CompactOptions = {}): Epoch | undefined {
    const ops = this.log.all();
    let seq: number;
    if (options.seq !== undefined) seq = options.seq;
    else {
      const byOps = this.log.length - (options.keepOps ?? 1000);
      const now = Date.parse(options.now ?? this.now());
      const cutoff = now - (options.keepDays ?? 90) * 86_400_000;
      const kept = ops.find((op) => Date.parse(op.at) > cutoff);
      const byDays = kept ? kept.seq : this.log.length;
      seq = Math.min(byOps, byDays);
    }
    // Never past a seq somebody is served at: a reader's past (`pastOf`) folds from the log, so the lowest pin is the furthest it goes.
    // Readers of an app that publishes are served the app as each publish behind it left it, which it keeps (`published`, Roadmap
    // f-publishing-lifecycle); before the first publish — or with nothing loaded to say one — they are served where the log begins.
    const readers = onPublish(this.publishing) && this.publishedSeq === undefined ? [0] : [];
    const pinned = [...(options.pins ?? []), ...readers].filter((pin) => Number.isInteger(pin));
    if (pinned.length > 0) seq = Math.min(seq, ...pinned);
    const format = options.format ?? FORMATS.snapshot;
    if (!Number.isInteger(format) || format < 1 || format > FORMATS.snapshot) {
      throw new RangeError(`Cannot write a checkpoint in snapshot format ${String(format)}: this build writes formats 1 to ${FORMATS.snapshot}.`);
    }
    // Never past the head or behind the horizon, and never inside a gesture: back to where the batch it would split began.
    const settled = (asked: number): number => {
      let at = Math.min(Math.max(asked, this.log.horizon), this.log.length);
      while (at > this.log.horizon && at < this.log.length && ops[at - this.log.horizon]!.batch === ops[at - 1 - this.log.horizon]!.batch) at--;
      return at;
    };
    seq = settled(seq);
    if (seq <= this.log.horizon) return undefined;
    // Verified on the way: the fold that makes it runs on to the head, where it is compared with the graph held (`folded`).
    let checkpoint = this.checkpointWithPublished(seq, true);
    /*
     * READABLE AS THE FORMAT ASKED FOR (FR-31): a checkpoint keeping the app as readers are served at a seq behind it
     * (`published`) is snapshot format 2, which a build before it would misread (`formatStamp`). Asked for format 1,
     * the horizon is held at the earliest such seq instead — and again where that lands past another — until the stamp
     * says 1; the checkpoint's seq says where it stopped, and none is made when that is the horizon already.
     */
    while (formatStamp(checkpoint).formats.snapshot > format) {
      seq = settled(Math.min(...checkpoint.published!.map((kept) => kept.seq)));
      if (seq <= this.log.horizon) return undefined;
      checkpoint = this.checkpointWithPublished(seq);
    }
    return checkpoint;
  },

  /**
   * The checkpoint at `seq`, and the app as readers were served it at each published seq behind it they may be served
   * again: folded here where the log still holds it, carried from the checkpoint before where it does not, so a horizon
   * past old publishes loses none.
   */
  checkpointWithPublished<S extends AnySchema>(this: Store<S>, seq: number, verify = false): Epoch {
    const carried = this.log.horizonEpoch()?.published ?? [];
    const behind = PUBLISHING.behind?.(this, seq) ?? [];
    const folded = this.folded([...behind.filter((at) => at >= this.log.horizon), seq], verify);
    const published = behind.flatMap((at) => (at >= this.log.horizon ? [this.epochAt(at, folded.get(at)!)] : carried.filter((one) => one.seq === at)));
    return { ...this.epochAt(seq, folded.get(seq)!), ...(published.length > 0 && { published }) };
  },

  /**
   * THE GRAPH AT EACH OF `stops`, FROM ONE FOLD (Graview HQ
   * feature:f-large-apps-framework). Verifying, the fold runs on to the head
   * and is compared with the graph held: that compare is `verify()`, and
   * only where the two part is the log folded again, by `verify()` itself,
   * for its words. A store verified this way and compacted at what the fold
   * made, with nothing written since, still folds to the graph it holds, so
   * the next checkpoint folds only as far as its stops.
   */
  folded<S extends AnySchema>(this: Store<S>, stops: readonly number[], verify: boolean): ReadonlyMap<number, Epoch> {
    const head = verify && !this.headStillFolds();
    let made: { readonly checkpoints: readonly Epoch[]; readonly graph: Graph<S>; readonly held: boolean };
    try {
      made = this.log.foldThrough(this.schema, stops, { validate: this.validate, ...(head ? {} : { to: Math.max(...stops) }) });
    } catch (error) {
      if (head) this.mustVerify();
      throw error;
    }
    if (head) {
      // A write held as written (FR-28) is one `verify()` does not fold: the store is judged in its words, as it always was.
      if (!made.held && sameSnapshot(made.graph.snapshot(), this.graph.snapshot())) this.foldedHead = { length: this.log.length, last: this.log.opsFrom(this.log.length - 1).at(-1), revision: this.graph.revision, epochs: [...this.log.epochs()], bases: new Map() };
      else {
        this.foldedHead = undefined;
        this.mustVerify();
      }
    }
    if (verify) for (const checkpoint of made.checkpoints) this.foldedHead?.bases.set(checkpoint.base, checkpoint.seq);
    return new Map(stops.map((seq, at) => [seq, made.checkpoints[at]!]));
  },

  /** The checkpoint at `seq`, which the log holds, from the graph `folded` there, and what it keeps of the ops behind it — but for the published seqs behind it. */
  epochAt<S extends AnySchema>(this: Store<S>, seq: number, folded: Epoch): Epoch {
    const ops = this.log.all();
    // What the store keeps of who made what and what was removed is written here, from the log, never carried over from an epoch.
    const { creators: _creators, removed: _removed, writers: _writers, published: _published, declines: _declines, bound: _bound, far: _far, whole: _whole, keptBusy: _busy, keptBusyWhole: _busyWhole, ...checkpoint } = folded;
    /*
     * Who made each record behind it, so a store opened on it still knows (an `own` sight reads the log for it);
     * what each record removed behind it was, so a field naming one is still judged as naming it; and who wrote
     * each field naming a record, so a seat is still served its own words past the horizon (FR-55, FR-199).
     */
    const base = new Set(checkpoint.base.nodes.map((node) => node.id));
    const { creators, removed } = behind(this.log, seq, (id) => base.has(id));
    const records = recordsOf(this.log);
    // A kind's relations to other apps read once for the kind, not once for each of its records.
    const relations = new Map<string, ReadonlyMap<string, unknown>>();
    const relationsOf = (kind: string) => relations.get(kind) ?? relations.set(kind, linkedRelations(this.schema.tryDefinition(kind) as never)).get(kind)!;
    const writers = writersBehind(this.log, seq, checkpoint.base.nodes, (value, node, field) => relationsOf(node.kind as string).has(field) || namesUnseen(value, (id) => !base.has(id) && records.kindOf(id) === undefined));
    // Who wrote each link to another app, link by link, where the module that reads them is loaded (`@graview/core/linked`, wherever links are served).
    const linkWriters = LINK_WRITERS.behind?.(this as never, checkpoint.base.nodes);
    if (linkWriters) for (const [id, wrote] of Object.entries(linkWriters)) (writers as Record<string, Record<string, string>>)[id] = { ...(writers as Record<string, Record<string, string>>)[id], ...wrote };
    const kept = (map: object | undefined) => map && Object.keys(map).length > 0;
    // What is kept as Busy goes behind it with the ops that kept it so, read through `@graview/core/serving/busy` (`busyPieceFor`).
    // Each record as the ops behind it keep it, one kept again after it too; and what the store was lent, behind it.
    const holds = holdsBusy(this);
    const busyPart = holds ? busyPieceFor(this) : undefined;
    const busyBehind = busyPart ? busyMarksBehindOf(busyPart, this as unknown as Store<AnySchema>, seq) : [];
    // Whether those are every record kept so behind it: read, over a checkpoint that said its own were (`keptBusyWhole`).
    // Not where the store was lent a mark through it or later: what that mark stands for behind it is read from no op.
    const busyWhole = (!holds || (busyPart !== undefined && !lentPast(busyPart, this as unknown as Store<AnySchema>, seq))) && (this.log.horizon === 0 || this.log.horizonEpoch()?.keptBusyWhole === true);
    // What people declined, so the undo or unlink that said it can go to the archive and the actor still not make it again.
    const carried = this.log.horizonEpoch()?.declines;
    const declines = DECLINES.kept ? DECLINES.kept(ops, this.actMeanings(), carried) : carried;
    // Each change from another app behind it, so its key is still made once (`far:<key>`).
    const far = FAR_KEPT.behind ? FAR_KEPT.behind(ops.slice(0, seq - this.log.horizon), this.log.horizonEpoch()?.far) : this.log.horizonEpoch()?.far;
    /*
     * The modules on at its seq and how far readers were served there, which the ops before it said and which go to the
     * archive with them: so a module off stays off (FR-12) and a store whose publish ops were archived still knows what
     * stood published (Roadmap f-publishing-lifecycle).
     */
    return {
      ...checkpoint,
      ...(kept(creators) && { creators }),
      // Whom each seat was bound to, ended bindings too: who made or touched a record is still said as the person (`touchesRebound`).
      ...(this.schema.definitions.some((definition) => (definition as { readonly people?: boolean }).people === true) && kept(Object.fromEntries(everBound(this as never))) && { bound: Object.fromEntries(everBound(this as never)) }),
      ...(removed && { removed }),
      ...(kept(writers) && { writers }),
      ...(kept(declines) && { declines }),
      ...(kept(far) && { far }),
      ...given("enabledModules", ops.slice(0, seq - this.log.horizon).reverse().find((op) => op.enabledModules)?.enabledModules ?? this.log.horizonEpoch()?.enabledModules),
      ...given("publishedThrough", PUBLISHING.seq?.(this, seq)),
      // Each record kept as Busy by a change behind it, so what the archive holds of it is still served as it read once kept so.
      ...(busyBehind.length > 0 && { keptBusy: busyBehind }),
      ...(busyWhole && { keptBusyWhole: true as const }),
      // Every part above written where there was something to keep: one absent kept nothing. Not where what was removed behind it is not known (a store opened on a checkpoint that did not keep it).
      ...(removed && { whole: true as const }),
    };
  },
} satisfies Pick<Store<AnySchema>, "countPast" | "verify" | "checkpoint" | "checkpointWithPublished" | "folded" | "epochAt">;

/**
 * THE MARKS A CHECKPOINT AT `seq` CARRIES: each record the ops behind it
 * keep as Busy, as they keep it — a record kept so again after it too is
 * carried as it was kept behind it, since the change after it may keep
 * less — and each mark the store was lent whose change is behind it.
 */
function busyMarksBehindOf(part: BusyPiece, store: Store<AnySchema>, seq: number): BusyMark[] {
  const log = store.log;
  const behind = new Map(part.busyMarksBehind(part.busyMarksIn({ all: () => log.all().slice(0, Math.max(0, seq - log.horizon)), epochs: () => log.epochs().filter((epoch) => epoch.seq <= seq) }), seq).map((mark) => [mark.id, mark]));
  for (const mark of lentMarks(part, store).values()) if (mark.through < seq) behind.set(mark.id, joined(behind.get(mark.id), mark));
  return [...behind.values()];
}

/** The marks a store was lent, as lent (`lendBusyMarks`, `lendBusyOf`). */
function lentMarks(part: BusyPiece, store: Store<AnySchema>): ReadonlyMap<string, BusyMark> {
  const given = LENT.get(store);
  if (!given) return new Map();
  return given instanceof Map ? (given as ReadonlyMap<string, BusyMark>) : part.busyMarksOf((given as { readonly from: object }).from);
}

/** Two marks of one record as one: what either keeps, as the later reads it. */
function joined(was: BusyMark | undefined, next: BusyMark): BusyMark {
  if (!was) return next;
  const [early, late] = was.through > next.through ? [next, was] : [was, next];
  const fields = [...new Set([...early.fields, ...late.fields])];
  const edges = [...new Set([...(early.edges ?? []), ...(late.edges ?? [])])];
  const values: Record<string, unknown> = {};
  for (const field of fields) {
    const from = late.fields.includes(field) ? late.values : early.values;
    if (Object.hasOwn(from, field)) values[field] = from[field];
  }
  const links = [...new Set([...(late.links ?? []), ...(early.links ?? [])])];
  return { id: late.id, fields, ...(edges.length > 0 ? { edges } : {}), through: late.through, values, ...(links.length > 0 ? { links } : {}) };
}

/** Whether a store was lent a mark through `seq` or later: what it stands for behind `seq` is read from no op there. */
function lentPast(part: BusyPiece, store: Store<AnySchema>, seq: number): boolean {
  for (const mark of lentMarks(part, store).values()) if (mark.through >= seq) return true;
  return false;
}
