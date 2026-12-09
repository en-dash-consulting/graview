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
  /*
   * Whether a set an expression walks from is records of another app: a link
   * to one, a walk on from one, or a set made of them. `member` says whether
   * the record a bare walk starts from is one: inside a `where`, or a
   * per-member argument, over records of another app.
   */
  const far = (e: Expr | undefined, inWhere: boolean, member: boolean): boolean => {
    if (!options.linked || !e) return false;
    switch (e.t) {
      case "ident":
        // Inside a where, a bare name is the member's, of whichever kind it is.
        return options.linked(e.name, !inWhere);
      case "member":
        return options.linked(e.name, false);
      case "where":
        return far(e.set, inWhere, member);
      case "binary":
        // What a set is made of: `L - R` holds members of L alone, `L & R` members of both, `L | R` of either, so far only where both are.
        if (e.op === "-") return far(e.left, inWhere, member);
        if (e.op === "&") return far(e.left, inWhere, member) || far(e.right, inWhere, member);
        return e.op === "|" && far(e.left, inWhere, member) && far(e.right, inWhere, member);
      case "call":
        // A set put in order, or its first member, is of the records it was made from.
        if (e.fn === "sort" || e.fn === "first") return far(e.args[0], inWhere, member);
        if (e.fn !== "out" && e.fn !== "in") return false;
        // `in('owner')` walks from the member; `in(S, 'owner')` from each of S.
        return e.args.length === 2 ? far(e.args[0], inWhere, member) : e.args.length === 1 && member;
      default:
        return false;
    }
  };
  const known = new Set<string>(FUNCTIONS);
  /* `member`: whether the record a bare name or a bare walk reads is one of another app (`far`). */
  const visit = (e: Expr, inWhere: boolean, member: boolean): void => {
    switch (e.t) {
      case "lit":
        return;
      case "ident":
        // `$subject` is the record itself and `$arg` the call's arguments, not names read from the record.
        if (!inWhere && dollarOf(e) === undefined) names.add(e.name);
        return;
      case "list":
        e.items.forEach((x) => visit(x, inWhere, member));
        return;
      case "member": {
        // `$subject.status` reads the subject's own status, inside a `where` too; `$arg.status` reads no record.
        const dollar = dollarOf(e.object);
        if (dollar === "subject") names.add(e.name);
        else if (dollar === undefined) visit(e.object, inWhere, member);
        return;
      }
      case "unary":
        visit(e.operand, inWhere, member);
        return;
      case "binary":
        visit(e.left, inWhere, member);
        visit(e.right, inWhere, member);
        return;
      case "where":
        visit(e.set, inWhere, member);
        // Its filter reads each member of the set: a record of another app where the set is of them.
        visit(e.filter, true, far(e.set, inWhere, member));
        return;
      case "call": {
        functions.add(e.fn);
        // A walk names its relation first, or second after the set it walks from (FR-101).
        const first = (e.fn === "out" || e.fn === "in") && e.args.length === 2 ? e.args[1] : e.args[0];
        const literal = first?.t === "lit" && typeof first.value === "string" ? first.value : undefined;
        if (e.fn === "all" && literal) sweeps.push(literal);
        /*
         * A walk from a record of another app goes on in that app (HQ
         * feature:f-linked-records-in-views): from a set of them, or, bare,
         * from the member a where or a per-member argument reads.
         */
        if ((e.fn === "out" || e.fn === "in") && literal) ((e.args.length === 2 ? far(e.args[0], inWhere, member) : member) ? farEdges : edges).push(literal);
        e.args.forEach((x, i) => (perMember(e, i) ? visit(x, true, far(e.args[0], inWhere, member)) : visit(x, inWhere, member)));
        return;
      }
    }
  };
  visit(expr, false, false);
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
