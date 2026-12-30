import "../field-sight.js";
import type { Operation } from "../ops/types.js";
import type { MutationCall } from "../mutations/types.js";
import { type Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { VOTE_SUGGESTION, VOTING, type SuggestionAnswerOptions, type Vote } from "../mutations/vote-suggestion.js";
import { opById, waitingLike } from "./suggestions-kept.js";
import { PROPOSE_CHANGES } from "../mutations/propose-changes.js";
import { formatWrites, Pending } from "./kept.js";
import { keptHead } from "./port.js";
import { PortStore, type PortAnswerOptions, type PortActResult, type PortActAsked, type Answering } from "./port-store.js";

/**
 * `@graview/core/storage/suggestions`'s store side: A SUGGESTION VOTED ON,
 * ACCEPTED, DECLINED OR WITHDRAWN, AND CHANGES PROPOSED, through a port
 * store, each judged as the memory store judges it.
 */




class PortSuggestions<S extends AnySchema = AnySchema> {
  constructor(readonly store: PortStore<S>) {}


  /**
   * A VOTE ON A SUGGESTION THROUGH THE PORT (Graview HQ
   * feature:f-port-votes-and-suggestions), as `voteSuggestion` votes on the
   * memory store: for it, against it, or `null` to withdraw, committed as a
   * group of one. The store it runs on holds the ops the suggestion's
   * reading needs, read by key (`S`), so it is judged as the memory store
   * judges it; the built-in `vote-suggestion` act, applied as any act, is
   * judged the same way.
   */
  voteSuggestion(id: string, vote: Vote, by: PortAnswerOptions): PortActResult {
    return this.answer(id, { vote }, by);
  }

  /**
   * A SUGGESTION ACCEPTED THROUGH THE PORT, as `acceptSuggestion` accepts it
   * on the memory store: its calls made as the seat, carrying its lineage —
   * of a suggestion of several, only the places `items` names — or, from a
   * seat that may not make them, a vote for it. Committed as a group of one.
   */
  acceptSuggestion(id: string, by: PortAnswerOptions & { readonly items?: readonly number[] }): PortActResult {
    return this.answer(id, "accept", by);
  }

  /** A SUGGESTION DECLINED THROUGH THE PORT, as `declineSuggestion` declines it: an undo of it, or a vote against it from a seat that may not decide it. */
  declineSuggestion(id: string, by: PortAnswerOptions): PortActResult {
    return this.answer(id, "decline", by);
  }

  /** A SUGGESTION ITS MAKER WITHDRAWS THROUGH THE PORT, as `withdrawSuggestion` withdraws it: an undo of it by whoever made it, which is no decline (Graview HQ feature:f-port-suggestions-follow-ups). */
  withdrawSuggestion(id: string, by: PortAnswerOptions): PortActResult {
    return this.answer(id, "withdraw", by);
  }

  /**
   * CHANGES PROPOSED FOR REVIEW THROUGH THE PORT, as `propose` proposes them
   * on the memory store (Graview HQ feature:f-port-suggestions-follow-ups):
   * the suggestions that may be the same calls asked again are read by key
   * (`Sn`), so the same change already waiting is answered with the
   * suggestion that waits (`op`) and nothing is written; else the proposal
   * is made and committed as a group of one. `op` is undefined where the
   * calls would change nothing.
   */
  propose(calls: readonly MutationCall[], by: { readonly author: Principal; readonly intent?: string }): PortActResult & { readonly op?: Operation } {
    this.store.holdWrites(by.author);
    const proposing = VOTING.propose;
    if (!proposing) return { ok: false, error: new Error("Load @graview/core/tidying to propose a change.") };
    let made: Operation | undefined;
    const pending = new Pending(this.store.port, this.store.shape);
    const like = this.store.head > 0 ? [...waitingLike(pending, calls)] : [];
    const args = { calls: calls.map(({ name, args }) => ({ name, args })), ...(by.intent !== undefined ? { intent: by.intent } : {}) };
    const result = this.answering(pending, { act: { name: PROPOSE_CHANGES, args }, author: by.author }, undefined, {
      suggestions: like,
      answer: (store) => {
        const head = store.log.length;
        made = proposing(store, by.author, calls, by.intent);
        return { ops: store.log.opsFrom(head) };
      },
    });
    if (!result.ok || made === undefined) return result;
    // The one that waits, as the port keeps it, rather than as the store it was read into holds it.
    const op = result.ops.find((one) => one.id === made!.id) ?? opById(pending, made.id) ?? made;
    return { ...result, op };
  }

  private answer(id: string, answer: "accept" | "decline" | "withdraw" | { readonly vote: Vote }, by: PortAnswerOptions & { readonly items?: readonly number[] }): PortActResult {
    this.store.holdWrites(by.author);
    const pending = new Pending(this.store.port, this.store.shape);
    const head = this.store.head;
    const answering = VOTING.answer;
    if (!answering) return { ok: false, error: new Error("Load @graview/core/tidying to answer a suggestion.") };
    const { author } = by;
    // What the memory store's answer is handed: only what was said, as `ApplyOptions` would carry it.
    const options: SuggestionAnswerOptions = { author, ...(by.items !== undefined && { items: by.items }), ...(by.intent !== undefined && { intent: by.intent }), ...(by.via !== undefined && { via: by.via }), ...(by.batch !== undefined && { batch: by.batch }) };
    // A decline or a withdrawal is an undo of the suggestion's batch: read from core's undo horizon as any undo is, so an op the batch holds beside the suggestion is taken back with it.
    const batch = (answer === "decline" || answer === "withdraw") && head > 0 ? opById(pending, id)?.batch : undefined;
    // A batch the answer joins that holds a suggestion: that suggestion read too, so the store refuses to join it as the memory store does. Read from the undo horizon, and only where a batch is named.
    const joins = by.batch !== undefined && head > 0 ? this.store.undoHistory(head).ops.filter((op) => op.batch === by.batch && op.suggests !== undefined).map((op) => op.id) : [];
    return this.answering(pending, { act: { name: typeof answer === "object" ? VOTE_SUGGESTION : `${answer}-suggestion`, args: { suggestion: id } }, author }, batch === undefined ? undefined : [batch], { suggestions: [id, ...joins], answer: (store) => answering(store, id, answer, options) });
  }

  /** An answer run on its working set and committed as a group of one. */
  private answering(pending: Pending, asked: PortActAsked, undoing: readonly string[] | undefined, answer: Answering<S>): PortActResult {
    this.store.holdWrites(asked.author);
    const head = this.store.head;
    // The first op on a port writes its formats, as any commit does.
    if (head === 0) formatWrites(pending, this.store.shape.said);
    this.store.targetsFor(pending, head);
    try {
      const ops = this.store.run(pending, asked, undoing, answer);
      this.store.written(pending, ops);
      if (pending.size > 0) {
        this.store.port.batch(pending.writes(), { head });
        this.store.kept = keptHead(this.store.port);
        this.store.afterCommit(pending);
      }
      return { ok: true, ops, seq: ops.at(-1)?.seq ?? head };
    } catch (error) {
      return { ok: false, error: error as Error };
    }
  }

}

const held = new WeakMap<PortStore<AnySchema>, PortSuggestions<AnySchema>>();

/** The one PortSuggestions a store has, made the first time it is asked for. */
function portSuggestionsOf<S extends AnySchema>(store: PortStore<S>): PortSuggestions<S> {
  let one = held.get(store as unknown as PortStore<AnySchema>);
  if (!one) held.set(store as unknown as PortStore<AnySchema>, (one = new PortSuggestions(store as unknown as PortStore<AnySchema>)));
  return one as unknown as PortSuggestions<S>;
}

/** A VOTE ON A SUGGESTION THROUGH THE PORT, as `voteSuggestion` votes on the memory store. */
export function voteSuggestion<S extends AnySchema>(store: PortStore<S>, id: string, vote: Vote, by: PortAnswerOptions): PortActResult {
  return portSuggestionsOf(store).voteSuggestion(id, vote, by);
}

/** A SUGGESTION ACCEPTED THROUGH THE PORT, as `acceptSuggestion` accepts it on the memory store. */
export function acceptSuggestion<S extends AnySchema>(store: PortStore<S>, id: string, by: PortAnswerOptions & { readonly items?: readonly number[] }): PortActResult {
  return portSuggestionsOf(store).acceptSuggestion(id, by);
}

/** A SUGGESTION DECLINED THROUGH THE PORT, as `declineSuggestion` declines it on the memory store. */
export function declineSuggestion<S extends AnySchema>(store: PortStore<S>, id: string, by: PortAnswerOptions): PortActResult {
  return portSuggestionsOf(store).declineSuggestion(id, by);
}

/** A SUGGESTION ITS MAKER WITHDRAWS THROUGH THE PORT, as `withdrawSuggestion` withdraws it on the memory store. */
export function withdrawSuggestion<S extends AnySchema>(store: PortStore<S>, id: string, by: PortAnswerOptions): PortActResult {
  return portSuggestionsOf(store).withdrawSuggestion(id, by);
}

/** CHANGES PROPOSED FOR REVIEW THROUGH THE PORT, as `propose` proposes them on the memory store; `op` is the suggestion made, or the same one already waiting. */
export function propose<S extends AnySchema>(store: PortStore<S>, calls: readonly MutationCall[], by: { readonly author: Principal; readonly intent?: string }): PortActResult & { readonly op?: Operation } {
  return portSuggestionsOf(store).propose(calls, by);
}
