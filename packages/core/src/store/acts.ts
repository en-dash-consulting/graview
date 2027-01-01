import { isRoomAct } from "../rooms/kind.js";
import { hidesFrom, seenAtHead, seenBy, seesEveryRecord, seesId } from "../seen.js";
import { GraphError, MissingRecordError } from "../graph/graph.js";
import { type Primitive, isUnset } from "../graph/primitives.js";
import { LabelIndex, type RefCandidate, type RefResolution, refusalFor } from "../labels.js";
import { type NodeRefArg, heldRefKinds, nodeRefArgs } from "../mutations/node-ref.js";
import { compileMutation, emptyRecordsLeftOut, seatMark } from "../mutations/define-mutation.js";
import { wouldRun } from "../mutations/would-run.js";
import { actSpelledAs } from "../mutations/act-spelling.js";
import { InvalidArguments } from "../mutations/invalid-arguments.js";
import { derivedVia, removeVia } from "../mutations/derive-edits.js";
import { repeatMakes, repeatingFields } from "../mutations/derive-repeats.js";
import type { AnyMutationDefinition, MutationCall } from "../mutations/types.js";
import { uploadedHere } from "../schema/files.js";
import { namesMade } from "../mutations/made.js";
import { byLets } from "../host/by.js";
import type { Author, Operation, Via } from "../ops/types.js";
import { type Lineage, lineageOf } from "../ops/lineage.js";
import { keepLinkVia } from "../mutations/keep-link.js";
import { linksGiven } from "./links.js";
import { BINDING, isBindingAct } from "../binding-served.js";
import { ActRefusal } from "../refused.js";
import { SIGN_IN_TO_VOTE, VOTING, advisoryVoterOf, signedOutSeat } from "../mutations/vote-suggestion.js";
import { TYPE_TEXT, TYPING } from "../text/typing-hook.js";
import { longTextAsSplices } from "../text/long-text.js";
import type { FieldRevision } from "../ops/revisions.js";
import { isAutomated } from "../ops/tidying.js";
import { OFFERED, actingAs, actingSeat, boundedRefusal, isBounded, isSharedSeat, isSystem, meIn, ownsId, permits, permittedMutations, proposes, subjectKinds, withValidProfile } from "../permissions/policy.js";
import { MOST_PROPOSED } from "../mutations/propose-changes.js";
import { namesUnseen } from "../ops/withheld.js";
import { writersOf } from "../ops/writers.js";
import { withArticle } from "../schema/define-node.js";
import { FIELD_SIGHT, mayKeepField, recordsOf } from "../permissions/sight.js";
import { type HeldIn, PermissionDeniedError, type Principal, type Refusal } from "../permissions/types.js";
import { holdsIn } from "../permissions/conditions/held-in.js";
import type { AnySchema } from "../schema/schema.js";
import { PUBLISH, PUBLISHING, readsPublished } from "../publish.js";
import { ownPersonOf } from "../own-person.js";

import type { Store } from "../store.js";
import { HUMAN, SYSTEM, UNMAKING, UnknownMutationError, canonicalArgs, given, inDevelopment, isFarBatch, keptAuthor, ownBatchCount, readOnlyRefusal } from "./common.js";

/** A member of `target`, bound to it where it is a method. */
const bound = (target: object, prop: string | symbol): unknown => {
  const value = Reflect.get(target, prop, target);
  return typeof value === "function" ? value.bind(target) : value;
};

/*
 * ACTS: the act a call names, and whether its seat may run it (`Store`'s
 * `mutation`, `permits`, `mayPropose`, `resolveRef`, `missingFor`) — the
 * refusals said before anything is planned. Each is a `Store`
 * method, moved here whole, its `this` the store.
 */

export const ACTS_METHODS = {
  mutation<S extends AnySchema>(this: Store<S>, name: string): AnyMutationDefinition<S> {
    const found = this.mutations.get(this.spelled(name)) ?? (name === PUBLISH ? this.publisher : undefined);
    if (!found) {
      throw new UnknownMutationError(name, [...this.mutations.keys()]);
    }
    // A refusal is a result: the mutation exists, and this workspace has its
    // module off — which is a different sentence from "unknown".
    if (!this.chat && isRoomAct(found) && !this.modules.disabledMutations.has(found.name)) {
      throw new GraphError(`Mutation "${name}" is part of chat, which this app's host has turned off`, "Chat is off here: nothing can be posted, edited or removed in a room.");
    }
    if (this.mutationDisabled(found)) {
      throw new GraphError(
        `Mutation "${name}" belongs to a module this workspace has turned off`,
        `Enabled modules: ${[...this.modules.enabled].join(", ") || "(none)"}`,
      );
    }
    return found;
  },

  /**
   * The act a name says, however it spells it: `connect-threat-partOf` is
   * `connect-threat-part-of` (`act-spelling.ts`). A name no act says stays
   * as it was given, to be refused by that name.
   */
  spelled<S extends AnySchema>(this: Store<S>, name: string): string {
    // "Type text" (Roadmap f-collab-text): answered by every store once `@graview/core/typing` is loaded, and offered by no list.
    if (name === TYPE_TEXT && !this.typer && TYPING.typeText && !this.past && !this.mutations.has(name)) this.mutations.set(name, (this.typer = TYPING.typeText(this)));
    // "Bind a person" and "Move a person" (Roadmap f-invite-binds-existing-person, f-rebind-after-acting): answered where a kind is the people once the host loads `@graview/core/binding`, and offered by no list.
    if (isBindingAct(name) && !this.binders.has(name) && BINDING.act && !this.past) {
      const binder = BINDING.act(this, name) as AnyMutationDefinition<S> | undefined;
      if (binder) {
        this.binders.set(name, binder);
        this.mutations.set(name, binder);
      }
    }
    return this.mutations.has(name) ? name : (actSpelledAs(name, this.mutations.keys()) ?? name);
  },

  /**
   * WHO PROPOSED IT AND WHO VOTED FOR IT ARE THE STORE'S TO SAY (Roadmap
   * f-invite-binds-existing-person): a caller's lineage names who proposed
   * a change only as the suggestion it accepts says it, and names voters
   * only from the host's own seat — so no seat writes an account into the
   * log to see what it is served back as.
   *
   * AND SO IS WHICH SUGGESTION A CHANGE ANSWERS: a lineage names one
   * (`suggestion`, and the places it took, `items`) only on a change that
   * makes exactly what of it still waits for this author, as
   * `acceptSuggestion` makes it — permitted to them, or the change is
   * refused. Anywhere else, an undo and a host's primitives among them, it
   * is said of nothing, so a suggestion stops waiting only when it is
   * answered. Ops a host made itself (`append`) are the host's word, kept
   * as it said them.
   */
  heldLineage<S extends AnySchema>(this: Store<S>, lineage: Lineage | undefined, author: Author, calls?: readonly MutationCall[]): Lineage | undefined {
    if (!lineage || (lineage.proposedBy === undefined && lineage.voters === undefined && lineage.suggestion === undefined && lineage.items === undefined)) return lineage;
    const { proposedBy: _by, voters, suggestion, items, ...rest } = lineage;
    const answers = suggestion !== undefined && calls !== undefined && this.answersSuggestion(suggestion, items, calls, author);
    const proposed = answers ? this.log.get(suggestion)?.lineage?.proposedBy : undefined;
    const system = isSystem(author as Principal);
    return {
      ...rest,
      ...(answers ? { suggestion, ...(items !== undefined ? { items } : {}) } : {}),
      ...(proposed !== undefined ? { proposedBy: proposed } : {}),
      ...(system && voters !== undefined ? { voters } : {}),
    } as Lineage;
  },

  /**
   * A batch a caller names, unless it is a suggestion's: a suggestion is
   * answered as itself, so no change joins its batch to be taken back with
   * it — or to stand in the way of taking it back.
   */
  ownBatch<S extends AnySchema>(this: Store<S>, batch: string | undefined, far?: string): string | undefined {
    if (far !== undefined) {
      if (!isFarBatch(far) || far.length > 124) throw new GraphError("A change from another app is kept under far:<key>.");
      // One key, one change: a far batch already made here is never joined.
      if (this.log.opsInBatch(far).length > 0 || (this.log.horizonEpoch()?.far && Object.hasOwn(this.log.horizonEpoch()!.far!, far))) throw new GraphError("That key's change is already made here.");
      return far;
    }
    if (isFarBatch(batch)) throw new GraphError("A far: batch is a change from another app's: a change names a batch of its own.");
    if (batch !== undefined && this.log.opsInBatch(batch).some((op) => op.suggests !== undefined)) throw new GraphError("That batch is a suggestion's: a change is a batch of its own.");
    // One named as its own is counted past at once, so the next it mints is never the same (FR-204).
    this.counter = Math.max(this.counter, ownBatchCount(this.batchTag, batch));
    return batch;
  },

  /** Whether these calls are what of the suggestion still waits for this author, at these places (all of it, unsaid), in its order. */
  answersSuggestion<S extends AnySchema>(this: Store<S>, id: string, items: readonly number[] | undefined, calls: readonly MutationCall[], author: Author): boolean {
    let waiting: ReturnType<NonNullable<typeof VOTING.waiting>>;
    try {
      waiting = VOTING.waiting?.(this, id, author as Principal);
    } catch {
      waiting = undefined;
    }
    if (!waiting) return false;
    const places = items ?? Array.from({ length: waiting.suggested }, (_, at) => at);
    if (places.length !== calls.length || new Set(places).size !== places.length) return false;
    const held = new Map(waiting.items.map((item) => [item.at, item.call]));
    const said = (call: MutationCall) => `${this.spelled(call.name)}\u0000${canonicalArgs(call.args)}`;
    return places.every((at, index) => {
      const call = held.get(at);
      return call !== undefined && said(call) === said(calls[index]!);
    });
  },

  /** A call with its act's name as the store spells it, so the log and every check read the one name. */
  spelledCall<S extends AnySchema>(this: Store<S>, call: MutationCall): MutationCall {
    const name = this.spelled(call.name);
    // A record argument the act may go without, sent as "", is no value: never a record looked for (`emptyRecordsLeftOut`).
    const input = this.mutations.get(name)?.input;
    const args = input ? (emptyRecordsLeftOut(input, call.args) as MutationCall["args"]) : call.args;
    return name === call.name && args === call.args ? call : { ...call, name, args };
  },

  /** The declared acts a derived act resolves its permission through; keeping a link, those that make or break its relation. */
  viaOf<S extends AnySchema>(this: Store<S>, mutation: AnyMutationDefinition<S> | undefined, call?: MutationCall, principal?: Principal): readonly string[] | undefined {
    if (mutation !== undefined && mutation === this.keeper) {
      const declared = keepLinkVia(this.mutations.values(), call?.args["kind"]);
      if (declared.length > 0) return declared;
      // A relation only its derived connect and disconnect make or break: kept by whoever those are permitted to.
      const all = [...this.mutations.values()];
      return [...new Set(all.filter((one) => one.derived?.relation === call?.args["kind"]).flatMap((one) => derivedVia(this.schema, all, one) ?? []))];
    }
    // Typing into a field: whoever may run an act that writes that field of that record.
    if (mutation !== undefined && mutation === this.typer) {
      // Through an act that could run on this record now: its module on, its own rule holding for the record as this principal is served it (`wouldRun`).
      const served = principal === undefined || isSystem(principal) ? this.graph : seenBy(this, principal).graph;
      const allows = (writer: AnyMutationDefinition<S>) => !this.mutationDisabled(writer) && wouldRun(writer, this.schema, served, call?.args["node"], call?.args["field"], principal && meIn(this.schema, this.seated(principal)));
      return TYPING.via!(this.schema, [...this.mutations.values()] as never, this.subjectKindOf(call!, principal), call?.args["field"], allows as never);
    }
    if (!mutation?.derived) return undefined;
    return derivedVia(this.schema, [...this.mutations.values()], mutation);
  },

  /**
   * Whether a principal may run a call, and — when not — who could.
   *
   * Public because an interface has to be able to ASK rather than guess: an
   * action withheld by permission is stated rather than hidden, and stating
   * it needs the same answer the enforcement uses. One source, two readings.
   */
  /**
   * Whether a change to a derived record may go back to its source
   * (Roadmap f-keep-linked): when the store judges a policy, only when its
   * author may make the source's own edit with that value.
   */
  writesBack<S extends AnySchema>(this: Store<S>, principal: Principal): ((source: { readonly id: string; readonly kind: string }, field: string, value: unknown) => boolean) | undefined {
    if (!this.policy) return undefined;
    return (source, field, value) => {
      try {
        return this.permitsHere({ name: `edit-${source.kind}`, args: { id: source.id, [field]: value } }, principal).ok;
      } catch {
        return false;
      }
    };
  },

  permits<S extends AnySchema>(this: Store<S>, call: MutationCall, principal?: Principal): ReturnType<typeof permits> {
    return this.judgedBehind(principal ?? this.by)?.permits(call, principal) ?? this.permitsHere(call, principal ?? HUMAN);
  },

  /** `permits`, over this store as it is. */
  permitsHere<S extends AnySchema>(this: Store<S>, call: MutationCall, principal: Principal): ReturnType<typeof permits> {
    const verdict = this.judged(call, principal);
    /*
     * THE SAME ANSWER `apply` WOULD GIVE, FOR A PERSON NOT MADE YET. What an
     * own-end grant reads of a call can be worked out only with the record
     * `$me` will be, so it is rehearsed: nothing is kept, and asking makes nobody.
     */
    if (verdict.ok && this.personFor(principal) && this.policy?.grants.some((grant) => grant.ownEnd)) {
      const refusal = this.refusedOncePersonMade(call, principal);
      if (refusal) return { ok: false, refusal } as ReturnType<typeof permits>;
    }
    return verdict;
  },

  /**
   * WHAT `apply` REFUSES OF A CALL FOR WHO MAY ONCE A PROFILE'S PERSON IS
   * MADE, telling nobody. Judged on the copy `wouldDo` keeps with the person
   * made (`withPersonMade`), one for every call asked while this store's
   * `version` stands: the several bar asks it of every chosen record for
   * every act, and a copy each was thousands of copies. `apply` asks who may
   * and what an agent was declared able to do again once the person is
   * there, and nothing else it refuses for who may reads that person, so the
   * copy answers as a rehearsal of the call would. The rest is rehearsed
   * whole, as before: a call naming a record made in its own change, a
   * proposal (its calls judged with what they make resolved), the app's own
   * actor (what people said it may not do is judged as its call compiles),
   * and a profile `apply` would not take as given.
   */
  refusedOncePersonMade<S extends AnySchema>(this: Store<S>, call: MutationCall, principal: Principal): Refusal | undefined {
    const as = withValidProfile(principal) as Principal;
    try {
      const proposing = this.proposer !== undefined && this.mutations.get(this.spelled(call.name)) === this.proposer;
      if (namesMade(call) || proposing || isAutomated(as) || !this.personFor(as)) this.rehearsal().applying([call], { author: principal });
      else {
        const twin = this.withPersonMade(as);
        const spelled = twin.spelledCall(call);
        twin.permittedTo(spelled, as);
        twin.declaredTo(spelled, as);
      }
    } catch (error) {
      if (error instanceof PermissionDeniedError) return error.refusal;
    }
    return undefined;
  },

  /** What `permits` answers from the grants alone; on an undo, a call already made, so it asks no record of who took it back. */
  judged<S extends AnySchema>(this: Store<S>, call: MutationCall, principal: Principal, undoing = false): ReturnType<typeof permits> {
    call = this.spelledCall(call);
    // The seat as it is bound now: `self`, `ownEnd` and `$me` read the record it was bound to, and nothing a caller said of one.
    principal = this.seated(principal);
    /*
     * The same answer `apply` would give. A declared agent's `may` narrows
     * it before the policy does; asked without it, the chat offered a
     * repair as the starter seat, which may only add, and the press met
     * "starter may not take-off here" (W-110).
     */
    // The app as it was is read, never changed (Roadmap f-playback): a control asking says so rather than offering a press.
    if (this.past) return { ok: false, refusal: { mutation: call.name, wouldNeed: [], message: "Nothing changes while you look back." } } as ReturnType<typeof permits>;
    // Nothing is taken here at all (Graview HQ feature:f-embed-read-only-mount): refused quietly, said by no face.
    if (this.readOnly) return { ok: false, refusal: readOnlyRefusal(call.name) } as ReturnType<typeof permits>;
    // Nor by a seat bounded by another's sight: it only looks (Graview HQ feature:f-seat-bounded-by-another-seat).
    if (isBounded(principal)) return { ok: false, refusal: boundedRefusal(call.name) } as ReturnType<typeof permits>;
    const narrowed = this.refusesAgent(call, principal) ?? this.namesTurnedOff(call, principal);
    if (narrowed) return { ok: false, refusal: narrowed } as ReturnType<typeof permits>;
    const mutation = this.mutations.get(call.name) ?? (call.name === PUBLISH ? this.publisher : undefined);
    const nobody = mutation && !undoing && this.noOneToBe(mutation, principal);
    if (nobody) return { ok: false, refusal: nobody } as ReturnType<typeof permits>;
    // Binding a seat to a person is judged by `@graview/core/binding`, which made the act: the host, or a grant that names it.
    if (mutation && this.isBinder(mutation)) return BINDING.judged!(this, call, principal) as ReturnType<typeof permits>;
    // Publishing is the declaration's `publishers`, not a grant's.
    if (mutation && mutation === this.publisher) return PUBLISHING.verdict!(this, principal) as ReturnType<typeof permits>;
    /*
     * A vote on a suggestion is anybody's who may see it (Roadmap f-suggestion-votes): whether they do is judged where the op is made.
     * But not a seat that is nobody in particular (Roadmap f-votes-shared-seat): every signed-out stranger served as one `anonymous`
     * cast one shared vote that any of them could flip. Refused, unless the host keeps such votes as advisory and said whose this is.
     */
    if (mutation && mutation === this.voter) {
      if (signedOutSeat(principal) && (this.votes?.advisory !== "visitors" || advisoryVoterOf(principal) === undefined)) {
        return { ok: false, refusal: { mutation: call.name, wouldNeed: [], message: SIGN_IN_TO_VOTE } } as ReturnType<typeof permits>;
      }
      return { ok: true } as ReturnType<typeof permits>;
    }
    // A proposal is its author's to make where each call it holds is one they may run or may propose (Roadmap f-proposals-for-review).
    if (mutation && mutation === this.proposer) return this.permitsProposal(call, principal);
    /*
     * KEEPING A LINK ONLY THE DERIVED ACTS MAKE is judged as they are: on
     * the record it leaves, so riding everybody's grant it reaches only the
     * links of records this principal made (W-201). A link a declared act
     * makes or breaks is that act's, which carries no such rule.
     */
    const keeping = mutation !== undefined && mutation === this.keeper && keepLinkVia(this.mutations.values(), call.args["kind"]).length === 0;
    const id = keeping ? call.args["from"] : mutation?.subject && call.args[mutation.subject.arg];
    /*
     * An own-end grant holds the records the call names at the far end of
     * what it links, and every link the act would make or break: a connect
     * on a relation of one breaks the link that was there, which no argument
     * names. A call that cannot be compiled is refused by `apply`, in its
     * own words.
     */
    const kind = this.subjectKindOf(call, principal);
    const subject = typeof id === "string" ? this.graph.getNode(id) : undefined;
    const held = (heldIn: HeldIn): boolean => subject !== undefined && mutation !== undefined && this.holdsAcross(principal, heldIn, subject, mutation, call);
    const verdict = permits(
      this.policy,
      principal,
      call.name,
      kind,
      this.viaOf(mutation, call, principal),
      typeof id === "string" ? id : undefined,
      this.words,
      () => {
        const far = this.namedIn(call, false);
        try {
          for (const one of compileMutation(this.graph, mutation!, call.args, this.sighted(principal)).primitives) if ("edge" in one && !ownsId(principal, one.edge.from) && !ownsId(principal, one.edge.to)) far.push(one.edge.to);
        } catch {
          // Refused by `apply`.
        }
        return far;
      },
      // Who made the record a derived act is about: riding only everybody's grant, it reaches what this principal made (W-201).
      mutation !== undefined && (mutation.derived !== undefined || mutation === this.typer || keeping) ? () => this.madeBy(mutation, call, id) : undefined,
      // Taking a record out, or folding it away, rides the making of the kind only over what this principal made (W-201).
      mutation?.derived !== undefined && UNMAKING.has(mutation.derived.act),
      // A grant held in a record: a role the principal holds in the call's subject, read from the memberships as the store holds them now (Graview HQ feature:f-sights-say-a-control-plane).
      held,
    );
    /*
     * A VALUE CARRIED ACROSS A LINK (Roadmap f-acts-update-linked) is each
     * far record's own edit: the act is refused, naming the record, where
     * this principal may not change one of the records its subject is
     * linked to — judged here, before `apply`, as every grant is.
     */
    if (verdict.ok && mutation?.writesLinked && typeof id === "string") {
      const refused = this.refusesLinked(mutation, id, principal);
      if (refused) return refused;
    }
    // And a link it makes with the record it makes (Graview HQ feature:f-add-acts-take-links): judged as the relation's connect act. Taken back with an undo, it is no link made.
    if (verdict.ok && mutation?.linksMade && !undoing) {
      const refused = this.refusesLinksMade(mutation, call.args, principal);
      if (refused) return refused;
    }
    if (!verdict.ok || !mutation?.derived || !this.repeatMakes(mutation, call, id, principal)) return verdict;
    /*
     * AND A CHANGE TO ONE DAY THAT MAKES A RECORD ("change just this one",
     * "change from here" past the first day) rides the kind's edit for the
     * series, and the making of the kind for the record it makes: who may
     * retitle a shift has not been trusted with making one.
     */
    return permits(this.policy, principal, call.name, kind, removeVia([...this.mutations.values()], mutation.derived.kind), typeof id === "string" ? id : undefined, this.words, undefined, undefined, undefined, held);
  },

  mayPropose<S extends AnySchema>(this: Store<S>, call: MutationCall, principal?: Principal): boolean {
    return this.judgedBehind(principal ?? this.by)?.mayPropose(call, principal) ?? this.mayProposeHere(call, principal ?? HUMAN);
  },

  /** `mayPropose`, over this store as it is. */
  mayProposeHere<S extends AnySchema>(this: Store<S>, call: MutationCall, principal: Principal): boolean {
    if (!this.policy || this.past || signedOutSeat(principal)) return false;
    call = this.spelledCall(call);
    const mutation = this.mutations.get(call.name);
    if (!mutation || mutation === this.proposer || mutation === this.voter || this.isBinder(mutation) || this.refusesAgent(call, principal) || this.namesTurnedOff(call, principal)) return false;
    if (this.permitsHere(call, principal).ok) return false;
    /*
     * A link it would make with the record it makes (Graview HQ
     * feature:f-add-acts-take-links) is one this principal may make or
     * propose, as its connect act; and where it may run the act without
     * them, proposing the act with them is proposing those links.
     */
    const links = linksGiven(mutation, call.args);
    if (links.some(([, act, to]) => !this.permitsHere({ name: act, args: { to } }, principal).ok && !this.mayProposeHere({ name: act, args: { to } }, principal))) return false;
    if (links.length > 0 && this.permitsHere({ ...call, args: Object.fromEntries(Object.entries(call.args).filter(([arg]) => !links.some(([relation]) => relation === arg))) }, principal).ok) return true;
    const id = mutation.subject && call.args[mutation.subject.arg];
    const subject = typeof id === "string" ? this.graph.getNode(id) : undefined;
    const seat = this.seated(principal);
    return proposes(this.policy, principal, call.name, this.subjectKindOf(call, principal), (heldIn) => subject !== undefined && this.holdsAcross(seat, heldIn, subject, mutation, call));
  },

  /**
   * A PROPOSAL'S OP (Roadmap f-proposals-for-review): the calls a "Propose
   * changes" call holds, rehearsed as its author with the grant to propose
   * standing in for the grant to run, kept as `suggest` keeps a suggestion
   * — no primitives, each call's sentence, the records they name — with
   * the author as its maker and a lineage naming them (`proposedBy`), its
   * basis the proposal in their own words, else "Proposed by Ada"; or
   * undefined when the calls would change nothing. Made here, so a store
   * answers a proposal over the wire whatever else it loaded.
   */
  proposal<S extends AnySchema>(this: Store<S>, call: MutationCall, batch: string, author: Principal, via: Via | undefined): Operation | undefined {
    const { calls, intent } = call.args as { calls: MutationCall[]; intent?: string };
    if (calls.length === 0 || calls.length > MOST_PROPOSED || calls.some((one) => !one.args || typeof one.args !== "object" || Array.isArray(one.args))) throw new GraphError(`A proposal holds 1 to ${MOST_PROPOSED} changes, each an act's name and its arguments.`);
    const by = actingAs(author).id ?? author.session;
    if (by === undefined) throw new GraphError("A proposal is somebody's: sign in to propose a change.");
    const lineage = lineageOf({ basis: (intent ?? `Proposed by ${author.name ?? by}`).slice(0, 500), proposedBy: by.slice(0, 120) })!;
    const rehearsal = this.rehearsal();
    rehearsal.proposing = true;
    const planned = rehearsal.applying(calls, { author, lineage, ...given("via", via) });
    if (planned.ops.length === 0) return undefined;
    const described = [...new Set(planned.ops.flatMap((op) => op.described ?? []))];
    const own = planned.ops.filter((one) => one.mutation !== null && one.author === author);
    return {
      id: this.nextId(),
      seq: this.log.length,
      batch,
      author: keptAuthor(author),
      intent: planned.ops.map((one) => one.intent).join("; "),
      ...given("batchIntent", intent),
      mutation: null,
      primitives: [],
      reads: [],
      writes: [],
      ...(described.length > 0 ? { described } : {}),
      at: this.now(),
      ...given("via", via),
      lineage,
      suggests: calls,
      ...given("suggestsSaid", calls.length > 1 && own.length === calls.length ? own.map((one) => one.intent) : undefined),
    };
  },

  /** A "Propose changes" call, judged: every call it holds one this principal may run or may propose, from a seat that is somebody. */
  permitsProposal<S extends AnySchema>(this: Store<S>, call: MutationCall, principal: Principal): ReturnType<typeof permits> {
    const no = (message: string) => ({ ok: false, refusal: { mutation: call.name, wouldNeed: [], message } }) as ReturnType<typeof permits>;
    if (signedOutSeat(principal)) return no("Sign in to propose a change.");
    const calls = Array.isArray(call.args["calls"]) ? (call.args["calls"] as MutationCall[]) : [];
    for (const one of calls) {
      if (typeof one?.name !== "string") continue;
      const verdict = this.permitsHere(one, principal);
      if (verdict.ok || this.mayProposeHere(one, principal)) continue;
      return no(`Not permitted to propose this: ${verdict.refusal.message.replace(/^Not permitted: /, "")}`);
    }
    return { ok: true } as ReturnType<typeof permits>;
  },

  /** Whether a call of a repeat act makes a record (`repeatMakes`), read off the series as this principal is served it. */
  repeatMakes<S extends AnySchema>(this: Store<S>, mutation: AnyMutationDefinition<S>, call: MutationCall, id: unknown, principal: Principal): boolean {
    const act = mutation.derived!.act;
    if (act !== "detach" && act !== "split") return false;
    const definition = this.schema.tryDefinition(mutation.derived!.kind);
    if (!definition) return false;
    const node = typeof id === "string" ? (isSystem(principal) ? this.graph : seenBy(this, principal).graph).getNode(id) : undefined;
    return repeatMakes(act, call.args, node as Record<string, unknown> | undefined, repeatingFields(definition as never));
  },

  /**
   * WHO MADE WHAT A DERIVED ACT CHANGES (W-201): its subject — and, for a
   * merge, the record it folds into too, which takes every tie of the one
   * folded away. Both are to be one principal's for the merge to be theirs;
   * asked before that one is chosen, the subject alone.
   */
  madeBy<S extends AnySchema>(this: Store<S>, mutation: AnyMutationDefinition<S>, call: MutationCall, id: unknown): string | undefined {
    const records = recordsOf(this.log);
    const by = records.creatorOf(id as string);
    const into = call.args["into"];
    if (mutation.derived?.act === "merge" && typeof into === "string" && records.creatorOf(into) !== by) return undefined;
    return by;
  },

  /** The ids a call names in its record arguments: its subject's too, unless `subject` is false (the far ends of what it links). */
  /**
   * A GRANT HELD IN A RECORD, judged on everything the call reaches (Graview
   * HQ feature:f-sights-say-a-control-plane): the subject, every other
   * record of its kind the call names — a merge's `into` — and every record
   * the call would join the subject to by the relation `through` reads, so
   * a role held in one record never moves a record, or what it holds, into
   * one the seat holds nothing in. Those are judged as the record a role is
   * held in, by the grant's roles.
   */
  holdsAcross<S extends AnySchema>(this: Store<S>, principal: Principal, heldIn: HeldIn, subject: { readonly id: string; readonly kind: string }, mutation: AnyMutationDefinition<S>, call: MutationCall): boolean {
    const graph = this.graph as never;
    const off = this.modules.disabledKinds;
    if (!holdsIn(this.policy, principal, heldIn, subject, graph, off)) return false;
    const itself: HeldIn = { ...(heldIn.as !== undefined ? { as: heldIn.as } : {}), ...(heldIn.by !== undefined ? { by: heldIn.by } : {}) };
    for (const id of this.namedIn(call, false)) {
      const other = this.graph.getNode(id);
      if (other && id !== subject.id && other.kind === subject.kind && !holdsIn(this.policy, principal, heldIn, other, graph, off)) return false;
    }
    if (heldIn.through === undefined) return true;
    let primitives: readonly Primitive[];
    try {
      primitives = compileMutation(this.graph, mutation, call.args, this.sighted(principal)).primitives;
    } catch {
      // What it would join cannot be read as this seat reads: nothing it is held in says it may.
      return false;
    }
    for (const one of primitives) {
      if (one.op !== "add-edge" || one.edge.kind !== heldIn.through || one.edge.from !== subject.id) continue;
      const far = this.graph.getNode(one.edge.to);
      if (!far || !holdsIn(this.policy, principal, itself, far, graph, off)) return false;
    }
    return true;
  },

  namedIn<S extends AnySchema>(this: Store<S>, call: MutationCall, subject = true): string[] {
    const mutation = this.mutations.get(call.name);
    if (!mutation) return [];
    const at = mutation.subject?.arg;
    const values = [...(subject && at ? [call.args[at]] : []), ...nodeRefArgs(mutation.input).flatMap((ref) => (ref.name === at ? [] : [call.args[ref.name]]))];
    return values.flat().filter((value): value is string => typeof value === "string");
  },

  /**
   * Why a declared agent may not run this call, if it may not.
   *
   * Only ever narrows, and only for an agent: a human author has no
   * allowlist, and a provider that declared no `may` may do whatever its
   * roles allow, which is what "absent means all" has always meant.
   */
  refusesAgent<S extends AnySchema>(this: Store<S>, call: MutationCall, author: Author | Principal): Refusal | undefined {
    if (author.kind !== "agent" || author.id === undefined) return undefined;
    const allowed = this.may.get(author.id);
    if (!allowed || allowed.has(call.name)) return undefined;
    const titled = (name: string) => `“${this.mutations.get(name)?.title ?? name}”`;
    const named = [...allowed].map(titled);
    return {
      mutation: call.name,
      message: `${author.id} may not ${titled(call.name)} here: it was declared able to ${
        named.length === 0 ? "do nothing else" : named.join(", ")
      }.`,
      wouldNeed: [],
    };
  },

  /**
   * A CALL THAT NAMES A RECORD OF A MODULE THAT IS OFF IS REFUSED (FR-12),
   * whoever makes it: the module's own acts are already off, and an act
   * the core owns — a rename that takes any kind — must not reach into a
   * district the workspace does not have. The sentence names the act.
   */
  namesTurnedOff<S extends AnySchema>(this: Store<S>, call: MutationCall, principal: Principal = SYSTEM): Refusal | undefined {
    const off = this.modules.disabledKinds;
    if (off.size === 0) return undefined;
    // A seat the module's records are kept from is not told they are there: naming one is naming nothing (FR-55).
    if (!isSystem(principal)) return undefined;
    const mutation = this.mutations.get(call.name);
    if (!mutation || !this.namedIn(call).some((id) => off.has(this.graph.getNode(id)?.kind as string))) return undefined;
    return {
      mutation: call.name,
      message: `“${mutation.title ?? call.name}” names a record of a module this workspace has turned off.`,
      wouldNeed: [],
    };
  },

  /** Refuses a record named for an act that is of none of the kinds it takes — at its subject or any record argument — as a document's act on the wrong kind is refused. */
  keepsToItsKinds<S extends AnySchema>(this: Store<S>, definition: AnyMutationDefinition<S>, call: MutationCall): void {
    const subject = definition.subject;
    if (subject && subject.kinds !== "*") this.ofKinds(definition, call.args[subject.arg], subject.kinds as readonly string[]);
    const shape = (definition.input as { shape?: Record<string, unknown> }).shape ?? {};
    for (const [name, field] of Object.entries(shape)) {
      const kinds = name === subject?.arg ? undefined : heldRefKinds(field);
      if (kinds) this.ofKinds(definition, call.args[name], kinds);
    }
  },

  ofKinds<S extends AnySchema>(this: Store<S>, definition: AnyMutationDefinition<S>, id: unknown, kinds: readonly string[]): void {
    // A list of records: each one held to the kinds.
    if (Array.isArray(id)) return id.forEach((one) => this.ofKinds(definition, one, kinds));
    if (typeof id !== "string" || kinds.includes("*")) return;
    const node = this.graph.getNode(id);
    if (node && !kinds.includes(node.kind)) throw new ActRefusal(`"${definition.title ?? definition.name}" acts on ${kinds.join(" or ")}, not on ${withArticle(node.kind)}`, "invalid");
  },

  seatMarkOf<S extends AnySchema>(this: Store<S>, me: string | Principal | undefined): string | undefined {
    if (typeof me === "object") me = meIn(this.schema, this.seated(me));
    if (me === undefined) return undefined;
    if (this.seatMarks === undefined && !this.toldOfOwnSecret && (this.policy?.sees?.length ?? 0) > 0 && inDevelopment()) {
      this.toldOfOwnSecret = true;
      console.warn("[graview] This store marks the ids its seats mint with a secret it drew when it opened, so the marks change each time it opens again. Keep the app's own secret and pass StoreOptions.seatMarks: (me) => seatMark(me, secret); @graview/ship's openStore does.");
    }
    return this.seatMarks?.(me) ?? seatMark(me, this.markSecret);
  },

  /**
   * AN ACT RUNS UNDER ITS AUTHOR'S SIGHT (FR-55). Its body, its guard, its
   * refusal and its sentence read the store as the author is served it,
   * so a record the author may not see is to the act what one that does
   * not exist is: a condition that would count it does not, a refusal
   * that would quote it cannot, and a seat learns nothing from whether,
   * how or in what words its act ran. What it writes lands on the whole
   * store. A rule that must hold across what a seat may not see is an
   * invariant's to judge, not an act's. With nothing kept from the author,
   * the store's own graph.
   */
  sighted<S extends AnySchema>(this: Store<S>, author: Principal | undefined): NonNullable<Parameters<typeof compileMutation<S>>[3]> {
    author = author && this.seated(author);
    // Who `$me` is: the person, for an agent acting for one (Roadmap f-act-as-me).
    const me = {
      me: author && meIn(this.schema, author),
      // The seat's own mark on the ids it mints, where it may not see every record of a kind.
      mark: this.seatMarkOf(author),
      // Who acts as themselves, and when (Graview HQ feature:f-chat-rooms): a message's author and its time.
      by: author && actingSeat(author),
      now: this.now(),
      // The day an act on a port's working set is run on (`holdRulesDay`): what its `$today` stamps, the day its rules are judged on.
      ...(this.heldRulesDay !== undefined ? { heldDay: this.heldRulesDay } : {}),
      // Which stored pictures this seat may attach (Graview HQ feature:f-chat-pictures): the host's say, else what this page uploaded.
      mayAttach: (href: string) => (this.mayAttach ? this.mayAttach(href, author && actingSeat(author)) === true : uploadedHere(href)),
      everHeld: (id: string) => recordsOf(this.log).kindOf(id) !== undefined,
      ...(this.takenBeyond ? { taken: this.takenBeyond } : {}),
      keeps: (kind: string, field: string) => mayKeepField(this.policy?.sees, kind, field),
      // The seat every signed-out visitor shares is the one visitor its host names, and is asked to sign in for what is done as somebody's own record.
      ...(author && isSharedSeat(author)
        ? { signIn: meIn(this.schema, author) === undefined ? ("always" as const) : ("asMe" as const) }
        : {
            ...(author && this.hasNoRecord(author, false) ? { noRecord: true } : {}),
            // Kept from its own person by its sight: an act declared as done as its author is refused, in words; another act's `ctx.me` is as it was.
            ...(author && !this.hasNoRecord(author, false) && this.hasNoRecord(author) ? { selfUnseen: true } : {}),
          }),
      // The host's own may ask for an id a seat may not: it could write the same through `applyPrimitives`.
      ...(author && isSystem(author) ? { hostsOwn: true } : {}),
    };
    // A reader of an app that publishes mints as one that may not see every record: its own ids, stepped past what it was served, never past what waits to be published.
    if (author !== undefined && readsPublished(this.publishing, author) && PUBLISHING.served) {
      const view = seenBy(this, author);
      const served = view.graph;
      // Done over the app as it is now, as its sight serves it there: what it reads, the head holds (what it may run was judged over what was published, `judgedBehind`).
      const head = this.sightedAtHead(author, me, true);
      // Its own person, as it made it, is there for it to read before it is published, as over what was published (`ownPersonOf`).
      const own = head.seen ? ownPersonOf(this, author, view.servedSeq) : undefined;
      const seen = own ? (new Proxy(head.seen!, { get: (target, prop) => (prop === "getNode" ? (id: string) => (id === own.id ? own : target.getNode(id)) : prop === "has" ? (id: string) => id === own.id || target.has(id) : bound(target, prop)) }) as typeof head.seen) : head.seen;
      return { ...head, ...(seen ? { seen } : {}), mintPast: (id: string) => served.has(id), seesInFull: () => false };
    }
    return this.sightedAtHead(author, me);
  },

  /** @internal */
  sightedAtHead<S extends AnySchema>(this: Store<S>, author: Principal | undefined, me: NonNullable<Parameters<typeof compileMutation<S>>[3]>, reader = false): NonNullable<Parameters<typeof compileMutation<S>>[3]> {
    if (author === undefined || !hidesFrom(this, author)) return this.servedLacking().mayLack ? { ...me, check: this.keptOnServed() } : me;
    // And a seat that writes a value naming what it may not see has written its own words, though the store held them already.
    const hidden = seesId(this, author);
    // Not where they are its own words already: the write changes nothing, and whatever its value names is not looked at.
    const actor = isBounded(author as Principal) || isSharedSeat(author) ? undefined : actingAs(author as Principal).id;
    const ownAlready = (field: string, node: object): boolean => actor !== undefined && writersOf(this.log as never).writerAt((node as { readonly id: string }).id, field, this.log.length) === actor;
    return { ...me, seen: (reader ? seenAtHead(this, author) : seenBy(this, author)).graph as never, keepUnchanged: (value: unknown, field: string, node: object) => !ownAlready(field, node) && namesUnseen(value, hidden), seesInFull: seesEveryRecord(this as never, author), ...(this.servedLacking().mayLack ? { check: this.keptOnServed() } : {}) };
  },

  /**
   * A PAGE REFUSES A WRITE OF WHAT ITS HOST KEPT FROM IT (Graview HQ
   * feature:f-sights-say-a-control-plane), as the host would: in a store
   * that holds what its host served one seat, with field sight not loaded
   * here, a write of a field the kind requires, that some sight may keep,
   * and that the record it writes came without. Asked of the record as the
   * page holds it, so a field the host served is the seat's to write.
   * Where field sight is loaded it judges every field itself.
   */
  keptOnServed<S extends AnySchema>(this: Store<S>): (primitives: readonly Primitive[], definition: { readonly name: string }) => readonly string[] {
    return (primitives, definition) => {
      if (FIELD_SIGHT.on === true) return [];
      const lacks = this.servedLacking().mayLack!;
      for (let at = primitives.length - 1; at >= 0; at--) {
        const primitive = primitives[at]!;
        if (primitive.op !== "patch-node" && primitive.op !== "splice-text") continue;
        const held = this.graph.getNode(primitive.id) as Record<string, unknown> | undefined;
        if (!held) continue;
        const kind = String(held["kind"]);
        const shape = (this.schema.tryDefinition(kind)?.fields as { shape?: Record<string, { safeParse?(value: unknown): { success: boolean } }> } | undefined)?.shape ?? {};
        const written: Record<string, unknown> = primitive.op === "splice-text" ? { [primitive.field]: primitive.inserted } : primitive.after;
        const stray = Object.keys(written).filter((field) => !Object.hasOwn(held, field) && Object.hasOwn(shape, field) && shape[field]!.safeParse?.(undefined).success === false && lacks(kind, field));
        if (stray.length === 0) continue;
        // A splice is always a write; a field left unset is none, as the host takes it: the record keeps what it holds.
        if (primitive.op === "splice-text" || stray.some((field) => !isUnset(written[field]))) throw new InvalidArguments(definition.name, [{ path: [], message: `does not take ${stray.map((field) => `"${field}"`).join(", ")}` }]);
        const before = { ...primitive.before };
        const after = { ...primitive.after };
        for (const field of stray) delete before[field], delete after[field];
        if (Object.keys(after).length === 0) (primitives as Primitive[]).splice(at, 1);
        else (primitives as Primitive[])[at] = { op: "patch-node", id: primitive.id, before, after };
      }
      return [];
    };
  },

  /**
   * A whole value written over text typed together, as a splice, where
   * `@graview/core/typing` is loaded; and, loaded or not, a whole value of
   * long text written over long text, as the splice that makes the change
   * (`longTextAsSplices`), so the log keeps what changed and not the text twice.
   */
  asSplices<S extends AnySchema>(this: Store<S>, primitives: readonly Primitive[], base?: readonly FieldRevision[]): readonly Primitive[] {
    // A whole value over text whose whole has not arrived is written whole: a splice of it would be made against its preview (Graview HQ feature:f-page-keeps-its-copy).
    const deferred = (id: string, field: string) => this.heldBack.any && this.isDeferred(id, field);
    return longTextAsSplices(this.typedAsSplices(primitives, base), this.graph, deferred);
  },

  /** A whole value written over text typed together, as a splice, where `@graview/core/typing` is loaded; as written otherwise. */
  typedAsSplices<S extends AnySchema>(this: Store<S>, primitives: readonly Primitive[], base?: readonly FieldRevision[]): readonly Primitive[] {
    if (!TYPING.asSplices) return primitives;
    if (!this.heldBack.any) return TYPING.asSplices(this, primitives, base);
    const whole = (one: Primitive) => one.op === "patch-node" && Object.keys(one.after).some((field) => this.isDeferred(one.id, field));
    if (!primitives.some(whole)) return TYPING.asSplices(this, primitives, base);
    return primitives.flatMap((one) => (whole(one) ? [one] : TYPING.asSplices!(this, [one], base)));
  },

  missingFor<S extends AnySchema>(this: Store<S>, call: MutationCall, principal?: Principal): MissingRecordError | undefined {
    const behind = this.judgedBehind(principal ?? this.by);
    return behind ? behind.missingFor(call, principal) : this.missingForHere(call, principal ?? HUMAN);
  },

  /** `missingFor`, over this store as it is. */
  missingForHere<S extends AnySchema>(this: Store<S>, call: MutationCall, principal: Principal): MissingRecordError | undefined {
    call = this.spelledCall(call);
    const mutation = this.mutations.get(call.name);
    const named = new Set(this.namedIn(call));
    if (!mutation || named.size === 0) return undefined;
    // Served, not only in sight: a record withheld whole for a field it cannot do without is not there for this seat either.
    const seen = seenBy(this, principal).graph;
    for (const id of named) {
      if (seen.has(id)) continue;
      return new MissingRecordError(id, `“${mutation.title ?? call.name}” names a record that is not there.`);
    }
    return undefined;
  },

  mayAdminister<S extends AnySchema>(this: Store<S>, module: string, principal: Principal = HUMAN): boolean {
    const declared = this.modules.administered.get(module);
    if (!declared) return false;
    return (declared.mutations ?? []).some((name) => {
      const mutation = this.mutations.get(name);
      return !!mutation && subjectKinds(mutation).some((kind) => permits(this.policy, principal, name, kind, this.viaOf(mutation), undefined, undefined, undefined, undefined, undefined, mutation.subject ? OFFERED : undefined).ok);
    });
  },

  resolveRef<S extends AnySchema>(this: Store<S>, arg: Pick<NodeRefArg, "name" | "kinds">, given: string, principal?: Principal): RefResolution {
    const behind = this.judgedBehind(principal ?? this.by);
    if (behind) return behind.resolveRef(arg, given, principal);
    return this.resolveRefHere(arg, given, principal ?? HUMAN);
  },

  /** `resolveRef`, over this store as it is. */
  resolveRefHere<S extends AnySchema>(this: Store<S>, arg: Pick<NodeRefArg, "name" | "kinds">, given: string, principal: Principal): RefResolution {
    const sighted = (this.policy?.sees?.length ?? 0) > 0;
    const visible = (id: string): boolean => !sighted || this.seesHere(principal, id);
    const named = this.graph.getNode(given);
    this.labels ??= new LabelIndex(this.graph);
    if (named && visible(given)) return { ok: true, id: given, label: this.labels.labelOf(given) ?? given, by: "id" };
    const found = this.labels.lookup(arg.kinds, given);
    // A name is a live record's when one has it, and an archived one's only when none does (FR-173).
    const live = (ids: readonly string[]): readonly string[] => {
      const kept = ids.filter((id) => !this.graph.isArchived(id));
      return kept.length ? kept : ids;
    };
    const exact = live(found.exact.filter(visible));
    const exactly = exact.length > 0;
    const candidates: RefCandidate[] = (exactly ? exact : live(found.prefix.filter(visible)))
      .map((id) => ({ id, kind: this.graph.getNode(id)!.kind, label: this.labels!.labelOf(id) ?? id }))
      .sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : a.id < b.id ? -1 : 1));
    if (candidates.length === 1) return { ok: true, id: candidates[0]!.id, label: candidates[0]!.label, by: exactly ? "label" : "prefix" };
    return refusalFor(this.schema, arg, given, candidates);
  },

  /** The mutations the policy offers a principal, read-only or not: what a sight's "who may make it sees it" reads. */
  offeredTo<S extends AnySchema>(this: Store<S>, principal: Principal): readonly AnyMutationDefinition<S>[] {
    // A seat bounded by another's sight is offered nothing (Graview HQ feature:f-seat-bounded-by-another-seat).
    if (isBounded(principal)) return [];
    principal = this.seated(principal);
    const all = this.allMutations();
    const declared = permittedMutations(
      this.policy,
      principal,
      all.filter((mutation) => !mutation.derived && mutation !== this.publisher),
    );
    // Publishing is offered to the declaration's publishers (Roadmap f-publishing-lifecycle).
    const publishing = this.publisher && PUBLISHING.verdict!(this, principal).ok ? [this.publisher] : [];
    // A derived act is offered when the kind's own acts it rides are.
    const derived = all.filter(
      (mutation) =>
        mutation.derived !== undefined &&
        permits(this.policy, principal, mutation.name, mutation.derived.kind, this.viaOf(mutation), actingAs(principal).id, undefined, undefined, undefined, undefined, OFFERED).ok,
    );
    const offered = [...declared, ...publishing, ...derived];
    // One of the host's acts is offered only to whom its `by` names (Graview HQ feature:f-host-backed-kinds).
    return offered.filter((mutation) => !this.noOneToBe(mutation, principal) && byLets(mutation as never, principal));
  },

  /**
   * The kind a call acts on, read off the mutation's own subject binding.
   *
   * Undefined when the mutation declares no subject, or when the argument
   * names a node that is not there — an add, say. A grant restricted by kind
   * refuses that case rather than allowing it: the safe reading of "I could
   * not tell what this acts on" is no.
   */
  subjectKindOf<S extends AnySchema>(this: Store<S>, call: MutationCall, principal: Principal = SYSTEM): string | undefined {
    const definition = this.mutations.get(call.name);
    const subject = definition?.subject;
    if (!subject) return undefined;
    const id = call.args[subject.arg];
    /*
     * NOT CHOSEN YET — offered from the far end, the subject is still to be
     * asked for. Its kind is the act's to say when it names one: asked as
     * "no kind", a grant drawn by kind ("a reviewer, on talks") refused the
     * reviewer on every topic with "a chair or a reviewer can".
     */
    if (typeof id !== "string") return subject.kinds !== "*" && subject.kinds.length === 1 ? (subject.kinds[0] as string) : undefined;
    /*
     * A record the principal is not served is judged as one that is not
     * there: its kind is not the policy's to read aloud (FR-55). Served,
     * not only in sight, as `missingFor` reads it: a record withheld whole
     * for a field it cannot do without answered a grant drawn by kind as
     * its kind, and an absent id as no kind, so the refusal told the two
     * apart.
     */
    if (!isSystem(principal) && !seenBy(this, principal).graph.has(id)) return undefined;
    return this.graph.getNode(id)?.kind as string | undefined;
  },
} satisfies Pick<Store<AnySchema>, "mutation" | "spelled" | "heldLineage" | "ownBatch" | "answersSuggestion" | "spelledCall" | "viaOf" | "writesBack" | "permits" | "refusedOncePersonMade" | "judged" | "mayPropose" | "proposal" | "permitsProposal" | "repeatMakes" | "madeBy" | "holdsAcross" | "namedIn" | "refusesAgent" | "namesTurnedOff" | "keepsToItsKinds" | "ofKinds" | "seatMarkOf" | "sighted" | "sightedAtHead" | "keptOnServed" | "asSplices" | "typedAsSplices" | "missingFor" | "missingForHere" | "permitsHere" | "mayProposeHere" | "resolveRefHere" | "mayAdminister" | "resolveRef" | "offeredTo" | "subjectKindOf">;
