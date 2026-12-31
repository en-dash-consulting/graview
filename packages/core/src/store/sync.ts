import { keptMaking } from "../graph/touched.js";
import { PUBLISHING } from "../publish.js";
import { GraphError } from "../graph/graph.js";
import { diffSnapshots } from "../graph/diff.js";
import { bareOp, inverseOf } from "../ops/inverse.js";
import type { MutationCall } from "../mutations/types.js";
import type { Operation } from "../ops/types.js";
import { callOf } from "../ops/kept-call.js";
import { TYPING, type TypingGap } from "../text/typing-hook.js";
import type { AnySchema } from "../schema/schema.js";
import type { Adopt, AdoptResult, ApplyOptions, Rebase, RebaseResult, Store } from "../store.js";
import { ReceiveError, batchesOf, given } from "./common.js";

/*
 * OPS FROM ELSEWHERE: a server's ops received (`receive`), landed under
 * what is still pending (`rebase`), or its whole state adopted (`adopt`).
 * Each is a `Store` method, moved here whole, its `this` the store.
 */

export const SYNC_METHODS = {
  receive<S extends AnySchema>(this: Store<S>, ops: readonly Operation[], options: { readonly applied?: boolean } = {}): readonly Operation[] {
    this.stillNow();
    const known = new Set(this.log.all().map((op) => op.id));
    // Each record an op adds kept without what its payload said of its making: the op that lands it here says that (`keptMaking`).
    const fresh = ops.filter((op) => !known.has(op.id)).map(keptMaking);
    if (fresh.length === 0) return [];
    // What the ops write, journaled: the way back if one fails, and what they changed.
    const trial = this.graph.begin();
    const landed: Operation[] = [];
    /*
     * ALL OR NOTHING, ACROSS THE OPS TOO (FR-26). Every op's primitives go
     * on first; one that fails puts the graph back as it was — `load`, so a
     * listener that heard the ops before it hears them reversed — and
     * throws a ReceiveError naming that op, before any of them joins the
     * log. A store handed a bad op is the store it was.
     *
     * ALREADY IN EFFECT HERE (`applied`). A client that applied a call
     * provisionally and is now handed the server's op for it has the graph
     * the op describes; applying the primitives again would add the node
     * twice. The op still joins the log — it is the one everybody else has
     * — so undo names it and the activity shows it, and the graph stays put.
     */
    if (!options.applied) {
      for (const op of fresh) {
        try {
          // Somebody's undo puts back what was there, here as there (FR-28); a record its host served without a field its sight kept lands as it came.
          this.landingSeq = op.seq;
          this.graph.applyPrimitives(op.primitives, { restoring: op.undoes !== undefined, ...this.servedLacking() });
        } catch (error) {
          trial.rollBack();
          throw new ReceiveError(op, error);
        } finally {
          this.landingSeq = undefined;
        }
      }
    }
    const seq = this.log.length;
    for (const [index, op] of fresh.entries()) {
      const here = bareOp({ ...op, seq: seq + index });
      this.log.append(here);
      // Stamped as it was made, applied here before or not: a client's own stamp gives way to the server's.
      this.stamped(here);
      landed.push(here);
    }
    this.countPast(landed);
    const diff = trial.diff();
    const touched = trial.touched();
    trial.end();
    this.notify(diff, landed, touched);
    return landed;
  },

  rebase<S extends AnySchema>(this: Store<S>, change: Rebase): RebaseResult<S> {
    this.stillNow();
    const settling = new Set([...change.pending, ...(change.drop ?? [])]);
    const all = this.log.all();
    const first = all.findIndex((op) => settling.has(op.batch));
    const tail = all.slice(first < 0 ? all.length : first);
    // The seq the log is cut back to: indexes into `all()` count from the horizon (FR-23).
    const cut = this.log.horizon + (first < 0 ? all.length : first);
    const stray = tail.find((op) => !settling.has(op.batch));
    if (stray) {
      throw new GraphError(
        `Cannot rebase: op "${stray.id}" (${stray.intent}) comes after a pending batch and is neither pending nor dropped`,
        "While anything is pending, land the server's ops through rebase, so the log stays confirmed ops then pending ones.",
      );
    }
    const epoch = this.log.lastEpoch();
    if (epoch && epoch.seq > cut) throw new GraphError(`Cannot rebase across an epoch: one begins at seq ${epoch.seq}, after pending op "${tail[0]!.id}"`);

    // What the rebase writes, journaled: the way back if the server's ops will not land, and what it changed.
    const trial = this.graph.begin();
    const landed: Operation[] = [];
    const replayed: Operation[] = [];
    const refused: { batch: string; error: unknown }[] = [];
    this.quiet++;
    try {
      // 1. Back to the confirmed prefix, putting back exactly what each op took.
      // In place: what a pending op took out goes back where it stood, or this copy and the server's disagree on order.
      // Each taken back with its touch (`touched.ts`): what a record said before it, where the graph remembers; the rest by the log.
      const forgotten = new Set<string>();
      for (const op of [...tail].reverse()) {
        this.graph.applyPrimitives(inverseOf(op), { restoring: true, inPlace: true });
        for (const id of this.graph.untouch(op)) forgotten.add(id);
      }
      this.log.truncate(cut);
      if (forgotten.size > 0) this.graph.retouch(forgotten, this.log.all());

      // 2. What the server says, in its order.
      const known = new Set(this.log.all().map((op) => op.id));
      for (const handed of change.confirmed) {
        if (known.has(handed.id)) continue;
        const op = keptMaking(handed);
        try {
          this.landingSeq = op.seq;
          this.graph.applyPrimitives(op.primitives, { restoring: op.undoes !== undefined, ...this.servedLacking() });
        } catch (error) {
          throw new ReceiveError(op, error);
        } finally {
          this.landingSeq = undefined;
        }
        const here = bareOp({ ...op, seq: this.log.length });
        this.log.append(here);
        this.stamped(here);
        known.add(op.id);
        landed.push(here);
      }
      // What is pending is minted afresh below: past every id the server's ops just named (FR-204).
      this.countPast(landed);

      // 3. What is still pending, again, on top: its typing carried over what landed (`@graview/core/typing`).
      const typed = TYPING.carried?.(tail, landed, change.pending);
      const wasIn = batchesOf(tail);
      for (const batch of change.pending) {
        const ops = tail.filter((op) => op.batch === batch);
        if (ops.length === 0) continue;
        try {
          replayed.push(...this.replay(batch, ops, typed?.get(batch), wasIn));
        } catch (error) {
          refused.push({ batch, error });
        }
      }
    } catch (error) {
      // A store handed a bad op is the store it was.
      this.log.truncate(cut);
      for (const op of tail) this.log.append(op);
      trial.rollBack();
      throw error;
    } finally {
      this.quiet--;
    }

    const diff = trial.diff();
    const touched = trial.touched();
    trial.end();
    const ops = [...landed, ...replayed];
    this.notify(diff, ops, touched);
    return { diff, confirmed: landed, pending: replayed, refused };
  },

  adopt<S extends AnySchema>(this: Store<S>, state: Adopt<S>): AdoptResult<S> {
    this.stillNow();
    const dropped = new Set(state.drop ?? []);
    const pending = (state.pending ?? []).filter((batch) => !dropped.has(batch));
    const held = this.log.all();
    const before = this.graph.snapshot();
    const was = { ops: [...held], epochs: [...this.log.epochs()], horizon: this.log.horizon };
    const known = new Set(held.map((op) => op.id));
    const tails = new Map(pending.map((batch) => [batch, held.filter((op) => op.batch === batch)]));
    /*
     * What this store held as the server's, and what it made since: from
     * its first op of a batch still pending or let go. The server's ops it
     * did not hold are what its typing is carried over, as `rebase`
     * carries it (`@graview/core/typing`), so a run typed while away is
     * placed where the text now says it is, not where it stood before what
     * others typed meanwhile.
     */
    const settling = new Set([...pending, ...dropped]);
    const first = held.findIndex((op) => settling.has(op.batch));
    const confirmed = new Set(held.slice(0, first < 0 ? held.length : first).map((op) => op.id));
    const rolledBack = first < 0 ? [] : held.slice(first);
    // The seq after this store's last confirmed op, and the one the server's log begins at.
    const cut = was.horizon + (first < 0 ? held.length : first);
    const from = state.horizon ?? state.log[0]?.seq ?? 0;

    // A log that is not intact is refused here, before the graph moves.
    if (state.log.length > 0) this.log.replace(state.log, state.epochs, given("horizon", state.horizon));
    else {
      const at = state.horizon ?? 0;
      this.log.replace([], state.epochs ?? [{ seq: at, base: state.snapshot }], { horizon: at });
    }

    const replayed: Operation[] = [];
    const refused: { batch: string; error: unknown }[] = [];
    this.quiet++;
    try {
      this.graph.load(state.snapshot);
      this.holdBack(state.deferred);
      this.projected = undefined;
      this.countPastTheLog();
      /*
       * PAST A HORIZON (Graview HQ feature:f-typing-carried-over-a-compacted-log):
       * the server's log begins after this store's last confirmed op, so what
       * others changed in between is in the snapshot alone. The typing is
       * carried over that too, read as text, or said as a conflict where it
       * cannot be placed for sure.
       */
      const gap: TypingGap | undefined =
        rolledBack.length > 0 && from > cut
          ? {
              mine: (node, field) => (before.nodes.find((one) => one.id === node) as Record<string, unknown> | undefined)?.[field],
              theirs: (node, field) => (this.graph.getNode(node) as Record<string, unknown> | undefined)?.[field],
              readable: (node, field) => this.graph.getNode(node) !== undefined && !this.isDeferred(node, field),
              log: state.log,
              horizon: from,
              saw: cut - 1,
            }
          : undefined;
      const typed = rolledBack.length > 0 ? TYPING.carried?.(rolledBack, state.log.filter((op) => !confirmed.has(op.id)), pending, gap) : undefined;
      for (const batch of pending) {
        const ops = tails.get(batch) ?? [];
        if (ops.length === 0) continue;
        try {
          replayed.push(...this.replay(batch, ops, typed?.get(batch), batchesOf(held)));
        } catch (error) {
          refused.push({ batch, error });
        }
      }
    } catch (error) {
      // A store that could not adopt is the store it was.
      this.log.replace(was.ops, was.epochs, { horizon: was.horizon });
      this.graph.load(before);
      this.projected = undefined;
      throw error;
    } finally {
      this.quiet--;
    }

    const adopted = this.log.all().filter((op) => !known.has(op.id) && !replayed.includes(op));
    const diff = diffSnapshots(before, this.graph.snapshot());
    this.notify(diff, [...adopted, ...replayed]);
    return { diff, adopted, pending: replayed, refused };
  },

  /** One pending batch, applied again as it was made: its calls (or the ones its typing is carried to), its undo, or its primitives. */
  replay<S extends AnySchema>(this: Store<S>, batch: string, ops: readonly Operation[], calls?: readonly MutationCall[] | Error, wasIn: ReadonlyMap<string, string> = new Map()): readonly Operation[] {
    // Typing that could not be carried for sure (`TypingConflict`): refused, and said, rather than put back where it stood.
    if (calls instanceof Error) throw calls;
    const head = ops[0]!;
    // Applied again as it was made, at the head, as it was answered when it was made.
    const options: ApplyOptions = {
      ...(PUBLISHING.atHead !== undefined ? { [PUBLISHING.atHead]: true } : {}),
      author: head.author,
      batch,
      ...given("intent", head.batchIntent),
      ...given("via", head.via),
      ...given("lineage", head.lineage),
    };
    if (head.undoes !== undefined) {
      /*
       * An undo of a batch that was pending too was applied again just
       * before it, under the same batch and new op ids: it is that batch
       * the undo takes back (Roadmap f-collab-text: ⌘Z on a run of typing
       * still on its way, carried over what landed meanwhile).
       */
      const targets = ops.map((op) => this.log.get(op.undoes ?? "")?.batch ?? wasIn.get(op.undoes ?? ""));
      const missing = ops.find((_op, index) => targets[index] === undefined || !this.log.all().some((one) => one.batch === targets[index]));
      if (missing) throw new GraphError(`What "${missing.intent}" took back is no longer in the log`);
      return this.undoing([...new Set(targets as string[])], options).ops;
    }
    if (calls) return this.applying(calls, options).ops;
    // The calls as they were made: an op keeps long text it spliced once, in its splice, and the call it was given is remembered beside it (`callOf`).
    const made = ops.map(callOf);
    if (made.every((call) => call !== undefined)) {
      return this.applying(made as MutationCall[], options).ops;
    }
    return this.append(ops.map(({ seq: _seq, ...op }) => op));
  },
} satisfies Pick<Store<AnySchema>, "receive" | "rebase" | "adopt" | "replay">;
