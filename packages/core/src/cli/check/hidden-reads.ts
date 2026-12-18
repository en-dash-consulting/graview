import { OWNER_ROLE, ownerBoundKinds, scopedSight } from "../../permissions/sight.js";
import { documentOf } from "../../document/to-document.js";
import { parseExpr, type Expr } from "../../document/expr/parse.js";
import { perMember } from "../../document/expr/analyze.js";
import { dollarOf } from "../../document/expr/subject.js";
import { farEnd } from "../../document/far-end.js";
import { parseTemplate } from "../../document/template-parse.js";
import { nodeRefKinds } from "../../mutations/node-ref.js";
import { humanizeField } from "../../schema/define-node.js";
import { OFFERED, permits, rolesOf } from "../../permissions/policy.js";
import { THEMSELVES } from "./people.js";
import type { AnySchema } from "../../schema/schema.js";
import type { CheckContext } from "./context.js";

/*
 * AN ACT THAT READS WHAT ITS RUNNER MAY NOT SEE (FR-105).
 *
 * The store serves a seat only what its sights let it see, refuses a call
 * that names a hidden record exactly as one that names nothing, and runs an
 * act under its caller's sight: a condition that counts records the seat
 * may not see counts none, a refusal worded from one cannot be, an effect
 * that copies from one copies nothing. So the seat learns nothing — and the
 * act, run by that role, judges as though those records did not exist. A
 * rule meant to hold across them (no double booking) is an invariant's to
 * judge. With a chat writing acts the author should be told where an act
 * stands: an act, a role the policy lets run it, and a kind that role may
 * not see, read by the act.
 *
 * What an act reads is worked out without running it:
 *   - a document's act: its condition (`allowedWhen`), its refusal, and the
 *     values its sets and effects work out — the kinds each sweeps
 *     (`all('kind')`), walks to (`out('rel')`, `in('rel')`, a relation by
 *     name) and the kinds those walks reach;
 *   - any act: the kinds it declares it `reads`, and the kinds its
 *     arguments name (a record argument of a kind its runner may not see
 *     can never be given: the store refuses it as missing);
 *   - a TypeScript `apply` is not read. An act that reads the graph says so
 *     with `reads`, or the check cannot know.
 *
 * A role that sees a kind only by sights that show some of its records —
 * its own (`own: true`), what a field or the clock keeps, what a role held
 * in a record shows (Graview HQ feature:f-sight-sharp-edges-after-0-3-4) —
 * may give such a record to the act, so an argument of that kind is not
 * named; an act that reads the kind beyond what it is handed is, as
 * reading only those that role sees. A warning, never an error: the act
 * may be meant.
 */

type Source = string;

/** The kinds an expression reads, standing on `from`: swept, walked to, or read by a relation's name. */
export function kindsRead(expr: Expr, from: readonly string[], schema: AnySchema, into: Map<string, Source>, why: Source): void {
  const definition = (kind: string) => schema.tryDefinition(kind) as { edges?: Record<string, { to?: readonly string[] | "*" }> } | undefined;
  const targets = (kinds: readonly string[], edge: string): string[] =>
    kinds.flatMap((kind) => {
      const to = definition(kind)?.edges?.[edge]?.to;
      return to === "*" ? [...(schema.kinds as readonly string[])] : [...(to ?? [])];
    });
  const sources = (edge: string) => (schema.kinds as readonly string[]).filter((kind) => definition(kind)?.edges?.[edge]);
  const note = (kinds: readonly string[]) => kinds.forEach((kind) => into.has(kind) || into.set(kind, why));
  const every = schema.kinds as readonly string[];
  const visit = (e: Expr, at: readonly string[]): readonly string[] => {
    switch (e.t) {
      case "ident": {
        // `$subject` is the record the expression starts from, inside a `where` too; `$arg` is the call's, and reads no record.
        const dollar = dollarOf(e);
        if (dollar === "subject") return from;
        if (dollar === "arg") return [];
        const reached = targets(at, e.name);
        note(reached);
        return reached;
      }
      case "member": {
        const reached = targets(visit(e.object, at), e.name);
        note(reached);
        return reached;
      }
      case "where": {
        const set = visit(e.set, at);
        visit(e.filter, set);
        return set;
      }
      case "list":
        e.items.forEach((x) => visit(x, at));
        return [];
      case "unary":
        visit(e.operand, at);
        return [];
      case "binary":
        return [...visit(e.left, at), ...visit(e.right, at)];
      case "call": {
        const word = (i: number) => (e.args[i]?.t === "lit" && typeof (e.args[i] as { value: unknown }).value === "string" ? ((e.args[i] as { value: string }).value) : undefined);
        let reached: readonly string[] = [];
        if (e.fn === "all" && word(0)) reached = [word(0)!];
        else if ((e.fn === "out" || e.fn === "in") && word(e.args.length === 2 ? 1 : 0)) {
          // A walk from the record, or from every member of a set (FR-101).
          const edge = word(e.args.length === 2 ? 1 : 0)!;
          const from = e.args.length === 2 ? visit(e.args[0]!, at) : at;
          reached = e.fn === "out" ? targets(from, edge) : sources(edge);
        } else {
          const set = e.args[0] ? visit(e.args[0], at) : [];
          e.args.slice(1).forEach((x, i) => visit(x, perMember(e, i + 1) ? (set.length > 0 ? set : every) : at));
          return e.fn === "first" || e.fn === "sort" || e.fn === "either" ? set : [];
        }
        note(reached);
        return reached;
      }
      default:
        return [];
    }
  };
  visit(expr, from);
}

/** What a document's act reads, by kind, and where: its condition, its refusal, its sets and effects. */
function documentActReads(act: Record<string, unknown>, schema: AnySchema): Map<string, Source> {
  const reads = new Map<string, Source>();
  const on = act["on"];
  const from = typeof on === "string" ? [on] : Array.isArray(on) ? (on as string[]) : [];
  const read = (source: unknown, why: Source) => {
    if (typeof source !== "string") return;
    try {
      kindsRead(parseExpr(source), from, schema, reads, why);
    } catch {
      // An expression that does not parse is the compile's to refuse.
    }
  };
  read(act["allowedWhen"], "its condition");
  if (typeof act["refusal"] === "string") {
    try {
      for (const part of parseTemplate(act["refusal"])) if (part.source) read(part.source, "its refusal");
    } catch {
      // As above.
    }
  }
  const values = (set: unknown, why: Source) => {
    if (set && typeof set === "object") for (const value of Object.values(set)) if (value && typeof value === "object" && "expr" in value) read((value as { expr: unknown }).expr, why);
  };
  values(act["sets"], "a value it sets");
  for (const effect of (act["effects"] as unknown[] | undefined) ?? []) values((effect as { set?: unknown }).set, "a value it sets");
  /*
   * THE OTHER END (FR-115). A value set on the record at the other end of
   * what the act connects is worked out standing on that record; and the
   * links an act replaces name the records at their far ends, whose kinds
   * it reads to sever them.
   */
  const declared = Object.fromEntries(schema.definitions.map((definition) => [definition.kind, { edges: (definition as { edges?: Record<string, { to: readonly string[] | "*" }> }).edges ?? {} }]));
  const relation = (act["connects"] ?? act["severs"]) as string | undefined;
  const end = relation ? farEnd(declared, relation, from) : undefined;
  const sets = act["setsOther"];
  if (end && sets && typeof sets === "object") {
    const there = end.kinds === "*" ? (schema.kinds as readonly string[]) : end.kinds;
    for (const value of Object.values(sets)) {
      if (!value || typeof value !== "object" || !("expr" in value) || typeof value.expr !== "string") continue;
      try {
        kindsRead(parseExpr(value.expr), there, schema, reads, "a value it sets on the other record");
      } catch {
        // The compile's to refuse.
      }
    }
  }
  /*
   * AND THE RECORDS LINKED TO THE SUBJECT (Roadmap f-acts-update-linked): a
   * value carried across a link is worked out standing on the subject, and
   * the act reaches the records at the relation's far end to change them.
   */
  const linked = act["setsLinked"];
  if (linked && typeof linked === "object") {
    for (const [through, set] of Object.entries(linked as Record<string, unknown>)) {
      const far = farEnd(declared, through, from);
      for (const kind of far && far.kinds !== "*" ? far.kinds : []) if (!reads.has(kind)) reads.set(kind, "the linked records it changes");
      if (!set || typeof set !== "object") continue;
      for (const value of Object.values(set)) {
        if (!value || typeof value !== "object" || !("expr" in value) || typeof value.expr !== "string") continue;
        try {
          kindsRead(parseExpr(value.expr), from, schema, reads, "a value it carries to linked records");
        } catch {
          // The compile's to refuse.
        }
      }
    }
  }
  const replaces = act["replaces"];
  for (const replaced of replaces === true && relation ? [relation] : Array.isArray(replaces) ? (replaces as string[]) : []) {
    const other = farEnd(declared, replaced, from);
    for (const kind of other && other.kinds !== "*" ? other.kinds : []) if (!reads.has(kind)) reads.set(kind, "the links it replaces");
  }
  return reads;
}

export function checkHiddenReads<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, declaredMutations, add } = ctx;
  const sights = app.policy?.sees ?? [];
  if (!app.policy || sights.length === 0) return;
  const schema = app.schema as AnySchema;
  const acts = (documentOf(app)?.acts ?? {}) as Record<string, Record<string, unknown>>;
  /** A role sees a kind — any of it, or with `all`, every record of it: by a sight that shows only some (`scopedSight`), never all. */
  // The owner, on a kind that binds them, is shown it only by a sight that says so (`owner: "bound"`).
  const bound = ownerBoundKinds({ sees: sights });
  const sees = (role: string, kind: string, all = false) => sights.some((sight) => sight.kinds.includes(kind) && (sight.roles === "*" || sight.roles.includes(role)) && !(all && scopedSight(sight)) && (role !== OWNER_ROLE || sight.owner === "bound" || !bound.has(kind)));
  const roles = [...new Set([...rolesOf(app.policy), ...sights.flatMap((sight) => (sight.roles === "*" ? [] : sight.roles))])].sort();
  for (const mutation of declaredMutations) {
    const reads = Object.prototype.hasOwnProperty.call(acts, mutation.name) ? documentActReads(acts[mutation.name]!, schema) : new Map<string, Source>();
    for (const kind of mutation.reads ?? []) if (!reads.has(kind)) reads.set(kind, "what it declares it reads");
    const shape = (mutation.input as { shape?: Record<string, unknown> }).shape ?? {};
    for (const [arg, field] of Object.entries(shape)) {
      if (arg === mutation.subject?.arg) continue;
      for (const kind of nodeRefKinds(field) ?? []) if (kind !== "*" && !reads.has(kind)) reads.set(kind, `its argument "${arg}"`);
    }
    if (reads.size === 0) continue;
    const subjects = mutation.subject && mutation.subject.kinds !== "*" ? (mutation.subject.kinds as readonly string[]) : [undefined];
    for (const role of roles) {
      const runs = subjects.some((kind) => permits(app.policy, { kind: "human", id: "themselves", roles: [role] }, mutation.name, kind, undefined, "themselves", undefined, THEMSELVES, undefined, undefined, OFFERED).ok);
      if (!runs) continue;
      for (const [kind, why] of reads) {
        if (sees(role, kind, true)) continue;
        const argument = why.startsWith("its argument");
        const some = sees(role, kind);
        // A record of a kind the role sees some of may be handed to the act: only what it reads beyond what it is handed is said.
        if (some && argument) continue;
        const noun = humanizeField(kind).toLowerCase();
        add({
          severity: "warning",
          code: "act-reads-hidden-kind",
          where: mutation.name,
          message: argument
            ? `"${mutation.name}" asks for ${kind} records (${why}), and "${role}" may run it but may not see one, so "${role}" can never give one: the store refuses it as missing.`
            : some
              ? `"${mutation.name}" reads ${kind} records (${why}), of which "${role}" may run it but sees only some: run by "${role}", it reads only those, and is allowed, refuses and writes as though no other ${noun} existed.`
              : `"${mutation.name}" reads ${kind} records (${why}), which "${role}" may run it but may not see: run by "${role}", it reads none, and is allowed, refuses and writes as though no ${noun} existed.`,
          fix: `Let "${role}" see ${some ? "every" : ""}${some ? " " : ""}${kind}, keep "${mutation.name}" from "${role}", or say what must hold across every ${kind} as an invariant.`,
        });
      }
    }
  }
}
