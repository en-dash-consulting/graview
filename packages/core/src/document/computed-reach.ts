import type { AnySchema } from "../schema/schema.js";
import type { KindShape } from "./expr/evaluate.js";
import type { Expr } from "./expr/parse.js";

/**
 * WHAT A KIND'S COMPUTED VALUES CAN READ (HQ feature:f-hq-feels-laggy).
 *
 * A worker view is handed its records with their computed values, and a
 * computed value walks relations to other kinds: a feature's `demand` sums
 * the votes of the requests behind it, and a request's `votes` counts the
 * people who voted. So a change to a record of a kind the view never reads
 * can still change what it is handed — but only a change to a kind those
 * walks reach. Read from the expressions alone, without evaluating: every
 * relation a computed value of these kinds names (`in('became')`,
 * `out('pairsWith')`, `partOf.product`) adds the kinds at both of its ends,
 * every kind it sweeps (`all('request')`) is added, and so on through the
 * computed values of each kind reached.
 *
 * What it cannot tell is said as `undefined`, never guessed: a computed
 * value declared in a form it does not read, a sweep or a walk whose kind or
 * relation is not written out, the whole graph's facts, a relation to any
 * kind (`to: "*"`), or a relation to another app's records, whose changes
 * never arrive as this store's.
 */
export interface ComputedReach {
  /** Every kind whose records the computed values of the kinds asked about may read, those kinds among them. */
  readonly kinds: ReadonlySet<string>;
  /** Every relation they may walk. */
  readonly edges: ReadonlySet<string>;
}

/**
 * What the computed values of `kinds` may read, through every kind they
 * reach; `undefined` when that cannot be told from their expressions.
 * `shapes` are the kinds as they are judged with (`KindShape`): their
 * computed values parsed, and whether they link another app's records.
 */
export function computedReachOver(schema: AnySchema, shapes: ReadonlyMap<string, KindShape>, kinds: Iterable<string>): ComputedReach | undefined {
  const ends = relationEnds(schema);
  if (!ends) return undefined;
  const reached = new Set<string>();
  const walked = new Set<string>();
  const waiting = [...kinds];
  while (waiting.length > 0) {
    const kind = waiting.pop()!;
    if (reached.has(kind)) continue;
    reached.add(kind);
    const shape = shapes.get(kind);
    // A relation to another app's records is read as they are fetched, never as a change to this store.
    if (shape?.linked && shape.linked.size > 0) return undefined;
    // A computed value declared and not parsed is one this cannot read.
    const declared = Object.keys((schema.tryDefinition(kind as never) as { readonly computed?: object } | undefined)?.computed ?? {});
    if (declared.some((name) => !shape?.computed?.has(name))) return undefined;
    for (const expr of shape?.computed?.values() ?? []) {
      const named = namedIn(expr);
      if (!named) return undefined;
      for (const name of named) {
        const relation = ends.get(name);
        if (relation) {
          walked.add(name);
          waiting.push(...relation);
        }
        if (shapes.has(name)) waiting.push(name);
      }
    }
  }
  return { kinds: reached, edges: walked };
}

/**
 * EVERY NAME ONE COMPUTED VALUE SAYS: its identifiers, members and string
 * literals, read from its expression without evaluating it — the fields it
 * is worked out from among them. `undefined` where the kind declares no
 * such value, or one this cannot read (`namedIn`).
 */
export function computedSaysOver(shapes: ReadonlyMap<string, KindShape>, kind: string, name: string): ReadonlySet<string> | undefined {
  const expr = shapes.get(kind)?.computed?.get(name);
  return expr === undefined ? undefined : namedIn(expr);
}

/**
 * WHAT A RULE CAN READ: the kind it judges, every relation and kind its
 * condition, its requirement and its sentence name (`exprs`, as parsed), and
 * what the computed values of each kind reached read in turn. `undefined`
 * where its expressions cannot be followed so.
 */
export function ruleReach(schema: AnySchema, shapes: ReadonlyMap<string, KindShape>, over: string, exprs: unknown): ComputedReach | undefined {
  const ends = relationEnds(schema);
  const named = namedIn(exprs);
  if (!ends || !named) return undefined;
  // And the people kinds: who made or last touched a record (`createdBy`, `updatedBy`) is said as the person a seat is bound to, whatever the rule names.
  const kinds = new Set<string>([over, ...(schema.kinds as readonly string[]).filter((kind) => (schema.tryDefinition(kind as never) as { readonly people?: boolean } | undefined)?.people === true)]);
  const edges = new Set<string>();
  for (const name of named) {
    const relation = ends.get(name);
    if (relation) {
      edges.add(name);
      for (const kind of relation) kinds.add(kind);
    }
    if (shapes.has(name)) kinds.add(name);
  }
  const reach = computedReachOver(schema, shapes, kinds);
  return reach ? { kinds: reach.kinds, edges: new Set([...edges, ...reach.edges]) } : undefined;
}

/** Each relation's name, and the kinds at both of its ends; `undefined` where one goes to any kind. */
function relationEnds(schema: AnySchema): Map<string, Set<string>> | undefined {
  const ends = new Map<string, Set<string>>();
  for (const kind of schema.kinds as readonly string[]) {
    const definition = schema.tryDefinition(kind as never) as { readonly edges?: Readonly<Record<string, { readonly to?: unknown }>> } | undefined;
    for (const [name, edge] of Object.entries(definition?.edges ?? {})) {
      const to = edge.to;
      if (!Array.isArray(to)) return undefined;
      const both = ends.get(name) ?? new Set<string>();
      both.add(kind);
      for (const one of to) if (typeof one === "string") both.add(one);
      ends.set(name, both);
    }
  }
  return ends;
}

const EXPRESSIONS = new Set(["lit", "ident", "list", "member", "unary", "binary", "call", "where"]);

/** Every name the expressions in a value say — identifiers, members and string literals, in an expression or a sentence's parts — or `undefined` where one sweeps, walks or reads facts by a name it does not write out. */
function namedIn(value: unknown): Set<string> | undefined {
  const names = new Set<string>();
  let unknown = false;
  const visit = (at: Expr): void => {
    if (at === null || typeof at !== "object") return;
    if (Array.isArray(at)) return (at as readonly Expr[]).forEach(visit);
    if (!EXPRESSIONS.has((at as { readonly t?: unknown }).t as string)) return Object.values(at as object).forEach((one) => visit(one as Expr));
    switch (at.t) {
      case "lit":
        if (typeof at.value === "string") names.add(at.value);
        return;
      case "ident":
        names.add(at.name);
        return;
      case "list":
        at.items.forEach(visit);
        return;
      case "member":
        names.add(at.name);
        visit(at.object);
        return;
      case "unary":
        visit(at.operand);
        return;
      case "binary":
        visit(at.left);
        visit(at.right);
        return;
      case "where":
        visit(at.set);
        visit(at.filter);
        return;
      case "call":
        // A sweep, a walk or a fact named by anything but a word written out is one this cannot follow.
        if ((at.fn === "all" || at.fn === "in" || at.fn === "out") && !at.args.some((arg) => arg.t === "lit" && typeof arg.value === "string")) unknown = true;
        // The facts of the whole graph, and what a cited field cites through, are read by names the expression does not say.
        if (at.fn === "fact" || at.fn === "uncited") unknown = true;
        at.args.forEach(visit);
        return;
    }
  };
  visit(value as Expr);
  return unknown ? undefined : names;
}

