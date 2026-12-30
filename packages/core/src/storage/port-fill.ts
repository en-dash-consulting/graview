import "../field-sight.js";
import type { AnySchema } from "../schema/schema.js";
import { beginFill, fillStep, gapsOf as checkpointGapsOf, gapWords, type CheckpointFillAsk, type CheckpointFilled } from "./from-checkpoint.js";
import { fillingOf } from "./fill-kept.js";
import { PortStore } from "./port-store.js";

/**
 * `@graview/core/storage/fill`'s store side: A PORT FILLED FROM A
 * CHECKPOINT in steps, and what the checkpoint did not keep.
 */




class PortFill<S extends AnySchema = AnySchema> {
  constructor(readonly store: PortStore<S>) {}


  /**
   * WHAT THE CHECKPOINT THE PORT WAS FILLED FROM DID NOT KEEP
   * (`fillFromCheckpoint` with `incomplete`), in words; none where it kept
   * everything, or the port was not filled from one.
   */
  get checkpointGaps(): string | undefined {
    const kept = this.store.checkpointKept;
    return kept?.gaps?.length ? gapWords(kept.seq, kept.gaps) : undefined;
  }

  /**
   * A FRESH PORT FILLED FROM A CHECKPOINT (Graview HQ
   * feature:f-port-opens-from-checkpoint): an app whose memory store was
   * compacted (`store.checkpoint()`, `store.compact`) moves onto the port
   * without the ops behind its checkpoint, which the host's archive holds
   * and which may have been written under an older declaration. Written as a
   * port that replayed the log to the checkpoint's seq and was trimmed there
   * (`trimLog`) keeps it: each record and link of its graph with every index
   * entry and count (K, C, E, F, N, the records set aside apart, the names a
   * record's required fields hold), who made each record, whom each seat is
   * bound to, what each record taken out was, who wrote each field naming a
   * record, the modules on, the head at its seq and the log beginning there
   * (`horizon`, `logPage`, an undo behind it refused, a catch-up from before
   * it served whole); and what people declined behind it, which the app's
   * own actor and agents are held to as a memory store opened on it holds
   * them. Then the tail, the ops after it, is committed as any ops are
   * (`commitOps`), a page at a time.
   *
   * In steps, each one batch of about `step` rows (1,000) held to head 0, at
   * most `steps` (20) a call and none begun after `budgetMs` (1 s); where it
   * stands is kept in the port's meta, so a call stopped by its budget or a
   * failure goes on from there with the same checkpoint. Until it is done
   * the port serves nothing. Refused, in words and before anything is
   * written: a port that holds anything, a checkpoint of kinds or links this
   * declaration does not have, and one that does not keep every part a
   * checkpoint keeps (one written before `whole`), unless the host passes
   * `incomplete: true`, when the port knows what a store opened on it would
   * and says once what is not carried (`said`, and `checkpointGaps` after).
   */
  fillFromCheckpoint(ask: CheckpointFillAsk): CheckpointFilled {
    const { checkpoint } = ask;
    const whole = (name: string, value: number | undefined, fallback: number): number => {
      if (value === undefined) return fallback;
      if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new RangeError(`A fill's ${name} is a whole number, 0 or more.`);
      return value;
    };
    const step = Math.min(Math.max(whole("step", ask.step, 1_000), 1), 10_000);
    const steps = whole("steps", ask.steps, 20);
    const budgetMs = whole("budgetMs", ask.budgetMs, 1_000);
    if (this.store.head > 0 && !this.store.filling) throw new RangeError("This port holds an app already: a port is filled from a checkpoint only while it is empty.");
    const began = Date.now();
    let written = 0;
    let filling = fillingOf(this.store.port);
    const gaps = checkpointGapsOf(checkpoint);
    if (!filling) {
      filling = beginFill(this.store.port, this.store.options.app.schema, this.store.shape, checkpoint, ask.incomplete === true);
      written++;
      this.store.filling = true;
    } else beginFill(this.store.port, this.store.options.app.schema, this.store.shape, checkpoint, ask.incomplete === true);
    for (let taken = 0; taken < steps && !(taken > 0 && Date.now() - began >= budgetMs); taken++) {
      const made = fillStep(this.store.port, this.store.options.app.schema, this.store.shape, checkpoint, filling, step);
      written += made.written;
      if (made.filling) {
        filling = made.filling;
        continue;
      }
      // Filled: served by a store opened on it now, not by this one, which may have read the port while it was empty.
      this.store.filling = false;
      this.store.stale = true;
      return { done: true, horizon: checkpoint.seq, written, gaps, ...(gaps.length > 0 ? { said: gapWords(checkpoint.seq, gaps) } : {}) };
    }
    return { done: false, horizon: checkpoint.seq, written, gaps };
  }

}

const held = new WeakMap<PortStore<AnySchema>, PortFill<AnySchema>>();

/** The one PortFill a store has, made the first time it is asked for. */
function portFillOf<S extends AnySchema>(store: PortStore<S>): PortFill<S> {
  let one = held.get(store as unknown as PortStore<AnySchema>);
  if (!one) held.set(store as unknown as PortStore<AnySchema>, (one = new PortFill(store as unknown as PortStore<AnySchema>)));
  return one as unknown as PortFill<S>;
}

/** A PORT FILLED FROM A CHECKPOINT, a step a call: call it again until it says it is done, then open the port afresh. */
export function fillFromCheckpoint<S extends AnySchema>(store: PortStore<S>, ask: CheckpointFillAsk): CheckpointFilled {
  return portFillOf(store).fillFromCheckpoint(ask);
}

/** What the checkpoint the port was filled from did not keep, in words; none where it kept everything, or the port was not filled from one. */
export function checkpointGaps<S extends AnySchema>(store: PortStore<S>): string | undefined {
  return portFillOf(store).checkpointGaps;
}
