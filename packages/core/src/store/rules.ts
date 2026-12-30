import { judgedOnTouches } from "../graph/touched.js";
import { judgedGraphOf, SERVED_GRAPHS } from "../seen.js";
import { offersTouches } from "../served-touches.js";
import { dayZoneFor, isoToday, localeFor } from "../days.js";
import { Graph } from "../graph/graph.js";
import { EMPTY_DIFF, type GraphDiff } from "../graph/diff.js";
import { evaluate, judgedWithNow } from "../invariants/engine.js";
import type { EvaluateOptions, InvariantContext, InvariantDefinition, Violation } from "../invariants/types.js";
import type { AnySchema, NodeOfSchema } from "../schema/schema.js";
import { type GraphFinding, validateGraph } from "../validate-graph.js";
import { type Tick, dayOf } from "../clock.js";
import { linkedReaderOf } from "../schema/linked.js";
import type { Checking, KeptRules, Store } from "../store.js";
import { KeptJudgment } from "../invariants/kept.js";
import { readsTheTimeOfDay } from "./common.js";

/*
 * RULES AND WHAT BREAKS THEM: the invariants judged over the graph
 * (`violations`), kept while nothing they read moved, the day turning
 * (`tick`), and what no longer fits the declaration (`findings`). Each
 * is a `Store` method, moved here whole, its `this` the store.
 */

export const RULES_METHODS = {
  /**
   * An invariant is off when its module is, and also when it is scoped to a
   * kind whose module is — a rule about vehicles has nothing to judge in a
   * workspace without them, and evaluating it anyway would resurrect the
   * kind through its violations.
   */
  invariantEnabled<S extends AnySchema>(this: Store<S>, invariant: InvariantDefinition<S>): boolean {
    if (this.modules.disabledInvariants.has(invariant.name)) return false;
    if (invariant.scope !== "graph") {
      const kind = (invariant.scope as { kind: string }).kind;
      if (this.modules.disabledKinds.has(kind)) return false;
    }
    return true;
  },

  /** What every judgment is handed: the store's options, a call's context, and the day it judges on. */
  judging<S extends AnySchema>(this: Store<S>, context?: InvariantContext): EvaluateOptions<S> {
    const today = this.today();
    // A rule that walks a link to another app reads it as the viewer this graph is read for (FR-171), unless the call hands its own reader.
    const linked = linkedReaderOf(this.graph);
    const given = context ?? this.invariantOptions.context;
    const linking = linked && !(given && "linked" in given) ? { ...given, linked } : context;
    // A rule written as a function reads the day from its context too, as `openStore` handed it (W-186): the app's, where the store knows its zone and the call hands no context of its own.
    const base = linking ?? given;
    const judged = this.timeZone && today !== undefined && context === undefined && !(base && "today" in base) ? { ...base, today } : linking;
    return { ...this.invariantOptions, ...(judged === undefined ? {} : { context: judged }), ...(today === undefined ? {} : { today }), ...(this.appTimeZone && this.invariantOptions.timeZone === undefined ? { timeZone: this.appTimeZone } : {}) };
  },

  tick<S extends AnySchema>(this: Store<S>, now: Date | string | number = new Date()): Tick {
    const pinned = this.pinned();
    if (pinned !== undefined) return { day: pinned, was: pinned, appeared: [], cleared: [] };
    const day = dayOf(now, this.dayTimeZone);
    const on = isoToday(this.dayTimeZone);
    // What stood is judged on the day the store was last ticked to, even when the clock has just left it: the turn at midnight says what it moved.
    if (this.ticked) this.ticked = { day: this.ticked.day, on };
    const was = this.today();
    const before = this.violations();
    this.ticked = { day, on };
    const moved = this.moved(before, this.violations());
    if (day !== was) this.told += 1;
    if (day !== was && !this.rehearsing && this.quiet === 0) for (const listener of this.listeners) listener(EMPTY_DIFF as GraphDiff<NodeOfSchema<S>>, []);
    return { day, ...(was === undefined ? {} : { was }), appeared: moved.introduces, cleared: moved.resolves };
  },

  /** The records an op wrote stamped with when and by whom (`touched.ts`). */
  stamped<S extends AnySchema>(this: Store<S>, op: Parameters<Graph<S>["touch"]>[0]): void {
    this.graph.touch(op);
  },

  violations<S extends AnySchema>(this: Store<S>, context?: InvariantContext, asked: Graph<S> = this.graph): Violation[] {
    // An open view's graph reading this store as it is: judged as the store's own.
    const over = judgedGraphOf(this, asked);
    const invariants = this.allInvariants();
    /*
     * Kept only over its own graph, or one a seat is served, in its own
     * context; and never where a rule may read another app's records
     * through that graph's reader or the store's, whose answers arrive as
     * they are fetched, or the time of day.
     */
    const keeps = context === undefined && (over === this.graph || SERVED_GRAPHS.has(over)) && ![over, this.graph].some(linkedReaderOf) && !(this.timeOfDay ??= readsTheTimeOfDay(this.schema, this.invariants as never));
    // The day each rule reads today() on (`rulesDay`), never the clock itself: the judgment is kept until one of those days turns (Graview HQ feature:f-rule-cache-clock-boundary).
    // And the page's locale and zone, which a problem's words say its days in, and a store with no zone of its own reads today() in.
    const state = `${this.rulesDay(invariants)}|${offersTouches(this)}|${localeFor()}|${dayZoneFor()}`;
    // And how a judgment is said (its lines, once loaded).
    const said = judgedWithNow();
    // Its own graph: each rule's judgment of each record kept with what it read, and a change judged where it reached (Graview HQ feature:f-live-write-costs-what-it-touches).
    if (keeps && over === this.graph && this.judgesWhereReached()) return [...this.keptRules(state, said, invariants).answer()];
    // Judged whole over its own graph from here (another app's records read, the time of day, a host's records held): nothing kept is carried past it.
    if (context === undefined && over === this.graph && this.kept) (this.kept.watch.stop(), (this.kept = undefined));
    const revision = over.revision;
    const kept = this.judgedKept.get(over);
    const current = kept !== undefined && kept[4] === revision;
    if (keeps && current && kept[0] === state && kept[1] === said && kept[2].length === invariants.length && kept[2].every((rule, at) => rule === invariants[at])) return [...kept[3]];
    const judged = this.asAnswered(evaluate(over, invariants, this.judging(context)), invariants);
    if (keeps) this.judgedKept.set(over, [state, said, invariants, judged, revision]);
    return keeps ? [...judged] : judged;
  },

  /**
   * THE DAY THE RULES READ today() ON, as a judgment is kept for it: the
   * store's own day where it has one (pinned, ticked, or the date in its
   * zone), which every rule is handed; else the date in the zone the rules
   * are judged in, and the date each rule written in the rule language
   * reads for itself (`shape.today`, its document's zone). It moves only
   * when one of those days turns, so a judgment is not made whole again
   * every quarter hour (Graview HQ feature:f-rule-cache-clock-boundary);
   * while an act runs on a port's working set, it is the day the act began
   * on (`holdRulesDay`).
   */
  rulesDay<S extends AnySchema>(this: Store<S>, invariants: readonly InvariantDefinition<S>[]): string {
    if (this.heldRulesDay !== undefined) return this.heldRulesDay.days;
    const today = this.today();
    if (today !== undefined) return today;
    const clocks = new Set<() => string>();
    for (const rule of invariants) if (rule.shape?.today) clocks.add(rule.shape.today);
    const days = new Set([isoToday(this.invariantOptions.timeZone)]);
    for (const read of clocks) days.add(read());
    return [...days].join(",");
  },

  /**
   * Holds the day its rules are judged on to the day it is now, for as long
   * as the store lives: an act run on a port's working set is judged on one
   * day. Where the store has a day of its own, every rule is handed that
   * day; where it has none, each rule written in the rule language still
   * reads the clock for itself, and only what is kept is held.
   */
  holdRulesDay<S extends AnySchema>(this: Store<S>, day?: NonNullable<Store<S>["heldRulesDay"]>, at: number = Date.now()): NonNullable<Store<S>["heldRulesDay"]> {
    this.heldRulesDay = undefined;
    // A day held already (an act's earlier run) is held again as it was: its rules' day, and the instant an act's own day is read at.
    const today = this.today();
    const held = day ?? { days: today ?? this.rulesDay(this.allInvariants()), today, at };
    this.heldRulesDay = held;
    return held;
  },

  /**
   * ONE ACT READS ONE INSTANT, WHEREVER IT RUNS (Graview HQ
   * feature:f-held-day-everywhere): `run` with a day held at `at` (else
   * the clock as it begins), so its `$today`, `$now`, `now()` and the
   * values of every kind that follows what it changed are read once,
   * however long it takes, and its rules are judged on the one day the
   * store held as it began (its own day, never `at`'s). A day held already
   * (an act on a port's working set, a gesture this one is part of, one a
   * listener makes as it hears it) is the one read, and stays held after.
   */
  heldOver<S extends AnySchema, T>(this: Store<S>, at: number | undefined, run: () => T): T {
    if (this.heldRulesDay !== undefined) return run();
    this.holdRulesDay(undefined, at !== undefined && Number.isFinite(at) ? at : Date.now());
    try {
      return run();
    } finally {
      this.heldRulesDay = undefined;
    }
  },

  /** What `evaluate` said, as a store answers it: each repair saying what it still asks for, and what the seat is not told of or has not arrived taken out. */
  asAnswered<S extends AnySchema>(this: Store<S>, all: readonly Violation[], invariants: readonly InvariantDefinition<S>[]): Violation[] {
    const asked = all.map((violation) => this.asking(violation));
    // A store whose seat is told none of a record's four (a page's, as its server said) reports no rule its judgment read them for: it was judged on blanks.
    const told = offersTouches(this) ? asked : asked.filter((violation) => !judgedOnTouches(violation));
    // A rule over a record whose long text has not arrived is pending, not broken (Graview HQ feature:f-page-keeps-its-copy).
    return this.heldBack.any ? told.filter((violation) => !this.pendingOnText(violation, invariants)) : told;
  },

  /** Whether its own graph's judgment is kept record by record: not while it holds a host's records, or long text not here yet, whose arrivals are not writes. */
  judgesWhereReached<S extends AnySchema>(this: Store<S>): boolean {
    return this.graph.heldFromHost === undefined && !this.heldBack.any;
  },

  /**
   * THE JUDGMENT KEPT OVER ITS OWN GRAPH (`KeptJudgment`), brought up to
   * date: made whole when the rules in force, the day or how a judgment is
   * said moved, and otherwise judged again where the writes since reached —
   * up to the fan-out limit, the rest marked stale (`checking`).
   */
  keptRules<S extends AnySchema>(this: Store<S>, state: string, said: unknown, invariants: readonly InvariantDefinition<S>[]): KeptRules<S> {
    const held = this.kept;
    if (held && held.state === state && held.said === said && held.invariants.length === invariants.length && held.invariants.every((rule, at) => rule === invariants[at])) {
      try {
        held.judgment.rejudge(held.watch.take(), this.fanOut);
        // What is still being checked is judged on read too, a fan-out limit's worth each time, so every host's store comes to the end of it.
        if (held.judgment.stale.size > 0) held.judgment.sweep(this.fanOut);
      } catch (error) {
        // A judgment that threw part way is not kept half made: the next read judges whole.
        held.watch.stop();
        this.kept = undefined;
        throw error;
      }
      return held;
    }
    held?.watch.stop();
    const watch = this.graph.watchWrites();
    const judgment = new KeptJudgment(this.graph, invariants, this.judging());
    let from: readonly Violation[] | undefined;
    let answer: Violation[] = [];
    const made: KeptRules<S> = {
      state,
      said,
      invariants,
      judgment,
      watch,
      answer: () => {
        const now = judgment.violations();
        if (now !== from) (from = now), (answer = this.asAnswered(now, invariants));
        return answer;
      },
    };
    this.kept = made;
    return made;
  },

  /** The judgment kept over its own graph, up to date, where `violations(context)` answers from it; undefined where it judges whole. */
  keptFor<S extends AnySchema>(this: Store<S>, context?: InvariantContext): KeptRules<S> | undefined {
    if (context !== undefined) return undefined;
    this.violations();
    return this.kept;
  },

  /** How many judgments a change reached past the fan-out limit and are not judged yet, said in words; undefined when none is. */
  checking<S extends AnySchema>(this: Store<S>): Checking | undefined {
    return this.checkingWith(0);
  },

  /** What an act's answer says of what is still being checked: nothing when nothing is. */
  stillChecking<S extends AnySchema>(this: Store<S>): { readonly checking?: Checking } {
    const checking = this.checking();
    return checking ? { checking } : {};
  },

  /** `checking`, with `more` judgments a rehearsal reached past the limit and left as they were. */
  checkingWith<S extends AnySchema>(this: Store<S>, more: number): Checking | undefined {
    const stale = (this.kept?.judgment.stale.size ?? 0) + more;
    if (stale === 0) return undefined;
    return {
      judgments: stale,
      said: `Still checking ${stale.toLocaleString("en-US")} of this app's rules over records a change reached; until then, what they say is what they said before it.`,
    };
  },

  /**
   * THE SWEEP: up to `limit` of the judgments still to check (`checking`)
   * made now — those about `ids` alone, when given (a record about to be
   * read is judged first). Answers how many are still to check. A sweep
   * that moved what the rules say is told to whoever listens, as the day
   * turning is.
   */
  sweep<S extends AnySchema>(this: Store<S>, limit: number = this.fanOut, ids?: readonly string[]): number {
    const held = this.kept;
    if (!held || held.judgment.stale.size === 0) return 0;
    const before = held.judgment.violations();
    const left = held.judgment.sweep(limit, ids ? new Set(ids) : undefined);
    if (held.judgment.violations() !== before && !this.rehearsing && this.quiet === 0) {
      this.told += 1;
      for (const listener of this.listeners) listener(EMPTY_DIFF as GraphDiff<NodeOfSchema<S>>, []);
    }
    return left;
  },

  asking<S extends AnySchema>(this: Store<S>, violation: Violation): Violation {
    if (!violation.repairs.some((repair) => repair.missing === undefined)) return violation;
    let changed = false;
    const repairs = violation.repairs.map((repair) => {
      if (repair.missing !== undefined) return repair;
      const missing = this.requiredOf(repair.mutation).filter((name) => repair.args?.[name] === undefined);
      if (missing.length === 0) return repair;
      changed = true;
      return { ...repair, missing };
    });
    return changed ? { ...violation, repairs } : violation;
  },

  requiredOf<S extends AnySchema>(this: Store<S>, name: string): readonly string[] {
    const known = this.required.get(name);
    if (known) return known;
    const shape = (this.mutations.get(name)?.input as { shape?: Record<string, { safeParse?(value: unknown): { success: boolean } }> } | undefined)?.shape ?? {};
    const required = Object.entries(shape)
      .filter(([, field]) => typeof field?.safeParse === "function" && !field.safeParse(undefined).success)
      .map(([key]) => key);
    this.required.set(name, required);
    return required;
  },

  findings<S extends AnySchema>(this: Store<S>): GraphFinding[] {
    return validateGraph({ schema: this.schema, invariants: this.allInvariants() }, this.graph.snapshot(), {
      invariantOptions: this.invariantOptions,
      // A record its host served without a field the seat's sight kept fits as it came.
      ...this.servedLacking(),
    });
  },
} satisfies Pick<Store<AnySchema>, "invariantEnabled" | "judging" | "tick" | "stamped" | "violations" | "asAnswered" | "judgesWhereReached" | "keptRules" | "rulesDay" | "holdRulesDay" | "heldOver" | "keptFor" | "checking" | "checkingWith" | "stillChecking" | "sweep" | "asking" | "requiredOf" | "findings">;
