import type { Graph, GraphWrites } from "../graph/graph.js";
import type { AnySchema, NodeOfSchema } from "../schema/schema.js";
import { judgeOne, twinKey } from "./engine.js";
import type { EvaluateOptions, InvariantDefinition, Violation } from "./types.js";

/**
 * A STORE'S RULES, JUDGED WHERE A CHANGE REACHED (Graview HQ
 * feature:f-live-write-costs-what-it-touches; docs/larger-apps.md, D13).
 *
 * `evaluate` judges every rule over every record. Kept here, each rule's
 * judgment of each record is held with what it read — the records it asked
 * for, the records a walk handed it, the kinds it listed — and a change is
 * judged again only where it reached: the records it wrote, for the rules
 * over their kinds, and the judgments that read one of them (the reverse
 * reads, `readers`). Up to the fan-out limit; past it, the rest are marked
 * stale and judged when they are next asked about, or by a sweep.
 *
 * A rule that cannot say what it reads (one written as a function without
 * `reads`, one over the whole graph) is judged whole after every change, as
 * it always was: nothing switches on an app's size.
 *
 * The answer is `evaluate`'s, in its order: the rules over the graph first,
 * then each record in the graph's order, each rule over its kind in the
 * order the rules are in force, a twin said once.
 */
export class KeptJudgment<S extends AnySchema> {
  /** The rules over the whole graph, in the order in force. */
  private readonly overGraph: readonly InvariantDefinition<S>[];
  /** The rules over a kind, in the order in force: a judgment's key is its place here and its record's id. */
  private readonly overKinds: readonly InvariantDefinition<S>[];
  /** Each kind's rules, by their place in `overKinds`, in order. */
  private readonly byKind = new Map<string, number[]>();
  /** Whether each rule over a kind says what it reads (`InvariantDefinition.reads`), and so is judged where a change reached; else whole. */
  private readonly tracked: readonly boolean[];
  private readonly all: { readonly invariants: readonly InvariantDefinition<S>[]; readonly registered: ReadonlySet<string> };

  /** What the rules over the graph said, each a `[raw, said]` list. */
  private overGraphSaid: { readonly raw: Violation[]; readonly said: Violation[] }[] = [];
  /** Each record's judgments that found something, by the rule's place. */
  private readonly verdicts = new Map<string, Map<number, { readonly raw: Violation[]; readonly said: Violation[] }>>();
  /** What each judgment read beyond its own record, kept so it can be taken out of the reverse reads. */
  private readonly readsOf = new Map<string, { readonly ids: readonly string[]; readonly kinds: readonly string[]; readonly whole: boolean }>();
  /** The reverse reads: for each record, the judgments that read it. */
  private readonly readers = new Map<string, Set<string>>();
  /** For each kind, the judgments that listed it. */
  private readonly kindReaders = new Map<string, Set<string>>();
  /** The judgments that read the whole graph. */
  private readonly wholeReaders = new Set<string>();
  /** The judgments a change reached past the fan-out limit, not judged since: what they say is what they said before it. */
  readonly stale = new Set<string>();
  /** The answer, while no judgment moved. */
  private answer: Violation[] | undefined;

  constructor(
    private readonly graph: Graph<S>,
    invariants: readonly InvariantDefinition<S>[],
    private readonly options: EvaluateOptions<S>,
  ) {
    this.all = { invariants, registered: new Set(invariants.map((rule) => rule.name)) };
    this.overGraph = invariants.filter((rule) => rule.scope === "graph");
    this.overKinds = invariants.filter((rule) => rule.scope !== "graph");
    this.tracked = this.overKinds.map((rule) => rule.reads?.(graph.schema) !== undefined);
    this.overKinds.forEach((rule, at) => {
      const kind = (rule.scope as { readonly kind: string }).kind;
      const list = this.byKind.get(kind);
      if (list) list.push(at);
      else this.byKind.set(kind, [at]);
    });
    this.judgeAll();
  }

  /** Every rule over every record, as `evaluate` judges them: what a store keeps from the start, and after the graph was put back whole. */
  judgeAll(): void {
    this.overGraphSaid = [];
    this.verdicts.clear();
    this.readsOf.clear();
    this.readers.clear();
    this.kindReaders.clear();
    this.wholeReaders.clear();
    this.stale.clear();
    this.answer = undefined;
    this.judgeOverGraph();
    for (const node of this.graph.allNodes()) {
      for (const at of this.byKind.get(node.kind) ?? []) this.judge(at, node);
    }
  }

  /**
   * A CHANGE, JUDGED WHERE IT REACHED: the records it wrote, under the rules
   * over their kinds; the judgments that read one of them, up to `fanOut`
   * of them, the rest marked stale (or, `marking: false`, left as they
   * were); and every rule that cannot say what it reads, whole. Answers the
   * keys it judged or let go, which judging them again puts back (`again`),
   * and how many judgments it reached past the limit.
   */
  rejudge(writes: GraphWrites, fanOut: number, marking = true): { readonly keys: readonly string[]; readonly beyond: number } {
    if (writes.whole) {
      this.judgeAll();
      return { keys: [], beyond: 0 };
    }
    if (writes.ids.size === 0) return { keys: [], beyond: 0 };
    this.answer = undefined;
    const keys: string[] = [];
    const direct = new Set<string>();
    const reached = new Set<string>();
    for (const [id, kinds] of writes.ids) {
      const node = this.graph.getNode(id);
      const live = node !== undefined && !this.graph.isArchived(id);
      const was = new Set(kinds);
      if (node) was.add(node.kind);
      for (const kind of was) {
        for (const at of this.byKind.get(kind) ?? []) {
          if (!this.tracked[at]) continue;
          const key = keyOf(at, id);
          // Judged again under its kind's rules; let go under a kind it no longer is, or once it is gone or set aside.
          if (live && node!.kind === kind) direct.add(key);
          else if (this.readsOf.has(key) || this.verdicts.get(id)?.has(at) || this.stale.has(key)) (this.forget(key), keys.push(key));
        }
        for (const key of this.kindReaders.get(kind) ?? []) reached.add(key);
      }
      for (const key of this.readers.get(id) ?? []) reached.add(key);
      // A record gone whose kind the write did not say: every judgment of it let go.
      if (!node) for (const at of [...(this.verdicts.get(id)?.keys() ?? [])]) (this.forget(keyOf(at, id)), keys.push(keyOf(at, id)));
    }
    for (const key of this.wholeReaders) reached.add(key);
    for (const key of direct) reached.delete(key);
    for (const key of direct) (this.judgeKey(key), keys.push(key));
    let judged = 0;
    let beyond = 0;
    for (const key of reached) {
      if (judged < fanOut) {
        this.judgeKey(key);
        keys.push(key);
        judged++;
      } else {
        beyond++;
        if (marking) this.stale.add(key);
      }
    }
    this.judgeWhole();
    return { keys, beyond };
  }

  /** Judgments made again from the graph as it stands, by key: what puts back the ones a rehearsal judged (`rejudge`'s `keys`). */
  again(keys: readonly string[]): void {
    this.answer = undefined;
    for (const key of keys) this.judgeKey(key);
    this.judgeWhole();
  }

  /** Up to `limit` stale judgments made now, the oldest first, or those about `ids` alone; answers how many are still stale. */
  sweep(limit: number, ids?: ReadonlySet<string>): number {
    let done = 0;
    // The set itself, not a copy: a sweep costs what it judges, however many are left.
    for (const key of this.stale) {
      if (done >= limit) break;
      if (ids && !ids.has(subjectOf(key))) continue;
      this.answer = undefined;
      this.judgeKey(key);
      done++;
    }
    return this.stale.size;
  }

  /** What the rules say now, as `evaluate` answers: kept while no judgment moves. */
  violations(): Violation[] {
    if (this.answer) return this.answer;
    const listed: { readonly raw: Violation; readonly said: Violation }[] = [];
    for (const one of this.overGraphSaid) one.raw.forEach((raw, at) => listed.push({ raw, said: one.said[at]! }));
    const order = (id: string) => this.graph.orderOf(id) ?? Number.POSITIVE_INFINITY;
    const subjects = [...this.verdicts.keys()].sort((a, b) => order(a) - order(b));
    for (const id of subjects) {
      const held = this.verdicts.get(id)!;
      for (const at of [...held.keys()].sort((a, b) => a - b)) {
        const one = held.get(at)!;
        one.raw.forEach((raw, index) => listed.push({ raw, said: one.said[index]! }));
      }
    }
    const seen = new Set<string>();
    const answer: Violation[] = [];
    for (const { raw, said } of listed) {
      const key = twinKey(raw);
      if (seen.has(key)) continue;
      seen.add(key);
      answer.push(said);
    }
    this.answer = answer;
    return answer;
  }

  /** How many judgments it holds the reads of, and how many reverse reads: what the reverse-read map costs (D6). */
  get size(): { readonly judgments: number; readonly reverseReads: number } {
    let reverse = 0;
    for (const set of this.readers.values()) reverse += set.size;
    for (const set of this.kindReaders.values()) reverse += set.size;
    return { judgments: this.readsOf.size, reverseReads: reverse + this.wholeReaders.size };
  }

  private judgeOverGraph(): void {
    this.overGraphSaid = this.overGraph.map((rule) => judgeOne(this.graph, rule, undefined, this.options, this.all) ?? { raw: [], said: [] });
  }

  /** Every rule that cannot say what it reads, over every record of its kind, and every rule over the graph: judged whole, after any change. */
  private judgeWhole(): void {
    this.judgeOverGraph();
    this.overKinds.forEach((rule, at) => {
      if (this.tracked[at]) return;
      const kind = (rule.scope as { readonly kind: string }).kind;
      for (const [id, held] of this.verdicts) if (held.has(at)) (held.delete(at), held.size === 0 && this.verdicts.delete(id));
      for (const node of this.graph.nodesOfKind(kind as never)) this.judge(at, node as NodeOfSchema<S>);
    });
  }

  private judgeKey(key: string): void {
    const at = ruleOf(key);
    const id = subjectOf(key);
    const node = this.graph.getNode(id);
    const kind = (this.overKinds[at]!.scope as { readonly kind: string }).kind;
    if (!node || node.kind !== kind || this.graph.isArchived(id)) {
      this.forget(key);
      return;
    }
    this.judge(at, node);
  }

  /** One rule over one record, judged and held with what it read. */
  private judge(at: number, node: NodeOfSchema<S>): void {
    const key = keyOf(at, node.id);
    this.unread(key);
    this.stale.delete(key);
    const rule = this.overKinds[at]!;
    const tracked = this.tracked[at];
    const { result, reads } = tracked ? this.graph.readsOf(() => judgeOne(this.graph, rule, node, this.options, this.all)) : { result: judgeOne(this.graph, rule, node, this.options, this.all), reads: undefined };
    let held = this.verdicts.get(node.id);
    if (result && result.raw.length > 0) {
      if (!held) this.verdicts.set(node.id, (held = new Map()));
      held.set(at, result);
    } else if (held) {
      held.delete(at);
      if (held.size === 0) this.verdicts.delete(node.id);
    }
    if (!reads) return;
    const ids = [...reads.ids].filter((id) => id !== node.id);
    if (ids.length === 0 && reads.kinds.size === 0 && !reads.whole) return;
    this.readsOf.set(key, { ids, kinds: [...reads.kinds], whole: reads.whole });
    for (const id of ids) addTo(this.readers, id, key);
    for (const kind of reads.kinds) addTo(this.kindReaders, kind, key);
    if (reads.whole) this.wholeReaders.add(key);
  }

  /** A judgment let go: its record gone, set aside, or of another kind now. */
  private forget(key: string): void {
    this.unread(key);
    this.stale.delete(key);
    const id = subjectOf(key);
    const held = this.verdicts.get(id);
    if (held?.delete(ruleOf(key)) && held.size === 0) this.verdicts.delete(id);
  }

  /** A judgment's reads taken out of the reverse reads. */
  private unread(key: string): void {
    const reads = this.readsOf.get(key);
    if (!reads) return;
    this.readsOf.delete(key);
    for (const id of reads.ids) takeFrom(this.readers, id, key);
    for (const kind of reads.kinds) takeFrom(this.kindReaders, kind, key);
    if (reads.whole) this.wholeReaders.delete(key);
  }
}

const keyOf = (at: number, id: string): string => `${at}\u0000${id}`;
const ruleOf = (key: string): number => Number(key.slice(0, key.indexOf("\u0000")));
const subjectOf = (key: string): string => key.slice(key.indexOf("\u0000") + 1);

function addTo(map: Map<string, Set<string>>, at: string, key: string): void {
  let set = map.get(at);
  if (!set) map.set(at, (set = new Set()));
  set.add(key);
}

function takeFrom(map: Map<string, Set<string>>, at: string, key: string): void {
  const set = map.get(at);
  if (!set) return;
  set.delete(key);
  if (set.size === 0) map.delete(at);
}
