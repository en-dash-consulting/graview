import { servedLike } from "../served-touches.js";
import { applyHoldingMomentsFromBefore } from "../graph/hold-from-before.js";
import { Graph, GraphError } from "../graph/graph.js";
import { type Primitive, normalize } from "../graph/primitives.js";
import { keepLinked, keepsLinked } from "../keep-linked.js";
import { evaluate } from "../invariants/engine.js";
import type { InvariantContext, Violation } from "../invariants/types.js";
import { compileMutation } from "../mutations/define-mutation.js";
import { InvalidArguments } from "../mutations/invalid-arguments.js";
import type { AnyMutationDefinition, MutationCall } from "../mutations/types.js";
import { OperationLog } from "../ops/log.js";
import type { Author } from "../ops/types.js";
import type { Lineage } from "../ops/lineage.js";
import { PERSON_SEAT } from "../graph/archived.js";
import { ActRefusal } from "../refused.js";
import { VOTING } from "../mutations/vote-suggestion.js";
import { TYPE_TEXT, TYPING } from "../text/typing-hook.js";
import { isAutomated, isTidyingActor, tidyingRefusal } from "../ops/tidying.js";
import { actingAs, cameByLink, profileOf, seatPersonOf, withValidProfile } from "../permissions/policy.js";
import { FIELD_SIGHT } from "../permissions/sight.js";
import type { Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { personaWriteRefusal } from "../rooms/persona-writes.js";
import { isPersonaAct } from "../rooms/persona-acts.js";
import { tellTheWatchOfAnInputRefusal } from "../watched.js";
import { PUBLISH, PUBLISHING } from "../publish.js";
import { LIMITS } from "../limits-hook.js";
import { type Preview, Store } from "../store.js";
import { PREVIEW_BATCH } from "./common.js";

/*
 * WHAT A CALL WOULD DO, BEFORE ANYTHING IS KEPT: `preview`, the rehearsal
 * store it runs on, and the questions a surface asks of a call it has not
 * sent (`wouldChange`, `wouldDo`, `wouldApply`, `judgedAs`). Each function is
 * a `Store` method, moved here whole, its `this` the store.
 */

/** A graph to rehearse on, judged as this store judges writes; another reading that no longer fits the declaration is still loaded, as the past loads it. */
function rehearsedGraph<S extends AnySchema>(store: Store<S>, graph: Pick<Graph<S>, "snapshot">, validate = store.validate): Graph<S> {
  const snapshot = graph.snapshot();
  try {
    return Graph.from(store.schema, snapshot, { validate });
  } catch (error) {
    if (!validate) throw error;
    return rehearsedOver(store, snapshot);
  }
}
/** A reading that no longer fits the declaration, loaded as written. */
const rehearsedOver = <S extends AnySchema>(store: Store<S>, snapshot: ReturnType<Graph<S>["snapshot"]>): Graph<S> => Graph.from(store.schema, snapshot, { validate: false });

export const PREVIEW_METHODS = {
  wouldChange<S extends AnySchema>(this: Store<S>, call: MutationCall, author?: Principal): boolean {
    const behind = this.judgedBehind(author ?? this.by);
    if (behind) return behind.wouldChange(call, author);
    try {
      return compileMutation(this.graph, this.mutation(call.name), call.args, this.sighted(author)).primitives.length > 0;
    } catch {
      // An act that cannot even compile is not one that changes nothing; let
      // whoever asked find out the honest way.
      return true;
    }
  },

  wouldDo<S extends AnySchema>(this: Store<S>, calls: readonly MutationCall[], author: Author | Principal = this.by): readonly ("changes" | "nothing" | { readonly refused: unknown })[] {
    const behind = this.judgedBehind(author);
    if (behind) return behind.wouldDo(calls, author);
    const as = withValidProfile(author) as Principal;
    const person = this.personFor(as);
    return person ? this.withPersonMade(as).compiledEach(calls, as) : this.compiledEach(calls, as);
  },

  /**
   * THE STORE AS IT WOULD BE WITH A PROFILE'S PERSON MADE: one copy, kept
   * while this store's `version` stands, so every call a face asks of it in
   * one look — each act over every chosen record — is judged on the same copy.
   */
  withPersonMade<S extends AnySchema>(this: Store<S>, author: Principal): Store<S> {
    const key = JSON.stringify([this.version, this.log.length, actingAs(author).id, seatPersonOf(author), profileOf(author)?.name]);
    if (this.personMade?.key === key) return this.personMade.twin;
    const twin = this.rehearsal();
    const made = twin.personToMake(author, PREVIEW_BATCH, {});
    if (made) {
      twin.graph.applyPrimitives(made.primitives);
      twin.log.append(made);
      twin.graph.touch(made);
    }
    this.personMade = { key, twin };
    return twin;
  },

  compiledEach<S extends AnySchema>(this: Store<S>, calls: readonly MutationCall[], author: Principal): readonly ("changes" | "nothing" | { readonly refused: unknown })[] {
    const sighted = this.sighted(author);
    return calls.map((call) => {
      try {
        return compileMutation(this.graph, this.mutation(call.name), call.args, sighted).primitives.length > 0 ? "changes" : "nothing";
      } catch (error) {
        return { refused: error };
      }
    });
  },

  /** Who may: the policy's verdict on a call, refused as `apply` refuses it. */
  permittedTo<S extends AnySchema>(this: Store<S>, call: MutationCall, as: Author | Principal): void {
    // A vote is judged with no policy too: a shared seat's vote is refused whether or not the app says who may do what (Roadmap f-votes-shared-seat).
    const voting = this.voter !== undefined && this.mutations.get(call.name) === this.voter;
    const binding = this.isBinder(this.mutations.get(call.name));
    // And people who came by the app's link, who with no policy only read (`permits`).
    const verdict = this.policy || cameByLink(as as Principal) || (this.publisher && call.name === PUBLISH) || voting || binding || this.mutations.get(call.name) === this.proposer ? this.judged(call, as as Principal) : undefined;
    // Rehearsing a proposal, an act its author may propose stands as the reviewer's would (Roadmap f-proposals-for-review).
    if (verdict && !verdict.ok && !(this.proposing && this.mayProposeHere(call, as as Principal))) this.refuse(verdict.refusal, as.id);
  },

  /**
   * ONE CALL JUDGED AS `apply` JUDGES IT once who may has been asked: what
   * it names there for this seat, its input and its own rule (compiled),
   * the mark only binding writes, and what the app's own actor is held to.
   * What it makes, or the refusal thrown.
   */
  judgedCall<S extends AnySchema>(this: Store<S>, definition: AnyMutationDefinition<S>, call: MutationCall, as: Author | Principal, decided: boolean, hint?: string): ReturnType<typeof compileMutation> {
    const missing = this.missingForHere(call, as as Principal);
    if (missing) throw missing;
    // An act takes only the kinds it names: its subject's, and each record argument's. Binding a person says its own refusal.
    if (!this.isBinder(definition)) this.keepsToItsKinds(definition, call);
    let compiled: ReturnType<typeof compileMutation>;
    try {
      compiled = compileMutation(this.graph, definition, call.args, { ...this.sighted(as as Principal), hint });
    } catch (error) {
      // A press the act's own input refused: the watch tells a form filled wrongly from an act offered whole.
      if (error instanceof InvalidArguments && !this.rehearsing) tellTheWatchOfAnInputRefusal(error, as.id);
      throw error;
    }
    // Whose record a person is, only binding says (Roadmap f-invite-binds-existing-person): no other act writes the mark.
    if (!this.isBinder(definition) && compiled.primitives.some((one) => (one.op === "add-node" && Object.hasOwn(one.node, PERSON_SEAT)) || (one.op === "patch-node" && Object.hasOwn(one.after, PERSON_SEAT)))) {
      throw new ActRefusal(`"${definition.title ?? definition.name}" cannot say whose record a person is: only binding an account to it does.`);
    }
    // A record of another app the host says this app may not link (Graview HQ feature:f-any-record-reference): refused in the host's words.
    const linkRefused = (this.refusesLinkTo || this.linksHost) && this.linkRefusal(compiled.primitives, as as Principal);
    if (linkRefused) throw new ActRefusal(`"${definition.title ?? definition.name}" can't link that record: ${linkRefused}`, "forbidden");
    if (isAutomated(as)) {
      const refused = tidyingRefusal(this.schema, this.graph, compiled.primitives, this.authorName(as), { declaration: !this.suggesting && !decided });
      if (refused) this.refuse({ mutation: call.name, message: refused, wouldNeed: [] }, as.id);
    }
    return compiled;
  },

  wouldApply<S extends AnySchema>(this: Store<S>, call: MutationCall, author: Author | Principal, land: (graph: Graph<S>, primitives: readonly Primitive[]) => unknown, seen?: (made: readonly Primitive[]) => void): unknown {
    const behind = this.judgedBehind(author);
    if (behind) return behind.wouldApply(call, author, land, seen);
    const as = withValidProfile(author) as Principal;
    const person = this.personFor(as);
    const store = person ? this.withPersonMade(as) : this;
    const was = store.rehearsing;
    store.rehearsing = true;
    try {
      store.writable(call.name);
      const spelled = store.spelledCall(call);
      store.permittedTo(spelled, as);
      store.declaredTo(spelled, as);
      if (isAutomated(as)) store.refuseDeclined([spelled], as);
      if (isTidyingActor(as)) store.refuseStopped([spelled], as, store.suggesting);
      const definition = store.mutation(spelled.name);
      // Publishing, a vote and a proposal make an op of their own, as `apply` makes it: each judged by making it and keeping none.
      const made = { id: `${PREVIEW_BATCH}:0`, at: store.now() };
      if (definition === store.publisher) return void PUBLISHING.op!(store, made, spelled, PREVIEW_BATCH, as, {});
      if (definition === store.voter) {
        if (!VOTING.op) throw new GraphError("Load @graview/core/tidying to vote on a suggestion.");
        return void VOTING.op(store, made, spelled, PREVIEW_BATCH, as, {});
      }
      if (definition === store.proposer) {
        const ids = (store as unknown as { nextId: () => string }).nextId;
        (store as unknown as { nextId: () => string }).nextId = () => made.id;
        try {
          return void store.proposal(spelled, PREVIEW_BATCH, as, undefined);
        } finally {
          (store as unknown as { nextId: () => string }).nextId = ids;
        }
      }
      const { primitives } = store.judgedCall(definition, spelled, as, false);
      const personasMade = new Set<string>();
      const personaOwners = new Map<string, readonly string[]>();
      const personaWhy = personaWriteRefusal({ schema: store.schema as AnySchema, graph: store.graph, author: store.seated(as), policed: store.policy !== undefined, personaAct: isPersonaAct(definition), made: personasMade, owners: personaOwners }, primitives);
      if (personaWhy !== undefined) store.refuse({ mutation: spelled.name, wouldNeed: [], message: personaWhy }, as.id);
      // What the call would make, for a caller that asks whether it changes anything (`mayRun`'s `unchanged`).
      seen?.(primitives);
      if (primitives.length === 0) return undefined;
      const splices = store.asSplices(primitives, undefined).map(normalize);
      // Where a kind follows another, what follows a change is worked out over the graph the change leaves, as `apply` works it out: on a copy of the graph, the one place this asks one.
      if (keepsLinked(store.schema)) {
        // On its own graph, rehearsed and put back: what the change writes, not a copy of the graph (Graview HQ feature:f-live-write-costs-what-it-touches).
        const trial = store.graph.begin({ quiet: true });
        try {
          store.graph.applyPrimitives(splices);
          const following = keepLinked(store.schema, store.graph, splices, { mayWriteBack: store.writesBack(as), heldDay: store.heldRulesDay }).map(normalize);
          const followingWhy = following.length > 0 ? personaWriteRefusal({ schema: store.schema as AnySchema, graph: store.graph, author: store.seated(as), policed: store.policy !== undefined, applied: true, made: personasMade, owners: personaOwners }, following) : undefined;
          if (followingWhy !== undefined) store.refuse({ mutation: spelled.name, wouldNeed: [], message: followingWhy }, as.id);
        } finally {
          trial.rollBack();
        }
        return undefined;
      }
      return land(store.graph, splices);
    } catch (error) {
      return error;
    } finally {
      store.rehearsing = was;
    }
  },

  preview<S extends AnySchema>(this: Store<S>, call: MutationCall, context?: InvariantContext, options: { readonly author?: Principal; readonly judged?: false } = {}): Preview<S> {
    const behind = this.judgedBehind(options.author ?? this.by);
    if (behind) return behind.preview(call, context, options);
    // As the apply would: one instant for the act and what follows it.
    if (this.heldRulesDay === undefined) return this.heldOver(undefined, () => this.preview(call, context, options));
    call = this.spelledCall(call);
    const definition = this.mutation(call.name);
    const compiled = compileMutation(this.graph, definition, call.args, this.sighted(options.author));
    const made = this.asSplices(compiled.primitives);
    // And what would follow it (Roadmap f-keep-linked), worked out on its own graph, rehearsed and put back.
    let following: Primitive[] = [];
    if (keepsLinked(this.schema)) {
      const trial = this.graph.begin({ quiet: true });
      try {
        this.graph.applyPrimitives(made);
        following = keepLinked(this.schema, this.graph, made, { mayWriteBack: this.writesBack(options.author ?? (this.by as Principal)), heldDay: this.heldRulesDay });
      } finally {
        trial.rollBack();
      }
    }
    return this.previewPrimitives([...made, ...following], {
      reads: compiled.reads,
      writes: compiled.writes,
      intent: compiled.intent,
      context,
      ...(options.judged === false ? { judged: false as const } : {}),
    });
  },

  /**
   * THIS STORE, TO REHEARSE ON (FR-56): its declaration, policy, modules and
   * clock as they are, its graph and log copied, and nobody listening. Its
   * op ids are `preview:<n>` and its batch `preview`, so nothing this store
   * would mint next is spent; it tells a watching harness nothing. Given
   * `over`, its graph and log are those instead, its acts this store's.
   */
  rehearsal<S extends AnySchema>(this: Store<S>, over?: Pick<Store<S>, "graph" | "log">): Store<S> {
    const twin = Object.assign(Object.create(Store.prototype) as Store<S>, this);
    // Over another reading of this app, where one is given: its graph and log, as they were folded (a reader's, what was published).
    const { graph, log } = over ?? this;
    let made = 0;
    Object.assign(twin as unknown as Record<string, unknown>, {
      graph: rehearsedGraph(this, graph),
      log: OperationLog.from(log.all(), log.epochs(), { horizon: log.horizon }),
      listeners: new Set(),
      labels: undefined,
      nextId: () => `${PREVIEW_BATCH}:${++made}`,
      mintBatch: () => PREVIEW_BATCH,
      rehearsing: true,
      personMade: undefined,
      keptKinds: undefined,
      // Its rules judged over its own graph, never through this one's kept judgment.
      kept: undefined,
      // Its own graph: the next instant a sight flips is worked out over it, never read off this one's.
      flipAt: undefined,
      sightToTell: false,
    });
    // Its own acts, so "Type text" reads the text back off the rehearsal's log, as the apply would off this one's.
    const typer = this.typer && TYPING.typeText!(twin);
    Object.assign(twin as unknown as Record<string, unknown>, { typer, mutations: typer ? new Map(this.mutations).set(TYPE_TEXT, typer) : new Map(this.mutations) });
    // A rehearsal of what a host served one seat holds only what it served, and judges as this store does (`FIELD_SIGHT.served`), and holds what its host said of it (`markServed`).
    if (FIELD_SIGHT.served.has(this)) FIELD_SIGHT.served.add(twin);
    servedLike(twin, this);
    // Held to the limits this store is, from what it holds now: a preview is refused where the apply would be. Over another reading, what this one holds is not that reading's to say.
    if (!over) LIMITS.twin?.(this, twin);
    return twin;
  },

  /**
   * Whether these calls, as this author with this lineage, would be kept
   * rather than refused — rehearsed, told to nobody. What a vote asks
   * before it has the app's own actor make a suggestion that reached
   * `autoAcceptAt` (Roadmap f-suggestion-votes): a record a person said to
   * leave alone, or a change a person declined meanwhile, leaves the
   * suggestion waiting for someone who may, and the vote stands.
   */
  wouldKeep<S extends AnySchema>(this: Store<S>, calls: readonly MutationCall[], author: Author | Principal, lineage: Lineage): boolean {
    try {
      this.rehearsal().applying(calls, { author, lineage });
      return true;
    } catch {
      return false;
    }
  },

  previewPrimitives<S extends AnySchema>(this: Store<S>, primitives: readonly Primitive[], meta: {
      reads: readonly string[];
      writes: readonly string[];
      intent: string;
      context?: InvariantContext;
      /** An undo: what it puts back is held as it was (FR-28). */
      restoring?: boolean;
      /** An undo of an act: a date and time an earlier version took that it puts back is held as it was (`graph/hold-from-before.ts`). */
      holdsMomentsFromBefore?: boolean;
      /** Only whether it goes through: no rule judged (`preview`'s `judged`). */
      judged?: false;
    }): Preview<S> {
    const unjudged = meta.judged === false;
    const before = unjudged ? [] : this.violations(meta.context);
    /*
     * REHEARSED ON ITS OWN GRAPH AND PUT BACK (Graview HQ
     * feature:f-live-write-costs-what-it-touches): the change is applied in
     * a quiet run — nobody listening hears it, its revision is the graph's
     * again once put back — and judged where it reached, as the act would
     * be, rather than on a copy of the whole graph judged whole. What the
     * rehearsal judged is judged again once the graph is put back.
     */
    const kept = unjudged ? undefined : this.keptFor(meta.context);
    const trial = this.graph.begin({ quiet: true });
    let diff: Preview<S>["diff"];
    let judged: Violation[] = [];
    let again: readonly string[] | undefined;
    let beyond = 0;
    try {
      diff = meta.holdsMomentsFromBefore && meta.restoring !== true ? applyHoldingMomentsFromBefore(this.graph, primitives) : this.graph.applyPrimitives(primitives, { restoring: meta.restoring === true });
      if (kept) {
        const reached = kept.judgment.rejudge(trial.written(), this.fanOut, false);
        again = reached.keys;
        beyond = reached.beyond;
        judged = [...kept.judgment.violations()];
      } else if (!unjudged) judged = evaluate(this.graph, this.allInvariants(), this.judging(meta.context));
    } finally {
      trial.rollBack();
      if (again) kept!.judgment.again(again);
    }
    // Pending over text not here yet, as `violations` says before (Graview HQ feature:f-page-keeps-its-copy).
    const after = this.heldBack.any ? judged.filter((violation) => !this.pendingOnText(violation, this.allInvariants())) : judged;
    const checking = this.checkingWith(beyond);

    return {
      diff,
      primitives,
      reads: meta.reads,
      writes: meta.writes,
      intent: meta.intent,
      ...this.moved(before, after),
      violationsAfter: after,
      ...(checking ? { checking } : {}),
    };
  },
} satisfies Pick<Store<AnySchema>, "wouldChange" | "wouldDo" | "withPersonMade" | "compiledEach" | "permittedTo" | "judgedCall" | "wouldApply" | "preview" | "rehearsal" | "wouldKeep" | "previewPrimitives">;
