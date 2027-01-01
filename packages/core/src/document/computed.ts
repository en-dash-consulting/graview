import { isTouchedField } from "../graph/touched.js";
import type { ComputedField } from "../schema/types.js";
import { analyzeExpr, costDegree } from "./expr/analyze.js";
import { hostedKindsOf, linkedEdges } from "../schema/linked.js";
import { ExprSyntaxError, parseExpr, type Expr } from "./expr/parse.js";
import { error, warning, type Finding } from "./findings.js";
import { undeclaredRelation } from "./undeclared.js";

/*
 * COMPUTED FIELDS (FR-83): a value a kind works out rather than stores.
 *
 *   "computed": { "net": "sum(out('includes'), list * units) * (100 - discount) / 100" }
 *
 * A name and an expression of the rule language, declared once on the kind
 * — in a document's `kinds.<kind>.computed`, or `defineNode({ computed })` —
 * and read like a stored field everywhere the language reads one: templates,
 * view specs, rules, sums and sorts. Never stored, never written: no act or
 * edit form offers one, and an act that sets one is a finding.
 *
 * Judged here for both declarations, in one vocabulary: a name that is
 * already a field or a relation, an expression that does not parse or
 * names nothing, a cycle among a kind's computed fields, and a cost that
 * grows faster than the graph can afford.
 */

export interface ComputedEntry {
  readonly expr: string;
  readonly label?: string;
  readonly description?: string;
}

/** A kind's computed fields, each in its long form, in declaration order. */
export function computedOf(definition: { readonly computed?: Readonly<Record<string, ComputedField>> } | undefined): ReadonlyMap<string, ComputedEntry> {
  const out = new Map<string, ComputedEntry>();
  for (const [name, field] of Object.entries(definition?.computed ?? {})) out.set(name, typeof field === "string" ? { expr: field } : field);
  return out;
}

/** A kind's computed fields, parsed, for the evaluator; one that does not parse is left out (the check says why). */
export function parsedComputed(definition: { readonly computed?: Readonly<Record<string, ComputedField>> } | undefined): ReadonlyMap<string, Expr> | undefined {
  const entries = computedOf(definition);
  if (entries.size === 0) return undefined;
  const parsed = new Map<string, Expr>();
  for (const [name, entry] of entries) {
    try {
      parsed.set(name, parseExpr(entry.expr));
    } catch (e) {
      if (!(e instanceof ExprSyntaxError)) throw e;
    }
  }
  return parsed;
}

/** What the check reads of one kind. */
export interface ComputedKind {
  readonly fields: ReadonlySet<string>;
  readonly edges: ReadonlySet<string>;
  readonly computed: ReadonlyMap<string, ComputedEntry>;
  /** Its relations to another app's kinds (FR-171): a walk on from one is the far app's to judge. */
  readonly linked?: ReadonlySet<string>;
}

/** Work that grows with the square of the graph per read is said; with the cube, refused. */
const WARN_AT = 2;
const REFUSE_AT = 3;

/**
 * Findings about every kind's computed fields. `at(kind, name)` is where a
 * finding points: `kinds.<kind>.computed.<name>` in a document,
 * `defineNode("<kind>").computed.<name>` in a declaration.
 */
export function validateComputed(kinds: ReadonlyMap<string, ComputedKind>, at: (kind: string, name: string) => string): Finding[] {
  const findings: Finding[] = [];
  const edges = new Set([...kinds.values()].flatMap((k) => [...k.edges]));
  const linked = new Set([...kinds.values()].flatMap((k) => [...(k.linked ?? [])]));
  const parsed = new Map<string, Map<string, Expr>>();

  for (const [kind, spec] of kinds) {
    const exprs = new Map<string, Expr>();
    parsed.set(kind, exprs);
    for (const [name, entry] of spec.computed) {
      const path = at(kind, name);
      if (!/^[a-z][A-Za-z0-9]*$/.test(name) || name === "id" || name === "kind") {
        findings.push(error("computed-name", path, `"${name}" cannot name a computed field`, 'a computed field is named like a field: one word or camelCase, like "net" or "leadPackage"'));
        continue;
      }
      if (spec.fields.has(name) || spec.edges.has(name)) {
        findings.push(error("computed-clash", path, `"${name}" is already a ${spec.fields.has(name) ? "field" : "relation"} of ${kind}, so it cannot also be worked out`, "give the computed field a name of its own"));
        continue;
      }
      let expr: Expr;
      try {
        expr = parseExpr(entry.expr);
      } catch (e) {
        if (!(e instanceof ExprSyntaxError)) throw e;
        findings.push(error("expression", path, `${e.sentence} (at character ${e.at + 1})`));
        continue;
      }
      exprs.set(name, expr);
      const shape = analyzeExpr(expr, { linked: (n, bare) => (bare ? (spec.linked?.has(n) ?? false) : linked.has(n)) });
      for (const fn of shape.unknownFunctions) findings.push(error("unknown-function", path, `"${fn}" is not a function the rule language knows`, "see the rule language in the graview-invariant skill"));
      for (const n of shape.names) {
        // A fact of the whole graph has no record to read a name from, not even another fact's: it reads them with all() and fact().
        if (kind !== WHOLE_GRAPH && (n === "id" || isTouchedField(n) || spec.fields.has(n) || spec.edges.has(n) || spec.computed.has(n))) continue;
        findings.push(error("computed-name", path, `${kind} has no field, relation or computed field called "${n}"`, kind === WHOLE_GRAPH ? "read records with all('<kind>'), and a fact with fact('<name>')" : undefined));
      }
      for (const e of shape.edges) if (!edges.has(e)) findings.push(error("computed-edge", path, undeclaredRelation(e)));
      for (const k of shape.sweeps) if (!kinds.has(k)) findings.push(error("computed-kind", path, `"${k}" is not a kind this declaration has`));
    }
  }

  // ── cycles among one kind's computed fields ────────────────────────────────
  for (const [kind, exprs] of parsed) {
    // A fact reads another as fact('<name>'); a computed field reads another bare.
    const reads = new Map([...exprs].map(([name, expr]) => [name, (kind === WHOLE_GRAPH ? factsRead(expr) : [...analyzeExpr(expr).names]).filter((n) => exprs.has(n))]));
    const said = new Set<string>();
    for (const start of exprs.keys()) {
      const cycle = cycleFrom(start, reads);
      if (!cycle) continue;
      const key = [...cycle].slice(0, -1).sort().join(" ");
      if (said.has(key)) continue;
      said.add(key);
      findings.push(error("computed-cycle", at(kind, start), `${kind}'s computed fields work each other out in a circle: ${cycle.join(" → ")}`, "work one of them out from stored fields instead"));
    }
  }

  // ── cost: how a read grows with the graph ──────────────────────────────────
  const degrees = new Map<string, number>();
  const pending = new Set<string>();
  const degreeOf = (kind: string, name: string): number => {
    const key = `${kind}.${name}`;
    if (degrees.has(key)) return degrees.get(key)!;
    const expr = parsed.get(kind)?.get(name);
    if (!expr || pending.has(key)) return 0;
    pending.add(key);
    const d = costDegree(expr, (n, bare) =>
      bare ? (parsed.get(kind)?.has(n) ? degreeOf(kind, n) : 0) : Math.max(0, ...[...parsed].filter(([, e]) => e.has(n)).map(([k]) => degreeOf(k, n))),
    );
    pending.delete(key);
    degrees.set(key, d);
    return d;
  };
  for (const [kind, exprs] of parsed) {
    for (const name of exprs.keys()) {
      const d = degreeOf(kind, name);
      if (d >= REFUSE_AT) {
        findings.push(error("computed-cost", at(kind, name), `working out ${name} sweeps a kind inside a sweep inside a sweep, so its work grows with the cube of the graph — more than a page can afford`, "walk a relation with out()/in() instead of sweeping with all(), or work part of it out on the records it sweeps"));
      } else if (d >= WARN_AT) {
        findings.push(warning("computed-cost", at(kind, name), `working out ${name} reads every record of one kind for each record of another, which grows quickly as the app grows`, "walk a relation with out()/in() instead of all() where you can"));
      }
    }
  }
  return findings;
}

/**
 * A DOCUMENT'S COMPUTED FIELDS, JUDGED, at `kinds.<kind>.computed.<name>` —
 * by the checker (`compileDocument`), not by a page that compiles a document
 * its host has already judged (FR-57): one a page cannot work out is refused
 * where it is read, as any value out of its budget is.
 */
export function computedFindings(document: { readonly kinds: Readonly<Record<string, { readonly fields: object; readonly edges?: object } & Parameters<typeof computedOf>[0]>> } & Parameters<typeof computedOf>[0]): Finding[] {
  const kinds = new Map<string, ComputedKind>(Object.entries(document.kinds).map(([kind, spec]) => [kind, { fields: new Set(Object.keys(spec.fields)), edges: new Set(Object.keys(spec.edges ?? {})), computed: computedOf(spec), linked: new Set(linkedEdges(spec.edges as never, hostedKindsOf(document as never), kind).keys()) }]));
  return validateComputed(withFacts(kinds, document), (kind, name) => (kind === WHOLE_GRAPH ? `computed.${name}` : `kinds.${kind}.computed.${name}`));
}

/**
 * THE WHOLE GRAPH'S FACTS, judged as a kind's computed fields are — the
 * same names, costs and mistakes — as the computed fields of a kind no
 * record is, whose fields and relations are none: a fact reads records with
 * `all('<kind>')`, and other facts with `fact('<name>')`.
 */
export const WHOLE_GRAPH = "the whole graph";

/** `kinds` with the app's facts beside them, under `WHOLE_GRAPH`, when it works any out. */
export function withFacts(kinds: Map<string, ComputedKind>, app: Parameters<typeof computedOf>[0]): Map<string, ComputedKind> {
  const facts = computedOf(app);
  if (facts.size > 0) kinds.set(WHOLE_GRAPH, { fields: new Set(), edges: new Set(), computed: facts });
  return kinds;
}

/** Every `fact('<name>')` an expression reads, by name. */
function factsRead(expr: Expr): string[] {
  const out: string[] = [];
  const visit = (e: Expr): void => {
    if (e.t === "call") {
      const first = e.args[0];
      if (e.fn === "fact" && first?.t === "lit" && typeof first.value === "string") out.push(first.value);
      e.args.forEach(visit);
    } else if (e.t === "list") e.items.forEach(visit);
    else if (e.t === "member") visit(e.object);
    else if (e.t === "unary") visit(e.operand);
    else if (e.t === "binary") [e.left, e.right].forEach(visit);
    else if (e.t === "where") [e.set, e.filter].forEach(visit);
  };
  visit(expr);
  return out;
}

/** A path from `start` back to itself through what each name reads, or nothing. */
function cycleFrom(start: string, reads: ReadonlyMap<string, readonly string[]>): string[] | undefined {
  const path: string[] = [];
  const seen = new Set<string>();
  const walk = (name: string): string[] | undefined => {
    if (name === start && path.length > 0) return [...path, start];
    if (seen.has(name)) return undefined;
    seen.add(name);
    path.push(name);
    for (const next of reads.get(name) ?? []) {
      const found = walk(next);
      if (found) return found;
    }
    path.pop();
    return undefined;
  };
  return walk(start);
}

/**
 * WHETHER A COMPUTED FIELD IS WORKED OUT FROM ITS RECORD ALONE — its stored
 * fields and other such computed fields, no relation walked and no kind
 * swept. A label and a describe are said with no graph in hand (a label
 * function is handed the record and nothing else), so they may name a
 * computed field only when this is true: `total = list * units` is said
 * rightly anywhere, and a price after a discount read from another record
 * would be said wrongly everywhere.
 */
export function workedOutAlone(definition: { readonly fields: ReadonlySet<string> | Readonly<Record<string, unknown>>; readonly computed?: Readonly<Record<string, ComputedField>> } | undefined, name: string, seen: ReadonlySet<string> = new Set()): boolean {
  const entry = computedOf(definition).get(name);
  if (!entry || seen.has(name)) return false;
  let expr: Expr;
  try {
    expr = parseExpr(entry.expr);
  } catch {
    return false;
  }
  const shape = analyzeExpr(expr);
  if (shape.edges.length > 0 || shape.sweeps.length > 0 || [...shape.functions].some((fn) => fn === "out" || fn === "in" || fn === "all")) return false;
  const fields = definition!.fields;
  const isField = (n: string) => (fields instanceof Set ? fields.has(n) : Object.hasOwn(fields, n));
  const next = new Set([...seen, name]);
  return [...shape.names].every((n) => isField(n) || workedOutAlone(definition, n, next));
}
