import "../field-sight.js";
import { isArchived } from "../graph/archived.js";
import { type AnyGraphNode } from "../graph/types.js";
import type { Operation } from "../ops/types.js";
import { actingAs, boundedRefusal, grantsTo, isBounded, isSystem, seatedIn } from "../permissions/policy.js";
import { PermissionDeniedError, type Principal, type Sight } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { seesEveryRecord } from "../seen.js";
import { VOTE_SUGGESTION } from "../mutations/vote-suggestion.js";
import { actSpelledAs } from "../mutations/act-spelling.js";
import { formatWrites, makerKey, Pending, text } from "./kept.js";
import { mayRun as storeMayRun, type MayRunAnswer, type MayRunAsk } from "../may-run.js";
import { mayRefusedBy, previewSaid, previewTouched, type PortMayRun, type PortPreview, type PreviewedLink, type PreviewedRecord } from "./port-preview.js";
import { PortStore, ReadsPastItsWorkingSet, type PortAct, type ServedOver } from "./port-store.js";

/**
 * `@graview/core/storage/preview`'s store side: WHAT A SEAT MAY RUN, AND AN
 * ACT PREVIEWED, through a port store, each as its seat is served it.
 */




class PortOffer<S extends AnySchema = AnySchema> {
  constructor(readonly store: PortStore<S>) {}


  /**
   * WHICH ACTS A SEAT MAY RUN, THROUGH THE PORT (Graview HQ
   * feature:f-page-opens-on-windows, piece 3): each ask answered as
   * `mayRun` (`@graview/core/seat`) answers it on the memory store, on the
   * working set `apply` would run the act on, read past it as `apply`
   * reads, and nothing written. What the page offers is what this answers,
   * so an act it offers is not then refused for what it was asked of: a
   * record the seat may not see is answered as one that does not exist,
   * and an act that would read past its working set is answered refused,
   * as it would be. `asOf` is the head it was judged at: the page asks
   * again once a record it holds changes, and an act asked with it as
   * `ifUnchangedSince` is refused as a change since rather than run on
   * what the seat was not shown.
   */
  mayRun(seat: Principal, asks: readonly MayRunAsk[]): PortMayRun {
    this.store.holdReads(seat);
    const asOf = this.store.head;
    // Writes held by a change to the app: each act is refused as `apply` would refuse it now.
    let held: unknown;
    try {
      this.store.holdWrites(seat);
    } catch (error) {
      held = error;
    }
    return { asOf, answers: asks.map((ask) => (held !== undefined ? mayRefusedBy(held) : this.mayRunOne(seat, ask))) };
  }

  private mayRunOne(seat: Principal, ask: MayRunAsk): MayRunAnswer {
    const mutations = this.store.options.app.mutations ?? [];
    const named = actSpelledAs(ask.act, mutations.map((each) => each.name));
    const subject = mutations.find((each) => each.name === named)?.subject?.arg;
    // The working set starts from the record the act is on, under its subject argument, and the records its arguments name.
    const args: Record<string, unknown> = { ...(ask.record !== undefined ? { [subject ?? ""]: ask.record } : {}), ...(ask.args ?? {}) };
    const pending = new Pending(this.store.port, this.store.shape);
    const head = this.store.head;
    if (head === 0) formatWrites(pending, this.store.shape.said);
    this.store.targetsFor(pending, head);
    let answer: MayRunAnswer | undefined;
    // A vote reads the suggestion it is on, by key, as `apply` reads it.
    const suggestion = actSpelledAs(ask.act, [VOTE_SUGGESTION]) === VOTE_SUGGESTION && typeof args.suggestion === "string" ? [args.suggestion] : [];
    try {
      this.store.run(pending, { act: { name: ask.act, args }, author: seat }, undefined, {
        suggestions: suggestion,
        answer: (store) => {
          answer = storeMayRun(store, seat, ask);
          return { ops: [] };
        },
      });
    } catch (error) {
      return mayRefusedBy(error);
    }
    if (!answer) return mayRefusedBy(new ReadsPastItsWorkingSet(ask.act, []));
    // Held to the app's limits, which `mayRun` does not judge: an act it allows is tried as `apply` writes it, and one over them is refused as `apply` refuses it.
    if (answer.answer === "allowed" && this.store.limits && this.seesWholeApp(seat)) {
      const trial = new Pending(this.store.port, this.store.shape);
      if (head === 0) formatWrites(trial, this.store.shape.said);
      this.store.targetsFor(trial, head);
      try {
        this.store.written(trial, this.store.run(trial, { act: { name: ask.act, args: { ...(ask.record !== undefined && subject !== undefined ? { [subject]: ask.record } : {}), ...(ask.args ?? {}) } }, author: seat }));
      } catch (error) {
        return mayRefusedBy(error);
      }
    }
    return answer;
  }

  /**
   * WHAT A GESTURE WOULD DO, THROUGH THE PORT (Graview HQ
   * feature:f-page-opens-on-windows, piece 3): the acts run as `applyAll`
   * runs them, on their working set, held to the head and the app's limits,
   * and nothing written or told. Answered as the seat would be served it:
   * each record the gesture changes that the seat sees before it or after
   * it, as it is served it on each side; each link it adds or takes out
   * between two records the seat sees on that side; and a sentence of
   * those alone. A record the seat sees on neither side, a field its sight
   * keeps, and a record whose change is all in such a field are left out
   * and counted nowhere, so a gesture that changes only what the seat may
   * not see is answered as one that changes nothing. Refused as `applyAll`
   * would refuse it.
   */
  preview(acts: readonly PortAct[], by: { readonly author: Principal }): PortPreview {
    try {
      this.store.holdWrites(by.author);
      this.store.filled();
      const head = this.store.head;
      if (acts.length === 0) {
        this.store.servable(by.author);
        if (isBounded(by.author)) throw new PermissionDeniedError(boundedRefusal("apply"));
        return { ok: true, asOf: head, records: [], links: { added: [], removed: [] }, said: previewSaid([], 0, 0) };
      }
      const pending = new Pending(this.store.port, this.store.shape);
      if (head === 0) formatWrites(pending, this.store.shape.said);
      this.store.targetsFor(pending, head);
      const ops = this.store.run(pending, { act: acts[0]!, also: acts.slice(1), author: by.author });
      // Held to the app's limits only for a seat that sees every record and field: whether a gesture is over them turns on what the app holds, so for any other seat it is `apply` alone that says so.
      this.store.written(pending, ops, this.seesWholeApp(by.author));
      return this.previewed(pending, ops, by.author, head);
    } catch (error) {
      return { ok: false, error: error as Error };
    }
  }

  /**
   * Whether a seat sees every record of every kind and every field of them:
   * the system, or a seat whose sights show it each kind whole and keep no
   * field. Only such a seat is told, before it acts, that a gesture would
   * take the app past its limits, which count what any other seat may not see.
   */
  private seesWholeApp(seat: Principal): boolean {
    if (isSystem(seat)) return true;
    if (isBounded(seat)) return false;
    const seated = seatedIn(this.store.judging as never, seat);
    const every = seesEveryRecord(this.store.judged, seated);
    if (!(this.store.options.app.schema.kinds as readonly string[]).every((kind) => every(kind))) return false;
    const acting = actingAs(seated);
    return !((this.store.policy?.sees ?? []) as readonly Sight[]).some((sight) => grantsTo(sight, acting) && (sight as { readonly fields?: unknown }).fields !== undefined);
  }

  /** A gesture's ops, written into its group and never committed, said as the seat is served each record and link before and after them. */
  private previewed(pending: Pending, ops: readonly Operation[], seat: Principal, asOf: number): PortPreview {
    const touched = previewTouched(ops);
    // After, judged on the port as the gesture leaves it; before, as it stands.
    const seesAfter = this.store.seesFor(pending, seat, new Map(), new Map());
    // Served as the port stands after the gesture: the fields a sight keeps, a field naming a record, and who made it, judged on what the gesture leaves.
    const over: ServedOver = {
      graph: this.store.judgingOver(pending),
      // A record the gesture leaves is judged as it leaves it; any other name as the port judges one (taken out, or naming no record).
      seesId: (id) => (pending.record(id) !== undefined ? seesAfter(id) : this.store.seesId(seat, id)),
      makerOf: (id) => {
        const value = pending.get(makerKey(id));
        return value === undefined ? undefined : text(value);
      },
    };
    const after = (id: string): AnyGraphNode | undefined => {
      const record = pending.record(id);
      return record && !isArchived(record.node) && seesAfter(id) ? this.store.served(seat, record.node, record.wrote, over) : undefined;
    };
    const before = (id: string): AnyGraphNode | undefined => this.store.shown(seat, this.store.recordOf(id));
    const records: PreviewedRecord[] = [];
    for (const id of touched.ids) {
      const was = before(id);
      const is = after(id);
      if (!was && !is) continue;
      // Changed only in what the seat is not shown: served alike on both sides, it is no change to it.
      if (was && is && JSON.stringify(was) === JSON.stringify(is)) continue;
      records.push({ id, ...(was ? { before: was } : {}), ...(is ? { after: is } : {}) });
    }
    const added: PreviewedLink[] = [];
    const removed: PreviewedLink[] = [];
    for (const { edge, net } of touched.links.values()) {
      if (net > 0 && after(edge.from) && after(edge.to)) added.push({ kind: edge.kind, from: edge.from, to: edge.to });
      if (net < 0 && before(edge.from) && before(edge.to)) removed.push({ kind: edge.kind, from: edge.from, to: edge.to });
    }
    return { ok: true, asOf, records, links: { added, removed }, said: previewSaid(records, added.length, removed.length) };
  }

}

const held = new WeakMap<PortStore<AnySchema>, PortOffer<AnySchema>>();

/** The one PortOffer a store has, made the first time it is asked for. */
function portOfferOf<S extends AnySchema>(store: PortStore<S>): PortOffer<S> {
  let one = held.get(store as unknown as PortStore<AnySchema>);
  if (!one) held.set(store as unknown as PortStore<AnySchema>, (one = new PortOffer(store as unknown as PortStore<AnySchema>)));
  return one as unknown as PortOffer<S>;
}

/** WHAT A SEAT MAY RUN THROUGH THE PORT, each ask answered as the memory store's `mayRun` answers it, and with what it would refuse. */
export function mayRun<S extends AnySchema>(store: PortStore<S>, seat: Principal, asks: readonly MayRunAsk[]): PortMayRun {
  return portOfferOf(store).mayRun(seat, asks);
}

/** ACTS PREVIEWED THROUGH THE PORT: what they would make, as their seat would be served it, with nothing written. */
export function preview<S extends AnySchema>(store: PortStore<S>, acts: readonly PortAct[], by: { readonly author: Principal }): PortPreview {
  return portOfferOf(store).preview(acts, by);
}
