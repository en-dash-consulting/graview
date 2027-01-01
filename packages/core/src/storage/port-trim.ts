import "../field-sight.js";
import { forgetStep } from "./history-kept.js";
import type { Operation } from "../ops/types.js";
import type { AnySchema } from "../schema/schema.js";
import { decodeKey } from "./key.js";
import { parsed } from "./kept.js";
import { layout } from "./layouts.js";
import { checkedAsk, modulesStep, pinningStep, pinsKept, trimStep, type LogHeldBy, type LogTrimAsk, type LogTrimmed } from "./log-horizon.js";
import { logStartOf, type LogStart } from "./log-start.js";
import { PortStore } from "./port-store.js";

/**
 * `@graview/core/storage/trim`'s store side: A PORT'S LOG TRIMMED BELOW A
 * HORIZON in steps, as a compacted memory store's is.
 */





class PortTrim<S extends AnySchema = AnySchema> {
  constructor(readonly store: PortStore<S>) {}


  trimLog(ask: LogTrimAsk): LogTrimmed {
    // Nothing of the log goes while a change to the app holds writes: an undo of one reads its ops from the log.
    this.store.holdWrites();
    const { below, archived, pins, step, steps, budgetMs } = checkedAsk(ask);
    this.store.filled();
    // A port that keeps no suggestions by key cannot say which ops its declines need: it is refused, as an act that reads them is, before anything goes.
    if (this.store.head > 0 && this.store.port.get([layout.format("S")])[0] === undefined) throw new RangeError("This port was written by an earlier version of Graview, which kept no suggestions by key, so its log is not trimmed. Build the port again from the app's log.");
    const began = Date.now();
    this.forgotten = undefined;
    let deleted = 0;
    let kept = 0;
    for (let taken = 0; ; taken++) {
      // Held again at every step: a change to the app that began holding writes while the trim ran stops it there.
      if (taken > 0) this.store.holdWrites();
      const head = this.store.head;
      const start = logStartOf(this.store.port);
      const { to, heldBy } = this.trimHorizon(head, start, below, archived, pins);
      const pinned = pinsKept(this.store.port);
      // What the trimmed ops kept of their moments goes after them, in steps of its own: done only once nothing the log held behind the horizon is left.
      const forgotten = this.forgotten ?? false;
      const done = to <= start.seq && forgotten;
      if (done || taken >= steps || (taken > 0 && Date.now() - began >= budgetMs)) return { horizon: start.seq, to: Math.max(to, start.seq), heldBy, done, deleted, kept };
      if (!forgotten || to <= start.seq) {
        this.forgotten = forgetStep(this.store.port, head, start.seq, step * 4);
        if (!this.forgotten || to <= start.seq) continue;
      }
      if (!pinned) {
        pinningStep(this.store.port, head, step);
        continue;
      }
      // The modules the log last said, kept under their key before the ops that may say them go, read back in steps of their own.
      if (!modulesStep(this.store.port, head, start, step)) continue;
      const made = trimStep(this.store.port, head, start, to, step, this.store.keepsTotals(), this.keptForDays());
      // What the step forgot of records taken out before the log begins now is read afresh (`lastGoneKey`).
      this.store.forgetLastGone();
      // Nothing of the next gesture may go: an op of it is kept for its days, where core's undo horizon by days holds the log.
      if (made.held) return { horizon: start.seq, to: start.seq, heldBy: "undo", done: true, deleted, kept };
      deleted += made.deleted;
      kept += made.kept;
      // The ops just trimmed leave their moments to the next step.
      this.forgotten = false;
    }
  }

  /**
   * HOW FAR A TRIM MAY GO FOR UNDO BY ITS OPS: past none of the last
   * `keepOps` ops. By its days, each step holds itself (`trimStep`): past no
   * op it would delete that is kept for its days (`keptForDays`): the first such op from where the log begins is
   * where `store.checkpoint` puts the horizon by days, and an undo reads no
   * horizon before it (`undoHistory`), whatever times the log holds.
   */
  private undoByOps(head: number, start: LogStart): number {
    const keepOps = Math.max(0, Math.floor(this.store.options.undoHorizon?.keepOps ?? 1000));
    return Math.max(head - keepOps, start.seq);
  }

  /** Whether an op is kept for its days, as `checkpoint` and `undoHistory` judge it: a time after the cutoff; one that says no date is not. */
  private keptForDays(): (op: Operation) => boolean {
    const cutoff = Date.parse(this.store.options.now?.() ?? new Date().toISOString()) - (this.store.options.undoHorizon?.keepDays ?? 90) * 86_400_000;
    return (op) => Date.parse(op.at) > cutoff;
  }

  /** Where a trim would have the log begin, and what holds it there: the lowest of the ask, the archive, the pins, core's undo horizon by its ops (by its days, each step holds itself) and the head, never inside a gesture. */
  private trimHorizon(head: number, start: LogStart, below: number, archived: number, pins: readonly number[]): { readonly to: number; readonly heldBy: LogHeldBy } {
    const held: [LogHeldBy, number][] = [
      ["asked", below],
      ["archived", archived],
      ...pins.map((pin): [LogHeldBy, number] => ["pin", pin]),
      ["undo", this.undoByOps(head, start)],
      ["head", head],
    ];
    let [heldBy, to] = held[0]!;
    for (const [by, seq] of held) if (seq < to) [heldBy, to] = [by, seq];
    if (to <= start.seq) return { to, heldBy };
    // At the head, the last gesture is kept whole: an import may still be handing it across two calls (`goOnWithGesture`).
    if (to >= head) {
      if (head - 1 <= start.seq) return { to: start.seq, heldBy };
      to = head - 1;
    }
    // Back to where the gesture it would split began, read back a page at a time.
    const batchOf = (seq: number): string | undefined => {
      const value = this.store.port.get([layout.log.entry(seq)])[0];
      return value === undefined ? undefined : parsed<Operation>(value).batch;
    };
    const splits = batchOf(to);
    // Compared as the log compares gestures (`===`), so ops with no batch are one, as a checkpoint reads them.
    if (batchOf(to - 1) !== splits) return { to, heldBy };
    for (let at = to; at > start.seq; ) {
      const page = [...this.store.port.scan({ ...layout.log.between(start.seq, at), reverse: true, limit: 256 })];
      if (page.length === 0) break;
      for (const [key, value] of page) {
        if (parsed<Operation>(value).batch !== splits) return { to: (decodeKey(key)[1] as number) + 1, heldBy };
      }
      at = decodeKey(page.at(-1)![0])[1] as number;
    }
    // The log already begins inside this gesture (a port an earlier build trimmed): it stays there until a trim may pass the whole gesture.
    return { to: start.seq, heldBy: start.batch === splits ? "gesture" : heldBy };
  }


  /**
   * THE LOG TRIMMED BELOW A HORIZON THE HOST CHOOSES (Graview HQ
   * feature:f-port-log-horizon): the ops before `below` deleted, once the
   * host's archive holds them, so the log begins there — at the lowest of
   * `below`, `archived`, every pin, and core's undo horizon (`undoHorizon`),
   * moved back to the start of the gesture it would split. What it held it
   * at is said (`heldBy`).
   *
   * In steps of at most `step` ops (1,000 unless asked) but for a gesture
   * longer than a step, which goes whole in its own, each its own batch held
   * to the head, so no one transaction holds the whole cut, and where
   * the log begins is kept with each in the port's meta: a call stopped at
   * its `steps` or its `budgetMs` (1 s unless asked), by another writer's
   * commit (`StorageHeadMovedError`) or by a failure goes on from there
   * when asked again. A port written before S's format 2 is pinned first,
   * in steps too.
   *
   * After it, as on a compacted store: `logPage` from before the horizon
   * answers from it and says it (`horizon`); an undo of a batch before it is
   * refused in the horizon's words; a catch-up from before it serves every
   * record it held again; and a seat's history before it is served from the
   * host's archive (`HistoryHost.archived`, `archivedSeenBy`). What the port
   * keeps besides the log — each record, who made it and wrote its fields,
   * whom each seat is bound to, the modules on — is untouched, so what a
   * seat is served is too; and every op S names (a suggestion's, a vote, a
   * decline and the op it took back) is kept in place, so a suggestion, a
   * decline and what the app's own actor is held to are judged as before.
   */
  /** Whether every moment of the changes behind the horizon is taken out, as the last trim found it: asked again at every trim. */
  private forgotten: boolean | undefined;

}

const held = new WeakMap<PortStore<AnySchema>, PortTrim<AnySchema>>();

/** The one PortTrim a store has, made the first time it is asked for. */
function portTrimOf<S extends AnySchema>(store: PortStore<S>): PortTrim<S> {
  let one = held.get(store as unknown as PortStore<AnySchema>);
  if (!one) held.set(store as unknown as PortStore<AnySchema>, (one = new PortTrim(store as unknown as PortStore<AnySchema>)));
  return one as unknown as PortTrim<S>;
}

/** THE PORT'S LOG TRIMMED BELOW A HORIZON, a step a call, as a compacted memory store's log is. */
export function trimLog<S extends AnySchema>(store: PortStore<S>, ask: LogTrimAsk): LogTrimmed {
  return portTrimOf(store).trimLog(ask);
}
