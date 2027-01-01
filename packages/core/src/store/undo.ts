import { authoredBySeat, busyExempt, everBound, hidesFrom, readingOf, seatLens, seenBy } from "../seen.js";
import { holdsBusy } from "../ops/busy-held.js";
import { busyPieceFor } from "../serving-part.js";
import { servesPast } from "../seat-past.js";
import { applyHoldingMomentsFromBefore } from "../graph/hold-from-before.js";
import { edgeId, type GraphEdge } from "../graph/types.js";
import type { Primitive } from "../graph/primitives.js";
import type { InvariantContext } from "../invariants/types.js";
import type { Author, Operation } from "../ops/types.js";
import { lineageOf } from "../ops/lineage.js";
import { BINDING, boundAtHorizon, isBindingAct } from "../binding-served.js";
import { PERSON_SEAT } from "../graph/archived.js";
import { VOTE_SUGGESTION, advisoryVoterOf } from "../mutations/vote-suggestion.js";
import { DECLINES } from "../ops/tidying.js";
import { actingAs, boundedRefusal, cameByLink, isBounded, isSharedSeat, isSystem, meOf, rolesSaid, seatPersonOf, visitorAskerOf, withValidProfile } from "../permissions/policy.js";
import { redact } from "../ops/withheld.js";
import { PermissionDeniedError, type Principal, type Refusal } from "../permissions/types.js";
import { UndoBlockedError, type UndoCheck, checkUndo, undoPrimitives, undoneInverses } from "../ops/undo.js";
import type { AnySchema } from "../schema/schema.js";
import { personaWriteRefusal, sameSeat } from "../rooms/persona-writes.js";
import { isPersonaAct } from "../rooms/persona-acts.js";
import type { ApplyOptions, ApplyResult, Store, UndoPreview } from "../store.js";
import { given, keptAuthor, putsBack } from "./common.js";
import { CHANGED_SINCE, NO_LONGER, NOTHING_LEFT, ONLY_YOUR_OWN } from "./undo-sentences.js";

/** What an undo is refused with where a later change the seat cannot see stands in its way. */
const UNSEEN_LATER = "Cannot undo on its own — a later change you cannot see depends on it, which only somebody who can see it can take back.";

/** Why an undo a seat but the owner's asks for is refused, where it would bring back what a connection keeps as Busy. */
const BUSY_HELD = "Cannot undo this — it would bring back what a connection has kept as Busy, which only the app's owner can take back.";

/** Whether taking these ops back, or the ones in its way, would bring back what is kept as Busy, for a seat but the owner's and the host's (`takesBackBusy`). */
function busyHeld(store: object, check: UndoCheck, principal: Principal): boolean {
  if (busyExempt(principal) || !holdsBusy(store as never)) return false;
  // Through `@graview/core/serving/busy` (`busyPieceFor`): a store that holds only what its host served leaves it to its host, which judges the undo.
  const part = busyPieceFor(store);
  if (!part) return false;
  const marks = part.busyMarksOf(store);
  if (marks.size === 0) return false;
  return part.takesBackBusy([...check.ops, ...(check.ok ? [] : check.blockedBy.map((block) => block.op))], marks);
}

/** The refusal `busyHeld` says: one that names nothing, the fixed sentence where the undo could run, else the later change in its way. */
function busyRefusal(check: UndoCheck): UndoCheck & { readonly ok: false } {
  return check.ok ? { ok: false, ops: [], blockedBy: [], includeBatches: [], reason: "forbidden", code: "unseen", message: BUSY_HELD } : { ok: false, ops: [], blockedBy: [], includeBatches: [], code: "depends-on-unseen", message: UNSEEN_LATER };
}

export { CHANGED_SINCE, NO_LONGER, NOTHING_LEFT, ONLY_YOUR_OWN };

/** Whether a seat is served the app as it is now (`servesPast`). */
const presentAlone = (principal: Principal): boolean => !isSystem(principal) && !servesPast(principal);

/** A suggestion that changed nothing. */
const suggestionAlone = (op: Operation): boolean => op.suggests !== undefined && op.mutation === null && op.primitives.length === 0;

/** Whose the ops of these batches, and the roots of their undo chains, are: `"own"`, `"decided"` (a suggestion), or neither. */
function ownBatches<S extends AnySchema>(store: Store<S>, ids: readonly string[], seat: Principal): "own" | "decided" | false {
  if (ids.length === 0) return false;
  const ops: Operation[] = [];
  for (const id of new Set(ids)) {
    const held = store.log.opsInBatch(id);
    if (held.length === 0) return false;
    ops.push(...held);
  }
  const mine = (op: Operation) => authoredBySeat(op.author, seat);
  if (ops.every((op) => op.withheld === true || (mine(op) && mine(store.rootOf(op))))) return "own";
  return ops.every((op) => !op.withheld && (mine(op) || suggestionAlone(op)) && (mine(store.rootOf(op)) || suggestionAlone(store.rootOf(op)))) ? "decided" : false;
}

const notYours = (): Refusal => ({ mutation: "undo", wouldNeed: [], message: ONLY_YOUR_OWN });

/** An undo's refusal in one of the fixed sentences. */
function presentRefusal(error: unknown, owned: "own" | "decided"): unknown {
  if (error instanceof PermissionDeniedError) return new PermissionDeniedError(owned === "own" ? { mutation: "undo", wouldNeed: [], message: NO_LONGER } : notYours());
  if (error instanceof UndoBlockedError) return new UndoBlockedError(presentCheck(error.check, owned));
  return error;
}

/** The fixed sentences. */
const PRESENT_SENTENCES: ReadonlySet<string> = new Set([ONLY_YOUR_OWN, CHANGED_SINCE, NOTHING_LEFT, NO_LONGER]);

/** An undo's refusal from a host that judged it first (a port), in one of the fixed sentences for a seat served the app as it is now; otherwise as it is. */
export function toldOfUndo(error: unknown, author: Principal): unknown {
  if (!presentAlone(author) || !(error instanceof PermissionDeniedError || error instanceof UndoBlockedError) || PRESENT_SENTENCES.has(error.message)) return error;
  return error instanceof PermissionDeniedError ? new PermissionDeniedError(notYours()) : new UndoBlockedError({ ok: false, ops: [], blockedBy: [], includeBatches: [], reason: "forbidden", code: "unseen", message: ONLY_YOUR_OWN });
}

/** An undo check refused, in one of the fixed sentences. */
function presentCheck(check: UndoCheck & { readonly ok: false }, owned: "own" | "decided"): UndoCheck & { readonly ok: false } {
  const later = check.code === "unseen" || check.code === "depends-on-later" || check.code === "depends-on-unseen" || check.code === "moved-to-another-person" || check.code === "binding-changed";
  const message = owned !== "own" ? ONLY_YOUR_OWN : later ? CHANGED_SINCE : check.code === "nothing-to-undo" ? NOTHING_LEFT : NO_LONGER;
  return { ok: false, ops: [], blockedBy: [], includeBatches: [], code: owned === "own" && later ? "depends-on-unseen" : check.code, message, ...(check.reason ? { reason: check.reason } : {}) };
}

/** An undo checked over the log as one seat sees it (FR-16): what `undo`, `mayUndo` and a told check judge a sighted seat by first. */
function seatUndoCheck<S extends AnySchema>(store: Store<S>, ids: readonly string[], principal: Principal): UndoCheck {
  const all = store.log.all();
  const served = redact(all, seatLens(store, principal));
  // A batch said to the seat otherwise (a suggestion it did not make, `batchApart`) is judged under what it is said as: every op stays in its place.
  const asServed = ids.map((id) => {
    const first = store.log.opsInBatch(id)[0];
    const at = first === undefined ? -1 : first.seq - store.log.horizon;
    return at >= 0 && all[at] === first && served[at]?.id === first!.id ? served[at]!.batch : id;
  });
  return checkUndo(readingOf(served, () => store.log.epochs()), asServed, store.undoChecking());
}

/** Whether a seat may take these batches back, and what stands in the way if not. */
type MayUndo = { readonly ok: true } | { readonly ok: false; readonly refusal?: Refusal; readonly check?: UndoCheck };

/** `mayUndo` before its sentence is fixed. */
function seatMayUndo<S extends AnySchema>(store: Store<S>, ids: readonly string[], principal: Principal): MayUndo {
  const kept = DECLINES.liftRefusal?.(store, ids, principal);
  if (kept) return kept.refusal ? { ok: false, refusal: kept.refusal } : { ok: true };
  // Judged first as this seat sees the log, as `undo` judges it: a change it cannot see is refused as one, before anything is asked of the whole log.
  if ((store.policy?.sees?.length ?? 0) > 0 && !isSystem(principal)) {
    const seen = seatUndoCheck(store, ids, principal);
    if (!seen.ok) return { ok: false, check: { ok: false, ops: [], blockedBy: [], includeBatches: [], code: seen.code, message: seen.message, ...(seen.reason ? { reason: seen.reason } : {}) } };
  }
  const check = store.canUndo(ids);
  if (busyHeld(store, check, principal)) return { ok: false, check: busyRefusal(check) };
  const keptBinding = check.ok || !isSystem(principal) ? undefined : store.bindingKept(check.ops);
  if (keptBinding) return { ok: false, refusal: keptBinding };
  // What stands in the way, as this seat may be told it: in words, judged over what it sees, as `undo` says it.
  if (!check.ok) return { ok: false, check: isSystem(principal) ? check : store.toldCheck(check, ids, principal) };
  const refusal = store.undoRefusal(check.ops, principal);
  return refusal ? { ok: false, refusal } : { ok: true };
}

/*
 * UNDO AND REDO: what taking a batch back would do, whether a seat may, and
 * the undo itself (`previewUndo`, `mayUndo`, `undo`). Each is a
 * `Store` method, moved here whole, its `this` the store.
 */

export const UNDO_METHODS = {
  previewUndo<S extends AnySchema>(this: Store<S>, batchIds: string | readonly string[], context?: InvariantContext): UndoPreview<S> {
    const ids = typeof batchIds === "string" ? [batchIds] : batchIds;
    const present = presentAlone(this.by as Principal);
    const owned = present ? ownBatches(this, ids, this.by as Principal) : "own";
    if (!owned) return { ok: false, check: { ok: false, ops: [], blockedBy: [], includeBatches: [], reason: "forbidden", code: "unseen", message: ONLY_YOUR_OWN } };
    const check = this.canUndo(batchIds);
    if (busyHeld(this, check, this.by as Principal)) return { ok: false, check: busyRefusal(check) };
    if (!check.ok) return { ok: false, check: present ? presentCheck(check, owned) : check };
    const primitives = undoPrimitives(check.ops, this.log.all());
    const writes = new Set<string>();
    for (const op of check.ops) for (const id of op.writes) writes.add(id);
    return {
      ok: true,
      check,
      ...this.previewPrimitives(primitives, {
        reads: [...new Set(check.ops.flatMap((op) => [...op.reads]))],
        writes: [...writes],
        intent: `Undo: ${check.ops.map((op) => op.intent).join("; ")}`,
        restoring: check.ops.every(putsBack),
        holdsMomentsFromBefore: true,
        ...(context === undefined ? {} : { context }),
      }),
    };
  },

  undo<S extends AnySchema>(this: Store<S>, batchIds: string | readonly string[], options: ApplyOptions = {}): ApplyResult<S> {
    // A reader's undo, as its view judges and lands it (`judgedBehind`).
    const behind = this.judgedBehind(options.author ?? this.by, options);
    if (behind) return behind.undo(batchIds, options);
    const author = withValidProfile(options.author ?? this.by) as Principal;
    if (!presentAlone(author) || isBounded(author)) return this.undoing(batchIds, options);
    this.writable("undo");
    this.ownBatch(options.batch);
    const owned = ownBatches(this, typeof batchIds === "string" ? [batchIds] : batchIds, author);
    if (!owned) throw new PermissionDeniedError(notYours());
    try {
      return this.undoing(batchIds, options);
    } catch (error) {
      throw presentRefusal(error, owned);
    }
  },

  /** `undo` itself, kept apart for the same reason as `applying`. */
  undoing<S extends AnySchema>(this: Store<S>, batchIds: string | readonly string[], options: ApplyOptions): ApplyResult<S> {
    this.writable("undo");
    const ids = typeof batchIds === "string" ? [batchIds] : batchIds;
    const author = withValidProfile(options.author ?? this.by);
    if (isBounded(author as Principal)) throw new PermissionDeniedError(boundedRefusal("undo"));
    // The batch it is kept in is judged first, whatever takes it back.
    this.ownBatch(options.batch);
    const lifted = DECLINES.lift?.(this, ids, options, author);
    if (lifted) return lifted as ApplyResult<S>;
    /*
     * JUDGED FIRST AS THIS SEAT SEES THE LOG (FR-16, FR-02). A change it
     * may not see is not its to take back, and when one stands in the way
     * the refusal says a change you cannot see does — the full check's
     * sentence would quote it. The two agree on what blocks: a withheld op
     * keeps the ids this seat sees, and those are all it can overlap.
     */
    const sighted = (this.policy?.sees?.length ?? 0) > 0 && !isSystem(author as Principal);
    if (sighted) {
      const seen = seatUndoCheck(this, ids, author as Principal);
      if (!seen.ok) throw new UndoBlockedError(seen);
    }
    const check = this.canUndo(ids);
    if (busyHeld(this, check, author as Principal)) throw new UndoBlockedError(busyRefusal(check));
    // A binding its seat has acted as says so first to the host, which alone takes one back, whatever else stands in the way (Roadmap f-unbind-person).
    const keptBinding = check.ok || !isSystem(author as Principal) ? undefined : this.bindingKept(check.ops);
    if (keptBinding) this.refuse(keptBinding, author.id, true);
    if (!check.ok) {
      throw new UndoBlockedError(
        sighted
          ? { ok: false, ops: [], blockedBy: [], includeBatches: [], code: "depends-on-unseen", message: UNSEEN_LATER }
          : check,
      );
    }

    const batch = this.ownBatch(options.batch) ?? this.mintBatch("undo");
    const lineage = this.heldLineage(lineageOf(options.lineage, true), author);

    /*
     * Undo is a CHANGE, and it is judged like one.
     *
     * Without this, undo is the way around the policy: a principal who may
     * not reassign a run could take back somebody else's reassignment and
     * arrive at exactly the state they were refused. What you may undo is
     * what you may have done — the mutation each operation ran, judged
     * again now.
     */
    const refused = this.undoRefusal(check.ops, author);
    if (refused) this.refuse(refused, author.id, true);
    // A stop is judged wherever it comes from: the lineage crosses the wire as a client says it, and a store that cannot judge it refuses it.
    if (lineage?.stopsKind === true) {
      const why = DECLINES.stopRefusal ? DECLINES.stopRefusal(this, check.ops, author) : "This store cannot be told not to suggest something.";
      if (why) this.refuse({ mutation: "undo", wouldNeed: [], message: why }, author.id, true);
    }

    const before = this.violations();
    // What taking it back writes, journaled: the way back if it is refused, and what it changed.
    const trial = this.graph.begin();
    const ops: Operation[] = [];
    const kept = this.log.length;
    try {
      const personasMade = new Set<string>();
      const personaOwners = new Map<string, readonly string[]>();
      for (const { op: target, primitives } of undoneInverses(this.log.all(), check.ops)) {
        // Taking back a change to a persona is judged as the change it makes, by the act it began as.
        let root: Operation | undefined = target;
        for (let hops = 0; root && root.mutation === null && root.undoes !== undefined && hops < 64; hops++) root = this.log.get(root.undoes);
        const seat = this.seated(author);
        const why = personaWriteRefusal({ schema: this.schema as AnySchema, graph: this.graph, author: seat, policed: this.policy !== undefined, undoing: { personaAct: root?.mutation != null && isPersonaAct(this.mutations.get(this.spelled(root.mutation.name))), sameSeat: sameSeat(root?.author, seat) }, made: personasMade, owners: personaOwners }, primitives);
        if (why !== undefined) this.refuse({ mutation: "undo", wouldNeed: [], message: why }, author.id, true);
        const op: Operation = {
          id: this.nextId(),
          seq: this.log.length,
          batch,
          author: keptAuthor(author),
          intent: `Undo: ${target.intent}`,
          ...given("batchIntent", options.intent),
          mutation: null,
          primitives,
          reads: target.reads,
          writes: target.writes,
          at: this.now(),
          undoes: target.id,
          ...given("via", options.via),
          ...given("lineage", lineage),
          // What was declined, kept on the declining (FR-172): "do not make this again".
          ...given("undoneLineage", target.lineage),
        };
        this.refuseUnseenLinkIds(op.primitives, author as Principal);
        // What it puts back is judged as a write, but for a date and time an earlier version took, which it puts back as the graph held it.
        if (putsBack(target)) this.graph.applyPrimitives(op.primitives, { restoring: true });
        else applyHoldingMomentsFromBefore(this.graph as never, op.primitives);
        this.log.append(op);
        // An undo touches what it puts back: now, by whoever took it back.
        this.stamped(op);
        ops.push(op);
      }
    } catch (error) {
      // An undo refused part way keeps none of it, as an act refused part way keeps none: the graph and the log as they were, and nothing a subscriber was not told of.
      this.putBack(trial, kept);
      throw error;
    }

    const diff = trial.diff();
    this.admitted(options, ops, ops.flatMap((op) => [...op.primitives]), diff, trial, kept);
    const touched = trial.touched();
    trial.end();
    const after = this.violations();
    this.notify(diff, ops, touched);

    return {
      batch,
      ops,
      diff,
      primitives: ops.flatMap((op) => [...op.primitives]),
      reads: [...new Set(ops.flatMap((op) => [...op.reads]))],
      writes: [...new Set(ops.flatMap((op) => [...op.writes]))],
      intent: options.intent ?? ops.map((op) => op.intent).join("; "),
      ...this.moved(before, after),
      violationsAfter: after,
      ...this.stillChecking(),
    };
  },

  /**
   * AN UNDO THAT WOULD PUT BACK A LINK'S OWN ID WHICH A LINK THE SEAT MAY NOT
   * SEE HOLDS NOW (FR-55), or take out the link that holds it, is refused as
   * any undo is that a later change it cannot see stands in the way of.
   * Never put back under another id: an undo puts back what was there, or
   * nothing.
   */
  refuseUnseenLinkIds<S extends AnySchema>(this: Store<S>, primitives: readonly Primitive[], author: Principal): void {
    if (!hidesFrom(this, author)) return;
    let seen: Store<S>["graph"] | undefined;
    const sees = (link: GraphEdge): boolean => {
      seen ??= seenBy(this, author).graph;
      return seen.has(link.from) && seen.out(link.from, link.kind, { archived: "all" }).some((node) => node.id === link.to);
    };
    for (const one of primitives) {
      if ((one.op !== "add-edge" && one.op !== "remove-edge") || one.edge.id === undefined) continue;
      const holder = this.graph.linkById(one.edge.id);
      if (holder && edgeId(holder) !== edgeId(one.edge) && !sees(holder)) throw new UndoBlockedError({ ok: false, ops: [], blockedBy: [], includeBatches: [], code: "depends-on-unseen", message: UNSEEN_LATER });
    }
  },

  mayUndo<S extends AnySchema>(this: Store<S>, batchIds: string | readonly string[], principal: Principal = this.by as Principal): MayUndo {
    return this.judgedBehind(principal)?.mayUndo(batchIds, principal) ?? this.mayUndoHere(batchIds, principal);
  },

  /** `mayUndo`, over this store as it is. */
  mayUndoHere<S extends AnySchema>(this: Store<S>, batchIds: string | readonly string[], principal: Principal): MayUndo {
    const ids = typeof batchIds === "string" ? [batchIds] : batchIds;
    // A seat bounded by another's sight that is served the app as it is now is told what such a seat is: it made none of it.
    if (!presentAlone(principal)) return seatMayUndo(this, ids, principal);
    const owned = ownBatches(this, ids, principal);
    if (!owned) return { ok: false, refusal: notYours() };
    const told = seatMayUndo(this, ids, principal);
    if (told.ok) return told;
    return told.check && !told.check.ok ? { ok: false, check: presentCheck(told.check, owned) } : { ok: false, refusal: owned === "own" ? { mutation: "undo", wouldNeed: [], message: NO_LONGER } : notYours() };
  },

  /** An undo check as a seat other than the host is told it: its sentence, over the log as that seat sees it, and no op. */
  toldCheck<S extends AnySchema>(this: Store<S>, check: UndoCheck & { readonly ok: false }, ids: readonly string[], principal: Principal): UndoCheck {
    const sighted = (this.policy?.sees?.length ?? 0) > 0;
    if (busyHeld(this, check, principal)) return busyRefusal(check);
    const seen = sighted ? seatUndoCheck(this, ids, principal) : check;
    // Refused only over what the seat cannot see: told so, and nothing of why the whole log refuses it, as `undo` throws it.
    if (seen.ok) return { ok: false, ops: [], blockedBy: [], includeBatches: [], code: "depends-on-unseen", message: UNSEEN_LATER };
    return { ok: false, ops: [], blockedBy: [], includeBatches: [], code: seen.code, message: seen.message, ...(seen.reason ? { reason: seen.reason } : {}) };
  },

  /** The record a seat was bound to just before `seq`: from the bindings where the log begins, through every one it holds since. Undefined where it was bound to none. */
  boundWhen<S extends AnySchema>(this: Store<S>, seat: string, seq: number): string | undefined {
    let record = [...boundAtHorizon(this)].find(([, one]) => one === seat)?.[0];
    for (const op of this.log.all()) {
      if (op.seq >= seq) break;
      for (const primitive of op.primitives) {
        if (primitive.op === "add-node" && (primitive.node as Record<string, unknown>)[PERSON_SEAT] === seat) record = primitive.node.id;
        else if (primitive.op === "patch-node" && Object.hasOwn(primitive.after, PERSON_SEAT)) {
          if (primitive.after[PERSON_SEAT] === seat) record = primitive.id;
          else if (record === primitive.id) record = undefined;
        }
      }
    }
    return record;
  },

  /** Why a binding among these ops stays (`BINDING.undo`), or nothing. */
  bindingKept<S extends AnySchema>(this: Store<S>, ops: readonly Operation[]): Refusal | undefined {
    for (const target of ops) {
      // Judged as the change its undo chain begins with, however often it was taken back and put back.
      const root = this.rootOf(target);
      if (!isBindingAct(root.mutation?.name)) continue;
      const kept = BINDING.undo ? BINDING.undo(this, target, root) : "This binding cannot be taken back here.";
      if (kept) return { mutation: "undo", wouldNeed: [], message: kept };
    }
    return undefined;
  },

  /** What refuses `author` taking these ops back, or nothing: what you may undo is what you may have done. */
  undoRefusal<S extends AnySchema>(this: Store<S>, ops: readonly Operation[], author: Author | Principal): Refusal | undefined {
    // Asked of `@graview/core/tidying`; a store that has not loaded it offers no way back it cannot judge.
    const stop = DECLINES.undoRefusal ? DECLINES.undoRefusal(this, ops, author) : ops.some((target) => target.undoes !== undefined && target.mutation === null && (target.lineage?.stopsKind || target.lineage?.liftedStop)) ? { mutation: "undo", wouldNeed: [], message: "This cannot be taken back here yet." } : undefined;
    if (stop) return stop;
    /*
     * A BINDING STAYS ONCE ITS SEAT HAS ACTED AS THE RECORD (Roadmap
     * f-invite-binds-existing-person): taking it back would leave what they
     * did to whoever is bound there next. Judged by `@graview/core/binding`;
     * a store that has not loaded it takes no binding back.
     */
    const kept = this.bindingKept(ops);
    if (kept) return kept;
    // Taken back by whoever may make it, with a policy or without one: the host's own seat (Roadmap f-rebind-follow-ups).
    for (const target of ops) {
      const root = this.rootOf(target);
      if (!isBindingAct(root.mutation?.name) || !BINDING.judged) continue;
      const verdict = BINDING.judged(this, root.mutation!, author as Principal);
      if (!verdict.ok) return { ...verdict.refusal, message: `Not permitted to undo "${target.intent}": ${verdict.refusal.message}` };
    }
    if (this.policy || this.publisher || cameByLink(author as Principal)) {
      for (const target of ops) {
        /*
         * AN UNDO OF AN UNDO PUTS BACK THE CHANGE IT TOOK BACK, and is judged
         * as that change — redo is one, and let through unasked it put back
         * an act its seat was refused. Undoing that again takes the change
         * back once more, judged as it again: however long the chain, the
         * change at its root.
         */
        const judged = this.rootOf(target);
        const by = actingAs(judged.author as Principal).id;
        /*
         * A SEAT EVERY SIGNED-OUT VISITOR SHARES TAKES BACK ONLY WHAT THE SAME
         * VISITOR DID: the host's key for the one visitor behind it
         * (`visitorKey`, kept on the op), never the seat's id, which is every
         * visitor's. A seat that names no visitor takes nothing back. A vote
         * is judged below by its voter (`advisoryVoterOf`), in its own words.
         */
        if (judged.vote === undefined && isSharedSeat(author) && !isSystem(author as Principal)) {
          const visitor = visitorAskerOf(author as Principal);
          if (visitor === undefined || !isSharedSeat(judged.author) || visitorAskerOf(judged.author as Principal) !== visitor) {
            return { mutation: "undo", wouldNeed: [], message: `Not permitted to undo "${target.intent}": ${visitor === undefined ? "sign in to take back a change." : "only whoever made it takes it back."}` };
          }
        }
        // A vote is its voter's to take back (Roadmap f-suggestion-votes), the system's, or a seat's the policy grants every act.
        if (judged.vote !== undefined) {
          // An advisory vote is its visitor's, not the shared seat's (Roadmap f-votes-shared-seat): another stranger on the same seat may not take it back.
          if (judged.vote.advisory && !isSystem(author as Principal) && advisoryVoterOf(author as Principal) !== judged.vote.voter && !(this.policy && this.grantsEveryAct(author as Principal))) {
            return { mutation: "undo", wouldNeed: [], message: `Not permitted to undo "${target.intent}": only whoever voted takes their vote back.` };
          }
          // With no policy, too, of people who came by the app's link: they read, and take back only what was their own.
          if ((this.policy || cameByLink(author as Principal)) && !isSystem(author as Principal) && by !== actingAs(author as Principal).id && !this.grantsEveryAct(author as Principal)) {
            return { mutation: "undo", wouldNeed: [], message: `Not permitted to undo "${target.intent}": only whoever voted takes their vote back.` };
          }
          continue;
        }
        // A suggestion is taken back by who made it, or decided by whoever may make its change: a seat that may not has a vote.
        if (judged.suggests && !isSystem(author as Principal) && (judged.author.kind !== author.kind || judged.author.id !== author.id)) {
          const no = judged.suggests.map((call) => this.permitsHere(call, author as Principal)).find((verdict) => !verdict.ok);
          /*
           * Said in one short sentence: who decides it, and what this seat
           * may do instead. The suggestion's own words name its records, and
           * the refusal of its change said "Not permitted" a second time.
           */
          if (no && !no.ok) return { ...no.refusal, message: this.suggestionWaits(target, no.refusal, author as Principal) };
          continue;
        }
        if (!judged.mutation) {
          // A change that changed nothing (a suggestion, an announcement) is anybody's who sees it to take back: declining a suggestion is one.
          if (judged.primitives.length === 0) continue;
          /*
           * A CHANGE NO ACT MADE — an import, a sync, a connection, a host's
           * repair (`applyPrimitives`) — has no act to judge it as, and its
           * author was its authority. It is taken back by the system, by
           * whoever made it, or by a seat the policy grants every act.
           */
          if ((this.policy || cameByLink(author as Principal)) && !isSystem(author as Principal) && by !== actingAs(author as Principal).id && !this.grantsEveryAct(author as Principal)) {
            return { mutation: "undo", wouldNeed: [], message: `Not permitted to undo "${target.intent}": no act made it, so only whoever did may take it back.` };
          }
          continue;
        }
        /*
         * AND AN ACT DONE AS ITS AUTHOR (`$me`, `ctx.me`) IS THEIRS TO TAKE
         * BACK: it wrote their own record where its call never named it, so
         * the same call by another would have done something else. "Vote for
         * it" is everybody's to run, and undoing Ann's was taking back her vote.
         */
        /* What the act wrote as them: the profile's person, where they were one. */
        // Or the record the seat was bound to last, where it is bound to none now: what it did is still theirs.
        const seatOfAuthor = seatPersonOf(judged.author);
        const doneAs = meOf(this.seated(judged.author)) ?? (seatOfAuthor === undefined ? undefined : everBound(this as never).get(seatOfAuthor));
        // And the record it was done as then: a person moved to another record since still did what they did as the first (Roadmap f-rebind-after-acting).
        const doneAsThen = seatOfAuthor === undefined ? undefined : this.boundWhen(seatOfAuthor, judged.seq);
        const named = (value: unknown, id: string | undefined) => id !== undefined && (JSON.stringify(value) ?? "").includes(JSON.stringify(id));
        const names = (value: unknown) => named(value, doneAs) || (doneAsThen !== doneAs && named(value, doneAsThen));
        const verdict =
          by !== undefined && by !== actingAs(author as Principal).id && !isSystem(author as Principal) && !names(judged.mutation.args) && names(judged.primitives)
            ? { ok: false as const, refusal: { mutation: judged.mutation.name, wouldNeed: [], message: "it was done as somebody else." } }
            : this.judged(judged.mutation, author as Principal, true);
        if (!verdict.ok) return { ...verdict.refusal, message: `Not permitted to undo "${target.intent}": ${verdict.refusal.message}` };
      }
    }
    return undefined;
  },

  /** Why a seat may not take back somebody else's suggestion: who decides it, and whether this seat has a vote on it instead. */
  suggestionWaits<S extends AnySchema>(this: Store<S>, target: Operation, refusal: Refusal, author: Principal): string {
    // Refused for something other than a role this seat lacks: that reason, which names no record.
    if (refusal.wouldNeed.length === 0 || refusal.wouldNeed.some((role) => author.roles?.includes(role))) return refusal.message;
    const decides = `That suggestion waits for ${rolesSaid(refusal.wouldNeed)} to decide.`;
    const votes = this.mutations.has(VOTE_SUGGESTION) && this.permitsHere({ name: VOTE_SUGGESTION, args: { suggestion: target.id, vote: "for" } }, author).ok;
    return votes ? `${decides} You can vote on it, but not take it back.` : `${decides} You cannot take it back.`;
  },
} satisfies Pick<Store<AnySchema>, "previewUndo" | "undo" | "undoing" | "refuseUnseenLinkIds" | "mayUndo" | "mayUndoHere" | "toldCheck" | "boundWhen" | "bindingKept" | "undoRefusal" | "suggestionWaits">;
