import { keptMaking } from "../graph/touched.js";
import { GraphError } from "../graph/graph.js";
import { EMPTY_DIFF, type GraphDiff } from "../graph/diff.js";
import { type Primitive, normalize, writesOf } from "../graph/primitives.js";
import { keepLinked, keepsLinked } from "../keep-linked.js";
import type { InvariantContext } from "../invariants/types.js";
import type { MutationCall } from "../mutations/types.js";
import { namesMade, resolveMade } from "../mutations/made.js";
import type { Author, Operation } from "../ops/types.js";
import { type Lineage, lineageOf } from "../ops/lineage.js";
import { VOTING } from "../mutations/vote-suggestion.js";
import { TYPE_TEXT } from "../text/typing-hook.js";
import { isAutomated, isTidyingActor } from "../ops/tidying.js";
import { boundedRefusal, isBounded, withValidProfile } from "../permissions/policy.js";
import { PermissionDeniedError, type Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { personaWriteRefusal } from "../rooms/persona-writes.js";
import { isPersonaAct } from "../rooms/persona-acts.js";
import { tellTheWatchOfAnAuthor } from "../watched.js";
import { PUBLISHING } from "../publish.js";
import { WAIT as HELD_WAIT } from "../held-back.js";
import { keptCall, rememberCall } from "../ops/kept-call.js";
import type { AppendOp, ApplyOptions, ApplyResult, Store } from "../store.js";
import { FAR_BATCH, LINK_STATE, ReceiveError, given, hostBare, isFarBatch, keptAuthor, keptAuthorOn, madeBare } from "./common.js";

/*
 * WRITES: an act applied and kept (`apply`, `applyAll`), a host's own ops
 * (`append`) and primitives (`applyPrimitives`) — the one path every
 * change a store keeps takes. Each is a `Store` method, moved here
 * whole, its `this` the store.
 */

export const WRITES_METHODS = {
  /**
   * `applyAll` itself. Kept apart so a rebase applies pending calls again
   * through the store's own path, whatever a host has wrapped `applyAll` in
   * (`openRemote` sends each one down the wire).
   */
  applying<S extends AnySchema>(this: Store<S>, asked: readonly MutationCall[], options: ApplyOptions, context?: InvariantContext): ApplyResult<S> {
    // A reader's change, as its view judges and lands it (`judgedBehind`).
    const behind = this.judgedBehind(options.author ?? this.by, options);
    if (behind) return behind.applyAll(asked, options);
    // One gesture reads one instant: every act of it, what follows them, and the rules judged after (Graview HQ feature:f-held-day-everywhere).
    if (this.heldRulesDay === undefined) return this.heldOver(options.at, () => this.applying(asked, options, context));
    if (options.links === undefined) return this.applyingCalls(asked, options, context);
    // The host's answers for the links it writes, read where each is judged (`linkRefusal`).
    const was = this[LINK_STATE];
    this[LINK_STATE] = { answered: options.links };
    try {
      return this.applyingCalls(asked, options, context);
    } finally {
      this[LINK_STATE] = was;
    }
  },

  applyingCalls<S extends AnySchema>(this: Store<S>, asked: readonly MutationCall[], options: ApplyOptions, context?: InvariantContext): ApplyResult<S> {
    // Each act by the name the store gives it, however the call spelled it.
    const calls = asked.map((call) => this.spelledCall(call));
    this.writable(calls[0]?.name ?? "apply");
    // Never a preview written back as the value, nor typing into text not here yet (Graview HQ feature:f-page-keeps-its-copy).
    const waiting = this.heldBack.ever ? this.heldBack.refusal(this.readNode, calls, TYPE_TEXT) : undefined;
    if (waiting !== undefined) throw new GraphError(waiting);
    const batch = this.ownBatch(options.batch, options[FAR_BATCH]) ?? this.mintBatch("batch");
    const author = withValidProfile(options.author ?? this.by);
    // A seat bounded by another's sight changes nothing, whatever the policy (Graview HQ feature:f-seat-bounded-by-another-seat).
    if (isBounded(author as Principal)) throw new PermissionDeniedError(boundedRefusal(calls[0]?.name ?? "apply"));
    const lineage = this.heldLineage(lineageOf(options.lineage), author, calls);
    const ops: Operation[] = [];
    const allPrimitives: Primitive[] = [];
    const reads = new Set<string>();
    const writes = new Set<string>();
    const intents: string[] = [];

    const before = this.violations(context);
    const kept = this.log.length;
    let undone = false;

    /*
     * Permission is checked for the WHOLE gesture before any of it runs.
     *
     * A batch that applied three of five mutations and then refused the
     * fourth would leave the graph in a state nobody asked for, and the
     * rollback below is for errors rather than for policy. Refusing first is
     * also the honest answer to "may I do this": the answer must not depend
     * on how far through the list you got.
     */
    /*
     * AND AN AGENT IS HELD TO WHAT IT WAS DECLARED ABLE TO DO.
     *
     * Checked here rather than only in the tool runtime, because the runtime
     * is one path and `store.apply` is the one everything else uses — an app
     * applying a model's plan itself went straight past the allowlist, and
     * every app would have had to remember to re-implement it. The roles a
     * seat holds say what it may do at all; `may` narrows what THIS provider
     * was brought in for, and the narrower of the two wins.
     */
    const permitted = (call: MutationCall, as: Author | Principal = author) => this.permittedTo(call, as);
    const declared = (call: MutationCall, as: Author | Principal = author) => this.declaredTo(call, as);
    /* A call that names a record an earlier call makes (`{ $made: n }`, FR-193) is asked once that record is there to name. */
    const naming = calls.map(namesMade);
    calls.forEach((call, at) => naming[at] || permitted(call));
    calls.forEach((call, at) => naming[at] || declared(call));
    /*
     * THE GESTURE'S CALLS, AND WHAT ONE OF THEM HAS THE APP'S OWN ACTOR MAKE
     * (Roadmap f-suggestion-votes): a vote that brings a suggestion to the
     * declaration's `autoAcceptAt` queues the suggestion's calls behind it,
     * as the actor, in this same gesture — one batch, one undo, one answer
     * to whoever sent it — and the people who voted decided it, so the
     * declaration's `tidying` does not stand in the actor's way (`decided`).
     */
    const queue: { readonly sent: MutationCall; readonly as: Author | Principal; readonly lineage: Lineage | undefined; readonly decided: boolean }[] = calls.map((sent) => ({ sent, as: author, lineage, decided: false }));
    /*
     * THE APP'S OWN ACTOR IS HELD TO WHAT PEOPLE SAID: a change a person
     * declined is not made again, a record a person said to leave alone is
     * not changed, and what the declaration says is never tidied is not
     * tidied on its own (`@graview/core/tidying`). Each refused in a
     * sentence, and the whole gesture with it.
     */
    const automated = isAutomated(author);
    if (automated) this.refuseDeclined(calls, author);
    if (isTidyingActor(author)) this.refuseStopped(calls, author, this.suggesting);
    if (!this.rehearsing) tellTheWatchOfAnAuthor(author.id);

    /* The first record each call made, for a later call that names it (FR-193). */
    const madeIds: (string | undefined)[] = [];
    const minted: (string | undefined)[] = [];
    /*
     * A CLIENT'S OWN ID, A HINT (Roadmap f-1-0-client-ids). A call it applied
     * first says the id it minted there (`mintedHint`); the record is made
     * under it when it is free, and minted as ever when somebody holds it —
     * and a later call of this change naming the hint names the record made.
     */
    const renamed = new Map<string, string>();
    const rename = (value: unknown): unknown => (typeof value === "string" ? (renamed.get(value) ?? value) : Array.isArray(value) ? value.map(rename) : value);
    // What the gesture writes, journaled as it goes: the way back if any of it is refused, and what it changed (Graview HQ feature:f-live-write-costs-what-it-touches). Begun once nothing can refuse it before a write, so every way out of the `try` closes it.
    const trial = this.graph.begin();
    /* The personas this gesture makes, for whose one is and what it is called as it is made. */
    const personasMade = new Set<string>();
    const personaOwners = new Map<string, readonly string[]>();
    const personaWrite = (primitives: readonly Primitive[], act: string, personaAct: boolean, as: Author | Principal, applied = false): void => {
      const why = personaWriteRefusal({ schema: this.schema as AnySchema, graph: this.graph, author: this.seated(as), policed: this.policy !== undefined, personaAct, applied, made: personasMade, owners: personaOwners }, primitives);
      if (why !== undefined) this.refuse({ mutation: act, wouldNeed: [], message: why }, as.id);
    };
    try {
      /* A PROFILE'S PERSON, MADE ON FIRST USE: its own op, in this batch, so a refused gesture keeps none of it and a client's optimism is rebased with the rest. */
      const person = this.personToMake(author, batch, options);
      if (person) {
        this.graph.applyPrimitives(person.primitives);
        this.log.append(person);
        this.stamped(person);
        ops.push(person);
        allPrimitives.push(...person.primitives);
        writes.add(person.writes[0]!);
      }
      for (let at = 0; at < queue.length; at++) {
        const { sent, as, lineage: lined, decided } = queue[at]!;
        const named = at < naming.length ? naming[at]! : namesMade(sent);
        const { mintedHint: hint, ...plain } = sent;
        const asked = renamed.size ? { ...plain, args: Object.fromEntries(Object.entries(plain.args).map(([key, value]) => [key, rename(value)])) } : plain;
        const call = named ? resolveMade(asked, madeIds, at) : asked;
        /* And again once a profile's person is here: what its act links could not be read before (`ownEnd`). */
        if (named || decided || person) (permitted(call, as), declared(call, as));
        const definition = this.mutation(call.name);
        if (definition === this.publisher) {
          const op = PUBLISHING.op!(this, { id: this.nextId(), at: this.now() }, call, batch, keptAuthor(as as Principal), { ...options, ...given("lineage", lined) });
          ops.push(op);
          intents.push(op.intent);
          continue;
        }
        if (definition === this.voter) {
          // A vote on a suggestion (Roadmap f-suggestion-votes): its op, judged as the voter sees the suggestion, and nothing of the graph.
          if (!VOTING.op) throw new GraphError("Load @graview/core/tidying to vote on a suggestion.");
          const op = keptAuthorOn(VOTING.op(this, { id: this.nextId(), at: this.now() }, call, batch, as as Principal, options));
          this.log.append(op);
          ops.push(op);
          intents.push(op.intent);
          // At the declaration's `autoAcceptAt`, the suggestion is made here, in the same gesture, by the app's own actor — when the actor would be let.
          const accept = VOTING.accepting?.(this, op);
          if (accept && "declines" in accept) {
            // Not made, as whoever suggested it may not make it now: declined in the vote's own gesture, so taking the vote back brings it back.
            const declined: Operation = {
              id: this.nextId(),
              seq: this.log.length,
              batch,
              author: keptAuthor(accept.author),
              intent: accept.intent,
              mutation: null,
              primitives: [],
              reads: [],
              writes: [],
              ...(op.described ? { described: op.described } : {}),
              at: this.now(),
              undoes: accept.declines.id,
              ...given("via", options.via),
              ...given("undoneLineage", accept.declines.lineage),
            };
            this.log.append(declined);
            ops.push(declined);
            intents.push(declined.intent);
            continue;
          }
          if (accept && this.wouldKeep(accept.calls, accept.author, accept.lineage)) for (const made of accept.calls) queue.push({ sent: made, as: accept.author, lineage: lineageOf(accept.lineage), decided: true });
          continue;
        }
        if (definition === this.proposer) {
          // A proposal (Roadmap f-proposals-for-review): a suggestion with its author as its maker, and nothing of the graph until it is accepted.
          const op = this.proposal(call, batch, as as Principal, options.via);
          if (!op) continue;
          this.log.append(op);
          ops.push(op);
          intents.push(op.intent);
          continue;
        }
        const compiled = this.judgedCall(definition, call, as, decided, hint);
        if (hint !== undefined && compiled.firstMinted !== undefined && compiled.firstMinted !== hint) renamed.set(hint, compiled.firstMinted);
        /*
         * AN ACT THAT DID NOTHING DOES NOT GO IN THE HISTORY.
         *
         * A mutation whose body decided to do nothing — the guard against a
         * self-referential edge is the one every scaffolded app carries —
         * compiles to no primitives. Logged anyway, it put a line in the
         * activity rail saying a thing had happened, with an undo beside it
         * that undid nothing, and wrote a record that replays to nothing on
         * every future load. The call is still legal and still returns; it
         * simply leaves no trace, because it left no trace.
         */
        if (compiled.primitives.length === 0) continue;
        minted[at] = compiled.firstMinted;
        /*
         * WHAT FOLLOWS IT (Roadmap f-keep-linked): the records that derive
         * from what this changed take their values from it, and a change
         * to one of those goes back to its source — in this op, so one undo
         * takes both back. Applied to the graph as they are worked out.
         */
        // A record an act adds is made by this op, whatever it said of its making (`touched.ts`).
        const made = this.asSplices(compiled.primitives, options.base).map(normalize).map(madeBare);
        // A write over text whose whole has not arrived waits for it: what it was made from may be the preview (Graview HQ feature:f-page-keeps-its-copy).
        if (this.heldBack.any && made.some((one) => one.op === "patch-node" && Object.keys(one.after).some((field) => this.isDeferred(one.id, field)))) throw new GraphError(HELD_WAIT);
        personaWrite(made, call.name, isPersonaAct(definition), as);
        this.graph.applyPrimitives(made);
        // Long text a splice wrote is kept once, in the log, and not again in the call (`keptCall`).
        const keeps = keptCall(call, made, (id, field) => (this.graph.getNode(id) as Record<string, unknown> | undefined)?.[field]);
        // A change that keeps a record as Busy leaves nothing of it in what follows it, where what follows cannot be worked out either.
        const keeping = options.keptBusy !== undefined && (as as Principal | undefined)?.kind === "system";
        const following = keepsLinked(this.schema) ? keepLinked(this.schema, this.graph, made, { mayWriteBack: this.writesBack(as as Principal), heldDay: this.heldRulesDay, clearUnworked: keeping }).map(normalize) : [];
        if (following.length > 0) personaWrite(following, call.name, false, as, true);
        madeIds[at] =compiled.primitives.find((primitive): primitive is Extract<Primitive, { op: "add-node" }> => primitive.op === "add-node")?.node.id;
        const op: Operation = {
          id: this.nextId(),
          seq: this.log.length,
          batch,
          author: keptAuthor(as),
          /*
           * THE ACT'S OWN SENTENCE, kept; what the gesture was for goes
           * beside it (FR-18). An act with no `describe` has no sentence of
           * its own, only `close-item(id="deposit")`, and there the caller's
           * words ("Close it", the button's) are the better one.
           */
          intent: definition.describe !== undefined ? compiled.intent : (options.intent ?? compiled.intent),
          ...given("batchIntent", options.intent),
          mutation: keeps,
          /*
           * NORMALIZED on the way into the record: a patch that clears a
           * field says so with a value rather than with an absence, or the
           * instruction is lost the moment the op is written to JSON and the
           * inverse quietly does nothing. See `normalize` in primitives.ts.
           */
          primitives: [...made, ...following],
          reads: compiled.reads,
          writes: following.length > 0 ? [...new Set([...compiled.writes, ...following.flatMap(writesOf)])] : compiled.writes,
          // Which records its sentence read, so a reader who may not see one is not handed the sentence (FR-55).
          ...(definition.describe !== undefined && compiled.described && compiled.described.length > 0 ? { described: compiled.described } : {}),
          ...given("mergedInto", compiled.mergedInto),
          at: this.now(),
          ...given("via", options.via),
          ...given("lineage", lined),
          // Said by a connection's own landing alone: a system author.
          ...given("keptBusy", (as as Principal | undefined)?.kind === "system" ? options.keptBusy : undefined),
        };
        rememberCall(op, call);
        this.log.append(op);
        // Every record it wrote says when, and who (`touched.ts`).
        this.stamped(op);
        ops.push(op);
        allPrimitives.push(...op.primitives);
        for (const id of op.reads) reads.add(id);
        for (const id of op.writes) writes.add(id);
        intents.push(op.intent);
      }
      /* A gesture that made nothing leaves nothing, a person with nothing done by them among it. */
      if (person && ops.length === 1) {
        this.putBack(trial, kept);
        undone = true;
        ops.length = 0;
        allPrimitives.length = 0;
        writes.clear();
      }
    } catch (error) {
      // A batch refused part way keeps none of it: the graph, and the ops it had logged before the refusal.
      if (!undone) this.putBack(trial, kept);
      throw error;
    }

    // What the act wrote, never the whole graph again (W-205).
    const diff = undone ? (EMPTY_DIFF as GraphDiff<never>) : trial.diff();
    let touched: ReturnType<typeof trial.touched> | undefined;
    if (!undone) {
      this.admitted(options, ops, allPrimitives, diff, trial, kept);
      touched = trial.touched();
      trial.end();
    }
    const after = this.violations(context);
    this.notify(diff, ops, touched);

    return {
      batch,
      ops,
      ...(minted.length > 0 ? { minted } : {}),
      diff,
      primitives: allPrimitives,
      reads: [...reads],
      writes: [...writes],
      intent: options.intent ?? intents.join("; "),
      ...this.moved(before, after),
      violationsAfter: after,
      ...this.stillChecking(),
    };
  },

  append<S extends AnySchema>(this: Store<S>, ops: readonly AppendOp[], options: { readonly batch?: string } = {}): readonly Operation[] {
    this.writable("append");
    if (isFarBatch(options.batch) || ops.some((made) => isFarBatch((made as { readonly batch?: unknown }).batch))) throw new GraphError("A far: batch is a change from another app's: a host's ops name a batch of their own.");
    if (ops.length === 0) return [];
    const taken = new Set(this.log.all().map((op) => op.id));
    let batch: string | undefined;
    const built: Operation[] = ops.map((made, index) => {
      // A host says nothing of when a record was made, an undo it makes included: only the framework's own undo puts one back as it was (`touched.ts`).
      const primitives = made.primitives.map(normalize).map(hostBare);
      const op: Operation = {
        id: made.id ?? this.nextId(),
        seq: this.log.length + index,
        batch: made.batch ?? options.batch ?? (batch ??= this.mintBatch("batch")),
        author: keptAuthor(made.author),
        intent: made.intent,
        ...given("batchIntent", made.batchIntent),
        mutation: made.mutation ?? null,
        primitives,
        reads: made.reads ?? [],
        writes: made.writes ?? [...new Set(primitives.flatMap(writesOf))],
        at: made.at ?? this.now(),
        ...given("undoes", made.undoes),
        ...given("via", made.via),
        ...given("lineage", lineageOf(made.lineage)),
        ...given("described", made.described),
        ...given("sentOut", made.sentOut),
        ...given("hostActed", made.hostActed),
      };
      if (taken.has(op.id)) throw new GraphError(`Op "${op.id}" (${op.intent}) is already in the log`, "A host-made op needs an id of its own; leave `id` out and the store mints one.");
      taken.add(op.id);
      return op;
    });
    const trial = this.graph.begin();
    for (const op of built) {
      try {
        this.graph.applyPrimitives(op.primitives, { restoring: op.undoes !== undefined });
      } catch (error) {
        trial.rollBack();
        throw new ReceiveError(op, error);
      }
    }
    const kept = this.log.length;
    for (const op of built) {
      this.log.append(op);
      this.stamped(op);
    }
    const diff = trial.diff();
    // A host's ops are held to the app's limits as an act's are: an import past them is refused whole.
    this.limited(built, diff, trial, kept);
    const touched = trial.touched();
    trial.end();
    // An id or batch the host named is the log's now: the next one minted counts past it (FR-204).
    this.countPast(built);
    for (const op of built) tellTheWatchOfAnAuthor(op.author.id);
    this.notify(diff, built, touched);
    return built;
  },

  applyPrimitives<S extends AnySchema>(this: Store<S>, primitives: readonly Primitive[], options: ApplyOptions = {}): ApplyResult<S> {
    // What follows a host's change reads one instant too, and its rules are judged on that day.
    if (this.heldRulesDay === undefined) return this.heldOver(options.at, () => this.applyPrimitives(primitives, options));
    this.writable("apply-primitives");
    const batch = this.ownBatch(options.batch) ?? this.mintBatch("batch");
    const author = withValidProfile(options.author ?? this.by);
    const before = this.violations();
    const trial = this.graph.begin();
    const kept = this.log.length;
    const intent = options.intent ?? "Apply a change";
    const lineage = this.heldLineage(lineageOf(options.lineage), author);
    const handed = keptMaking({ primitives: this.asSplices(primitives, options.base).map(normalize) }).primitives;
    // Said by a connection's own system alone: a change that keeps a record as Busy, kept though it change nothing (what follows it, said again).
    const keeping = options.keptBusy !== undefined && author.kind === "system" ? options.keptBusy : undefined;
    // What follows it (Roadmap f-keep-linked), worked out on the graph as it lands: the host's change keeps derived records in step too.
    let recorded = handed;
    try {
      this.graph.applyPrimitives(handed);
      // A change that keeps a record as Busy brings what follows it into step with it, and clears there what cannot be worked out.
      const touching: Primitive[] = keeping ? [...handed, { op: "patch-node", id: keeping.id, before: {}, after: {} }] : handed;
      if (keepsLinked(this.schema)) recorded = [...handed, ...keepLinked(this.schema, this.graph, touching, { mayWriteBack: this.writesBack(author as Principal), heldDay: this.heldRulesDay, clearUnworked: keeping !== undefined }).map(normalize)];
    } catch (error) {
      this.putBack(trial, this.log.length);
      throw error;
    }
    const ops: Operation[] = [];
    if (recorded.length > 0 || keeping) {
      const op: Operation = {
        id: this.nextId(),
        seq: this.log.length,
        batch,
        author: keptAuthor(author),
        intent,
        mutation: null,
        primitives: recorded,
        // A change that keeps a record as Busy reads it: served withheld to a seat it is kept from.
        reads: keeping ? [keeping.id] : [],
        writes: [...new Set(recorded.flatMap(writesOf))],
        at: this.now(),
        ...given("via", options.via),
        ...given("lineage", lineage),
        ...given("keptBusy", keeping),
      };
      this.log.append(op);
      this.stamped(op);
      ops.push(op);
      tellTheWatchOfAnAuthor(author.id);
    }
    const diff = trial.diff();
    this.limited(ops, diff, trial, kept);
    const touched = trial.touched();
    trial.end();
    const after = this.violations();
    this.notify(diff, ops, touched);
    return {
      batch,
      ops,
      diff,
      primitives: recorded,
      reads: [],
      writes: ops[0]?.writes ?? [],
      intent,
      ...this.moved(before, after),
      violationsAfter: after,
      ...this.stillChecking(),
    };
  },
} satisfies Pick<Store<AnySchema>, "applying" | "applyingCalls" | "append" | "applyPrimitives">;
