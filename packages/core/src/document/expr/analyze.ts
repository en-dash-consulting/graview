import { FUNCTIONS } from "./evaluate.js";
import type { Expr } from "./parse.js";
import { dollarOf } from "./subject.js";

export interface ExprShape {
  /** Bare names read from the subject (or from bindings). */
  readonly names: ReadonlySet<string>;
  readonly functions: ReadonlySet<string>;
  readonly unknownFunctions: readonly string[];
  /** Kinds swept with all('kind') — quadratic inside a per-subject rule. */
  readonly sweeps: readonly string[];
  /** Edge kinds walked with out()/in(). */
  readonly edges: readonly string[];
  /**
   * Relations walked on from a record of another app (`in(person, 'owner')`
   * where `person` links one, HQ feature:f-linked-records-in-views): the far
   * app's own, which this declaration cannot judge, so never in `edges`.
   * Only where the analysis was told which names link another app.
   */
  readonly farEdges: readonly string[];
}

/** What an analysis is told of the declaration: which names are relations to another app. */
export interface AnalyzeOptions {
  /** Whether a name is a relation to another app: read bare, of the record judged; after a dot, of any kind. */
  readonly linked?: (name: string, bare: boolean) => boolean;
}

/**
 * The argument of a function that is read once PER MEMBER of the set before
 * it, with that member as its subject: every(S, cond), some(S, cond),
 * sum/min/max(S, expr) and sort(S, key, …). Its bare names are the
 * members', not the subject's.
 */
export function perMember(e: Extract<Expr, { t: "call" }>, i: number): boolean {
  return i === 1 && ["every", "some", "sum", "min", "max", "sort"].includes(e.fn);
}

/** What an expression touches, without running it — for `graview check`-style findings. */
export function analyzeExpr(expr: Expr, options: AnalyzeOptions = {}): ExprShape {
  const names = new Set<string>();
  const functions = new Set<string>();
  const sweeps: string[] = [];
  const edges: string[] = [];
  const farEdges: string[] = [];
  /* Whether a set an expression walks from is records of another app: a link to one, a walk on from one, or a set made of them. */
  const far = (e: Expr | undefined, inWhere: boolean): boolean => {
    if (!options.linked || !e) return false;
    switch (e.t) {
      case "ident":
        // Inside a where, a bare name is the member's, of whichever kind it is.
        return options.linked(e.name, !inWhere);
      case "member":
        return options.linked(e.name, false);
      case "where":
        return far(e.set, inWhere);
      case "binary":
        return (e.op === "|" || e.op === "&" || e.op === "-") && (far(e.left, inWhere) || far(e.right, inWhere));
      case "call":
        return (e.fn === "out" || e.fn === "in") && e.args.length === 2 && far(e.args[0], inWhere);
      default:
        return false;
    }
  };
  const known = new Set<string>(FUNCTIONS);
  const visit = (e: Expr, inWhere: boolean): void => {
    switch (e.t) {
      case "lit":
        return;
      case "ident":
        // `$subject` is the record itself and `$arg` the call's arguments, not names read from the record.
        if (!inWhere && dollarOf(e) === undefined) names.add(e.name);
        return;
      case "list":
        e.items.forEach((x) => visit(x, inWhere));
        return;
      case "member": {
        // `$subject.status` reads the subject's own status, inside a `where` too; `$arg.status` reads no record.
        const dollar = dollarOf(e.object);
        if (dollar === "subject") names.add(e.name);
        else if (dollar === undefined) visit(e.object, inWhere);
        return;
      }
      case "unary":
        visit(e.operand, inWhere);
        return;
      case "binary":
        visit(e.left, inWhere);
        visit(e.right, inWhere);
        return;
      case "where":
        visit(e.set, inWhere);
        visit(e.filter, true);
        return;
      case "call": {
        functions.add(e.fn);
        // A walk names its relation first, or second after the set it walks from (FR-101).
        const first = (e.fn === "out" || e.fn === "in") && e.args.length === 2 ? e.args[1] : e.args[0];
        const literal = first?.t === "lit" && typeof first.value === "string" ? first.value : undefined;
        if (e.fn === "all" && literal) sweeps.push(literal);
        if ((e.fn === "out" || e.fn === "in") && literal) (e.args.length === 2 && far(e.args[0], inWhere || perMember(e, 0)) ? farEdges : edges).push(literal);
        e.args.forEach((x, i) => visit(x, inWhere || perMember(e, i)));
        return;
      }
    }
  };
  visit(expr, false);
  return { names, functions, unknownFunctions: [...functions].filter((f) => !known.has(f)), sweeps, edges, farEdges };
}

/**
 * HOW AN EXPRESSION'S WORK GROWS WITH THE GRAPH, as a power of its size:
 * 0 reads a record and its neighbors, 1 sweeps a kind (`all('offer')`),
 * 2 sweeps a kind once for every member of a sweep. A per-member argument
 * costs once per member, so its degree ADDS to its set's; anything else
 * costs the most of its parts. Relations are walked, not swept: a record's
 * neighbors are its own, however large the graph.
 *
 * `computedDegree(name)` is what reading a name costs when it is a computed
 * field (a bare name is the subject's; `x.name` and a per-member name may
 * be any kind's, so the caller answers with the dearest of that name).
 */
export function costDegree(expr: Expr, computedDegree: (name: string, bare: boolean) => number): number {
  const degree = (e: Expr, bare: boolean): number => {
    switch (e.t) {
      case "lit":
        return 0;
      case "ident":
        return computedDegree(e.name, bare);
      case "list":
        return Math.max(0, ...e.items.map((x) => degree(x, bare)));
      case "member":
        return degree(e.object, bare) + computedDegree(e.name, false);
      case "unary":
        return degree(e.operand, bare);
      case "binary":
        return Math.max(degree(e.left, bare), degree(e.right, bare));
      case "where":
        return degree(e.set, bare) + degree(e.filter, false);
      case "call": {
        const own = e.fn === "all" ? 1 : 0;
        const set = e.args[0] ? degree(e.args[0], bare) : 0;
        const rest = e.args.map((x, i) => (i === 0 ? 0 : perMember(e, i) ? set + degree(x, false) : degree(x, bare)));
        return Math.max(own, set, ...rest);
      }
    }
  };
  return degree(expr, true);
}
