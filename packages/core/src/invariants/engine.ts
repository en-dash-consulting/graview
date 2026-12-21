import type { Graph } from "../graph/graph.js";
import { isCurrent } from "../schema/define-node.js";
import { daysAsRead } from "../days.js";
import type { AnySchema, KindOfSchema, NodeOfKind, NodeOfSchema } from "../schema/schema.js";
import type {
  EvaluateOptions,
  InvariantContext,
  InvariantDefinition,
  InvariantEvalArgs,
  Violation,
} from "./types.js";

export class UnregisteredInvariantError extends Error {
  constructor(
    readonly invariant: string,
    readonly nodeId: string,
  ) {
    super(
      `No invariant registered under "${invariant}" (required by node "${nodeId}")`,
    );
    this.name = "UnregisteredInvariantError";
  }
}

export function defineInvariant<
  S extends AnySchema,
  K extends KindOfSchema<S>,
>(
  name: string,
  spec: {
    readonly scope: { readonly kind: K; readonly match?: (node: NodeOfKind<S, K>) => boolean };
    readonly label?: string;
    readonly description?: string;
    readonly repairs?: readonly string[];
    readonly judgesPast?: boolean;
    /** The rule reads the day — see `InvariantDefinition.readsTheClock`. */
    readonly readsTheClock?: boolean;
    readonly evaluate: (args: InvariantEvalArgs<S, NodeOfKind<S, K>>) => Violation[];
  },
): InvariantDefinition<S>;
export function defineInvariant<S extends AnySchema>(
  name: string,
  spec: {
    readonly scope: "graph";
    readonly label?: string;
    readonly description?: string;
    readonly repairs?: readonly string[];
    readonly judgesPast?: boolean;
    /** The rule reads the day — see `InvariantDefinition.readsTheClock`. */
    readonly readsTheClock?: boolean;
    readonly evaluate: (args: InvariantEvalArgs<S, undefined>) => Violation[];
  },
): InvariantDefinition<S>;
export function defineInvariant<S extends AnySchema>(
  name: string,
  spec: {
    readonly scope: unknown;
    readonly label?: string;
    readonly description?: string;
    readonly repairs?: readonly string[];
    readonly judgesPast?: boolean;
    /** The rule reads the day — see `InvariantDefinition.readsTheClock`. */
    readonly readsTheClock?: boolean;
    readonly evaluate: (args: never) => Violation[];
  },
): InvariantDefinition<S> {
  return { ...spec, name } as InvariantDefinition<S>;
}

/**
 * A rule that would read more of the graph than it is allowed to. The rule
 * language throws it when an expression exceeds its budget; any rule may.
 * `evaluate` turns it into a violation with status `over-budget`.
 */
export class RuleBudgetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RuleBudgetError";
  }
}

/**
 * A RULE THAT CANNOT ANSWER IS A FINDING, NOT A CRASH. One rule reading a
 * field a record does not have used to take every other rule's standing
 * down with it; now it says it could not be judged, about the subject it
 * was asked of, and the rest still run.
 */
function judged<S extends AnySchema>(
  invariant: InvariantDefinition<S>,
  run: () => Violation[],
  subjectId: string | undefined,
): Violation[] {
  try {
    return run().map((violation) => (violation.status ? violation : { ...violation, status: "violated" as const }));
  } catch (error) {
    const over = error instanceof RuleBudgetError;
    const reason = error instanceof Error ? error.message : String(error);
    const label = invariant.label ?? invariant.name.replace(/-/g, " ");
    return [
      {
        invariant: invariant.name,
        status: over ? "over-budget" : "could-not-judge",
        ...(subjectId !== undefined ? { subjectId } : {}),
        label,
        message: `${label} could not be judged: ${reason}`,
        nodeIds: subjectId !== undefined ? [subjectId] : [],
        repairs: [],
      },
    ];
  }
}

/**
 * Pure evaluation: same graph, context and `today` in, same violations out.
 * The one clock read is the lifecycle horizon's date fallback when no
 * `options.today` is pinned — pin it and the whole tier runs headlessly in CI.
 */
export function evaluate<S extends AnySchema>(
  graph: Graph<S>,
  invariants: readonly InvariantDefinition<S>[],
  options: EvaluateOptions<S> = {},
): Violation[] {
  const context: InvariantContext = options.context ?? {};
  const day = { ...(options.today === undefined ? {} : { today: options.today }), ...(options.timeZone === undefined ? {} : { timeZone: options.timeZone }) };
  const onUnregistered = options.onUnregistered ?? "skip";
  const registered = new Set(invariants.map((i) => i.name));
  const violations: Violation[] = [];

  for (const invariant of invariants) {
    if (invariant.scope !== "graph") continue;
    violations.push(...judged(invariant, () => invariant.evaluate({ graph, subject: undefined as never, context, ...day }), undefined));
  }

  const scoped = invariants.filter((i) => i.scope !== "graph");
  const byKind = new Map<string, InvariantDefinition<S>[]>();
  for (const invariant of scoped) {
    const kind = (invariant.scope as { kind: string }).kind;
    const list = byKind.get(kind);
    if (list) list.push(invariant);
    else byKind.set(kind, [invariant]);
  }

  for (const node of graph.allNodes()) {
    const definition = graph.schema.tryDefinition(node.kind);
    const required = definition?.requiresInvariant?.(node) ?? null;

    if (options.subjectFilter && !options.subjectFilter(node, context)) continue;

    if (required !== null && !registered.has(required)) {
      if (onUnregistered === "throw") {
        throw new UnregisteredInvariantError(required, node.id);
      }
      continue;
    }

    /*
     * The horizon applies to judgment, not just display: a retired subject
     * is only examined by invariants that opted into the past. Graph-scoped
     * invariants read whatever they read — they have no subject to retire.
     */
    const retired = !isCurrent(definition, node, options.today, options.timeZone);

    for (const invariant of byKind.get(node.kind) ?? []) {
      if (retired && invariant.judgesPast !== true) continue;
      const match = (invariant.scope as { match?: (n: NodeOfSchema<S>) => boolean }).match;
      if (match && !match(node)) continue;
      violations.push(...judged(invariant, () => invariant.evaluate({ graph, subject: node as never, context, ...day }), node.id));
    }
  }

  /*
   * IDENTICAL claims collapse to one. Two rule nodes carrying the same spec
   * each evaluate honestly, and every surface downstream — the standing
   * count, the board, the inspector — would repeat the same sentence twice
   * for what a reader rightly regards as one problem. Distinct facts always
   * differ in message or in the nodes they implicate, so this only removes
   * true twins.
   */
  const seen = new Set<string>();
  const said = violations
    .filter((violation) => {
      const key = twinKey(violation);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    /*
     * A RULE'S SENTENCE SAYS A DAY AS A PERSON READS IT. A rule written in
     * code says what it likes, and "was due 2026-08-28" reached the bar, the
     * problems and the seat while the task's own card said "28 Aug 2026".
     * Every message is a sentence for a person, so every day in it is said
     * the way the glance says it (`daysAsRead`).
     */
    .map((violation) => {
      const said = daysAsRead(violation.message);
      return said === violation.message ? violation : { ...violation, message: said };
    });
  return lined ? lined(graph as never, invariants as never, said, options.today) : said;
}

/**
 * ONE RULE OVER ONE RECORD (or over the graph, `subject` undefined), as
 * `evaluate` judges it there: `raw`, what the rule said, which `evaluate`
 * tells twins apart by; `said`, the same with its days said as read and its
 * line, as `evaluate` answers it. `undefined` when `evaluate` would not ask
 * the rule of the record at all (filtered out, retired, not matched). What
 * a store judges again where a change reached (`KeptJudgment`).
 * @internal
 */
export function judgeOne<S extends AnySchema>(
  graph: Graph<S>,
  invariant: InvariantDefinition<S>,
  subject: NodeOfSchema<S> | undefined,
  options: EvaluateOptions<S>,
  /** Every rule in force, as `evaluate` is handed them: the names a record may require, and the rule its line is said by. */
  all: { readonly invariants: readonly InvariantDefinition<S>[]; readonly registered: ReadonlySet<string> },
): { readonly raw: Violation[]; readonly said: Violation[] } | undefined {
  const context: InvariantContext = options.context ?? {};
  const day = { ...(options.today === undefined ? {} : { today: options.today }), ...(options.timeZone === undefined ? {} : { timeZone: options.timeZone }) };
  if (subject !== undefined) {
    if (options.subjectFilter && !options.subjectFilter(subject, context)) return undefined;
    const definition = graph.schema.tryDefinition(subject.kind);
    const required = definition?.requiresInvariant?.(subject) ?? null;
    if (required !== null && !all.registered.has(required)) {
      if ((options.onUnregistered ?? "skip") === "throw") throw new UnregisteredInvariantError(required, subject.id);
      return undefined;
    }
    if (!isCurrent(definition, subject, options.today, options.timeZone) && invariant.judgesPast !== true) return undefined;
    const match = (invariant.scope as { match?: (n: NodeOfSchema<S>) => boolean }).match;
    if (match && !match(subject)) return undefined;
  }
  const raw = judged(invariant, () => invariant.evaluate({ graph, subject: subject as never, context, ...day }), subject?.id);
  if (raw.length === 0) return { raw, said: raw };
  const read = raw.map((violation) => {
    const said = daysAsRead(violation.message);
    return said === violation.message ? violation : { ...violation, message: said };
  });
  return { raw, said: lined ? lined(graph as never, all.invariants as never, read, options.today) : read };
}

/** What `evaluate` tells two identical claims apart by: the second is the first again. @internal */
export function twinKey(violation: Violation): string {
  return `${violation.message}|${[...violation.nodeIds].sort().join(",")}`;
}

/*
 * A BROKEN RULE SAYS WHAT IT FOUND, once the words are here (FR-159). The
 * line — the record's values, the comparison turned the way it stands — is
 * worked out by `@graview/core/lines`, which a page fetches when it first
 * draws a problem and a server loads with `@graview/ship` or a seat's
 * tools. Loading it hands the engine `withLines`, and from then on every
 * judgment carries each line, and a rule that wrote no sentence of its own
 * says its values in its `message` too. The engine carries none of the
 * words itself, so a page that judges before it draws a problem pays nothing.
 */
type Lined = (graph: Graph<AnySchema>, invariants: readonly InvariantDefinition<AnySchema>[], violations: Violation[], today?: string) => Violation[];
let lined: Lined | undefined;

/** Hands the engine what works out a broken rule's line: `@graview/core/lines` does, as it loads. */
export function judgedWith(say: Lined | undefined): void {
  lined = say;
}

/** How every judgment is said now (`judgedWith`): a store keeping what it judged keeps it only while this stands. */
export function judgedWithNow(): unknown {
  return lined;
}

/** Violations that implicate any of the given node ids. */
export function violationsTouching(
  violations: readonly Violation[],
  nodeIds: readonly string[],
): Violation[] {
  const wanted = new Set(nodeIds);
  return violations.filter(
    (v) => v.nodeIds.some((id) => wanted.has(id)) || (v.subjectId !== undefined && wanted.has(v.subjectId)),
  );
}
