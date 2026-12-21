import type { GraphReader } from "../graph/types.js";
import type { AnySchema, KindOfSchema, NodeOfKind, NodeOfSchema } from "../schema/schema.js";
import type { RuleLine } from "./line.js";
import type { Expr } from "../document/expr/parse.js";
import type { CoverPlan, CoverSpec } from "../document/covers.js";
import type { KindShape } from "../document/expr/evaluate.js";
import type { TemplatePart } from "../document/template.js";

/** A field's declared format and unit: money in dollars, a fraction said as a percent. */
export interface FieldFormat {
  readonly format?: string;
  readonly unit?: string;
}

/** What a rule written in the rule language is said from (`InvariantDefinition.shape`). */
export interface RuleShapeSource {
  /** The kind it judges, or `"graph"`. */
  readonly over: string;
  /** What must hold, parsed; absent on a coverage rule, whose `covers` says its walk. */
  readonly require?: Expr | undefined;
  /** A coverage rule's walk (Roadmap f-rule-covers-every): each record of `over` reaches every record of a kind through its links. */
  readonly covers?: CoverPlan | undefined;
  readonly when?: Expr | undefined;
  /** The rule's own sentence, parsed: the formats it gives its names (`{margin|percent}`) are its values' formats too. */
  readonly says?: readonly TemplatePart[] | undefined;
  /** The document's kinds, where the rule is a document's: each field's declared format and unit. */
  readonly declared?: Readonly<Record<string, { readonly fields?: Readonly<Record<string, FieldFormat & { readonly type?: string }>> }>>;
  /** The app's currency, locale and time zone. */
  readonly money?: { readonly currency?: string; readonly locale?: string; readonly timeZone?: string };
  /** What each kind holds, as the rule is judged with; read from the schema when absent. */
  readonly kinds?: ReadonlyMap<string, KindShape>;
  /** The day the rule is judged on. */
  readonly today?: () => string;
}

/**
 * A mutation that would resolve a violation. This field is the seam between
 * the invariant engine and derived affordances: it is why selecting an
 * out-of-balance set of duties can surface "rebalance" without anyone
 * writing a rule to produce that suggestion.
 */
export interface Repair {
  readonly mutation: string;
  /** Arguments already determined by the violation. */
  readonly args?: Readonly<Record<string, unknown>>;
  /** Arguments the caller still has to choose. */
  readonly missing?: readonly string[];
  readonly label: string;
}

/**
 * What a violation says about the rule that produced it. `violated` is a
 * judgment: the rule ran and the graph breaks it. The other two say the
 * rule could not answer — it threw, or it would have read more than its
 * budget — so a host counts them apart rather than matching the message.
 */
export type ViolationStatus = "violated" | "could-not-judge" | "over-budget";

export interface Violation {
  readonly invariant: string;
  /** Set by `evaluate`; a rule's own violations may leave it out and read as `violated`. */
  readonly status?: ViolationStatus;
  /** The node whose declaration produced the check, when there is one. */
  readonly subjectId?: string;
  readonly label: string;
  readonly message: string;
  /** Ids of the nodes that cause the violation, for cross-plane highlighting. */
  readonly nodeIds: readonly string[];
  readonly repairs: readonly Repair[];
  /**
   * The rule's shape with the record's own values, where the rule is
   * written in the rule language: "margin 44% < target margin 50%". Set
   * by the engine once `@graview/core/lines` is loaded (FR-159) — a page
   * fetches it when it first draws a problem, `@graview/ship`'s store
   * handler and a seat's tools load it — and a rule that wrote no sentence
   * of its own then says the same values in `message`. A page that judges
   * before it draws a problem carries none of the words; `withLines` adds
   * the line to violations judged before, and `problemWords` says it.
   */
  readonly line?: RuleLine;
}

/** Free-form evaluation context an app threads through (e.g. a week start). */
export type InvariantContext = Readonly<Record<string, unknown>>;

export interface InvariantScope<S extends AnySchema, K extends KindOfSchema<S>> {
  readonly kind: K;
  /** Narrows which nodes of the kind this invariant judges. */
  readonly match?: (node: NodeOfKind<S, K>) => boolean;
}

export interface InvariantEvalArgs<S extends AnySchema, Subject> {
  readonly graph: GraphReader<NodeOfSchema<S>>;
  readonly subject: Subject;
  readonly context: InvariantContext;
  /**
   * The day the store judges on (YYYY-MM-DD), when it has one — pinned, or
   * the day a host last ticked it to (`Store.tick`, FR-176). A rule that
   * reads the clock reads this first; absent, the clock as it is.
   */
  readonly today?: string;
  /** The app's time zone, when the store knows it (`StoreOptions.timeZone`): the clock a rule reads `date()` and a moment against a day on. */
  readonly timeZone?: string;
}

export interface InvariantDefinition<S extends AnySchema = AnySchema> {
  readonly name: string;
  /**
   * The judgment in the rule language, when the rule was written in it
   * (`expressionRule`) rather than as a function — so the studio can show
   * it, edit it and write it back instead of a stub (FR-07).
   */
  readonly judgment?: { readonly require?: string; readonly covers?: CoverSpec; readonly when?: string; readonly says?: string };
  /**
   * What the rule's line is said from, on a rule written in the rule
   * language: its parsed judgment and how its values are written. Data, so
   * a page that judges carries no renderer: `@graview/core/lines` reads it
   * — "margin ≥ target margin, when price > $0". A rule that is a function
   * has only its `label` to show.
   */
  readonly shape?: RuleShapeSource;
  readonly label?: string;
  readonly description?: string;
  readonly scope: { readonly kind: string; readonly match?: (node: never) => boolean } | "graph";
  /**
   * Mutation names this invariant may name as repairs. Declared statically so
   * `graview check` can catch a repair that points at a mutation nobody
   * registered, instead of discovering it when a violation fires.
   */
  readonly repairs?: readonly string[];
  /**
   * Judge retired subjects too. By default a scoped invariant sees only the
   * HORIZON — nodes current under their kind's lifecycle — because a rule
   * about last term's agreement is noise, not a violation. An invariant that
   * genuinely audits history says so here, explicitly.
   */
  readonly judgesPast?: boolean;
  /**
   * The rule reads the clock — "overdue", "this week" — so the day turning
   * may break or mend it with nothing changed, and a store judges it again
   * when a host ticks it (`Store.tick`, FR-176). A rule written in the rule
   * language is read for it; a rule that is a function says so here, and
   * reads the day from its `today`.
   */
  readonly readsTheClock?: boolean;
  /**
   * The kinds and relations its judgment may read, worked out from a rule
   * written in the rule language (`ruleReach`): a change to none of them
   * leaves what it says as it was, and a store need not judge it again
   * (HQ feature:f-hq-feels-laggy). Absent, or answering `undefined`, any
   * change may move it.
   */
  readonly reads?: (schema: AnySchema) => { readonly kinds: ReadonlySet<string>; readonly edges: ReadonlySet<string> } | undefined;
  evaluate(args: InvariantEvalArgs<S, never>): Violation[];
}

export interface EvaluateOptions<S extends AnySchema = AnySchema> {
  readonly context?: InvariantContext;
  /** What to do when a node requires an invariant nobody registered. */
  readonly onUnregistered?: "skip" | "throw";
  /**
   * Pins "today" (YYYY-MM-DD): for the lifecycle horizon, and for every rule
   * that reads the clock (handed to each as its `today`). Without it each
   * reads the real clock — pass this wherever determinism matters (tests,
   * replays); a store passes the day it was last ticked to (FR-176).
   */
  readonly today?: string;
  /** The app's time zone, handed to each rule as its `timeZone` (a store passes its own). */
  readonly timeZone?: string;
  /** Filters subject nodes before evaluation, e.g. by effectivity window. */
  readonly subjectFilter?: (
    node: NodeOfSchema<S>,
    context: InvariantContext,
  ) => boolean;
}
