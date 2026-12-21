import { judgedOnTouches } from "../graph/touched.js";
import { SERVED_GRAPHS } from "../seen.js";
import { offersTouches } from "../served-touches.js";
import { dayZoneFor, isoToday, localeFor } from "../days.js";
import { Graph } from "../graph/graph.js";
import { EMPTY_DIFF, type GraphDiff } from "../graph/diff.js";
import { writesOf } from "../graph/primitives.js";
import { evaluate, judgedWithNow } from "../invariants/engine.js";
import type { EvaluateOptions, InvariantContext, InvariantDefinition, Violation } from "../invariants/types.js";
import type { AnySchema, NodeOfSchema } from "../schema/schema.js";
import { type GraphFinding, validateGraph } from "../validate-graph.js";
import { type Tick, dayOf } from "../clock.js";
import { linkedReaderOf } from "../schema/linked.js";
import type { Store } from "../store.js";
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

  /** What every rule in force may read, the kinds at both ends of every relation from or to a kind among them included; `undefined` where any rule cannot say. */
  readByRules<S extends AnySchema>(this: Store<S>, invariants: readonly InvariantDefinition<S>[]): { readonly kinds: ReadonlySet<string>; readonly edges: ReadonlySet<string> } | undefined {
    const known = this.rulesRead;
    if (known && known[0].length === invariants.length && known[0].every((rule, at) => rule === invariants[at])) return known[1];
    let read: { kinds: Set<string>; edges: Set<string> } | undefined = { kinds: new Set(), edges: new Set() };
    for (const rule of invariants) {
      const one = rule.reads?.(this.schema);
      if (!one) {
        read = undefined;
        break;
      }
      for (const kind of one.kinds) read.kinds.add(kind);
      for (const edge of one.edges) read.edges.add(edge);
    }
    if (read) {
      for (const kind of this.schema.kinds as readonly string[]) {
        const edges = (this.schema.tryDefinition(kind as never) as { readonly edges?: Readonly<Record<string, { readonly to: readonly string[] | "*" }>> } | undefined)?.edges ?? {};
        for (const [name, edge] of Object.entries(edges)) {
          if (edge.to === "*") {
            read = undefined;
            break;
          }
          if (read.kinds.has(kind) || edge.to.some((to) => read!.kinds.has(to))) read.edges.add(name);
        }
        if (!read) break;
      }
    }
    // The rules in force changed: a run heard under others says nothing of these.
    this.passedOver = undefined;
    this.rulesRead = [invariants, read];
    return read;
  },

  /** A write its graph was heard to make: one no rule can read lengthens the run `violations` carries its judgment over, and any other ends it. */
  heardWrite<S extends AnySchema>(this: Store<S>, diff: GraphDiff<never>): void {
    const at = this.graph.revision;
    const read = this.invariants.length === 0 ? undefined : this.readByRules(this.allInvariants());
    const node = (one: { readonly kind: string }) => read!.kinds.has(one.kind);
    const reaches =
      !read ||
      (diff.addedNodes as readonly { readonly kind: string }[]).some(node) ||
      (diff.removedNodes as readonly { readonly kind: string }[]).some(node) ||
      (diff.changedNodes as readonly { readonly before: { readonly kind: string }; readonly after: { readonly kind: string } }[]).some((change) => node(change.before) || node(change.after)) ||
      diff.addedEdges.some((edge) => read.edges.has(edge.kind)) ||
      diff.removedEdges.some((edge) => read.edges.has(edge.kind));
    this.passOver(at - 1, at, reaches);
  },

  /**
   * The records an op wrote stamped with when and by whom (`touched.ts`): a
   * write the graph makes without a word, heard here as the store makes it,
   * so a stamp on a record no rule reads — the lease just renewed — does
   * not end the run either.
   */
  stamped<S extends AnySchema>(this: Store<S>, op: Parameters<Graph<S>["touch"]>[0]): void {
    const was = this.graph.revision;
    this.graph.touch(op);
    const now = this.graph.revision;
    if (now === was) return;
    const read = this.invariants.length === 0 ? undefined : this.readByRules(this.allInvariants());
    const kinds = [...op.primitives.flatMap(writesOf), ...(op.writes ?? [])].flatMap((id) => {
      const node = this.graph.getNode(id);
      return node ? [node.kind as string] : [];
    });
    this.passOver(was, now, !read || kinds.some((kind) => read.kinds.has(kind)));
  },

  violations<S extends AnySchema>(this: Store<S>, context?: InvariantContext, over: Graph<S> = this.graph): Violation[] {
    const invariants = this.allInvariants();
    /*
     * Kept only over its own graph, or one a seat is served, in its own
     * context; and never where a rule may read another app's records
     * through that graph's reader or the store's, whose answers arrive as
     * they are fetched, or the time of day.
     */
    const keeps = context === undefined && (over === this.graph || SERVED_GRAPHS.has(over)) && ![over, this.graph].some(linkedReaderOf) && !(this.timeOfDay ??= readsTheTimeOfDay(this.schema, this.invariants as never));
    // The quarter hour (9e5 ms), as well as the store's day: every zone's midnight falls on one, so whatever zone a rule reads today() in, the day it reads is the day it was judged on.
    // And the page's locale and zone, which a problem's words say its days in, and a store with no zone of its own reads today() in.
    const revision = over.revision;
    const state = `${this.today()}|${Math.floor(Date.now() / 9e5)}|${offersTouches(this)}|${localeFor()}|${dayZoneFor()}`;
    // And how a judgment is said (its lines, once loaded).
    const said = judgedWithNow();
    const kept = this.judgedKept.get(over);
    // Asked first: the rules in force changed since, and no run heard under the others is carried.
    const readable = over === this.graph && kept !== undefined && kept[4] !== revision && this.invariants.length > 0 && this.readByRules(invariants) !== undefined;
    const passed = this.passedOver;
    // Judged at this revision, or on its own graph before a run of writes no rule can read that ends at this one.
    const current = kept !== undefined && (kept[4] === revision || (readable && passed !== undefined && passed.to === revision && passed.from <= kept[4] && kept[4] <= revision));
    if (keeps && current && kept[0] === state && kept[1] === said && kept[2].length === invariants.length && kept[2].every((rule, at) => rule === invariants[at])) {
      if (kept[4] !== revision) this.judgedKept.set(over, [kept[0], kept[1], kept[2], kept[3], revision]);
      return [...kept[3]];
    }
    const all = evaluate(over, invariants, this.judging(context)).map((violation) => this.asking(violation));
    // A store whose seat is told none of a record's four (a page's, as its server said) reports no rule its judgment read them for: it was judged on blanks.
    const told = offersTouches(this) ? all : all.filter((violation) => !judgedOnTouches(violation));
    // A rule over a record whose long text has not arrived is pending, not broken (Graview HQ feature:f-page-keeps-its-copy).
    const judged = this.heldBack.any ? told.filter((violation) => !this.pendingOnText(violation, invariants)) : told;
    if (keeps) this.judgedKept.set(over, [state, said, invariants, judged, revision]);
    return keeps ? [...judged] : judged;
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
} satisfies Pick<Store<AnySchema>, "invariantEnabled" | "judging" | "tick" | "readByRules" | "heardWrite" | "stamped" | "violations" | "asking" | "requiredOf" | "findings">;
