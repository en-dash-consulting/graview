import { isTouchedField, TOUCHED_FIELDS } from "../graph/touched.js";
import { namesReadingTouched, readsTouchedThrough } from "../graph/touched-reads.js";
import { derivedActOf } from "../mutations/derived-names.js";
import { isBindingAct } from "../binding-served.js";
import { hostedKindsOf, linkedEdges, localEdges } from "../schema/linked.js";
import { documentRelationActOf } from "./relation-acts.js";
import { didYouMeanAct } from "./act-spellings.js";
import { analyzeExpr } from "./expr/analyze.js";
import { parseExpr, type Expr } from "./expr/parse.js";
import { parseTemplate } from "./template-parse.js";
import { error, warning, type Finding } from "./findings.js";
import { grantHeldInProblems, membershipProblems, sightConditionProblems } from "./sight-conditions.js";
import { pageFieldFindings } from "./page-fields.js";
import { workedOutAlone } from "./computed.js";
import type { GraviewDocument } from "./schema.js";
import { kindUnnamed } from "./kind-unnamed.js";
import { VISITOR_SEAT } from "../visitor-seat.js";
import { validateViews } from "./view-check.js";
import { saidByTheLimits, viewLimits } from "./view-limits.js";

/*
 * WHAT A DOCUMENT'S AUTHOR IS TOLD, BEYOND WHAT THE APP IT COMPILES TO
 * RELIES ON (Graview HQ feature:f-hosted-page-leaves-the-checker-out).
 *
 * A page compiles a document its host judged when it kept it
 * (`compileDocumentWithoutCheck`, `compile.ts`): it reads and judges what
 * the app it builds stands on — every sentence parses, every kind, field
 * and relation an act or a rule's `over` names is there — and what guards
 * the app — a kind kept in the host only under its host's mark, no act
 * under a name the framework keeps, no grant of the binding act. Each
 * check here tells the author of something that app does not stand on: a
 * sight, a grant or a membership that names what the app lacks (where a
 * condition fails closed: the two that would show more, a `follows` naming
 * nothing and an `unless` naming no field, the compile refuses itself,
 * `sightsThatShowMore`), a label, a glance or a
 * page that names no field, a rule that names nothing, a value a seat is
 * not told. They are the checked compile's (`compileDocument`,
 * `compile-checked.ts`), the composer's (`compileForAChange`) and
 * `readDocument`'s, so a check added here, with its words, costs a hosted
 * page nothing up front (`tests/a-checker-code-adds-nothing-to-a-hosted-page.test.ts`).
 * Each check is written to read a document that has other faults too: the
 * compile says those, and a refusal says all of what is wrong.
 */
export function judgeDocument(document: GraviewDocument): Finding[] {
  const findings: Finding[] = [];
  const kinds = new Set(Object.keys(document.kinds));
  const acts = document.acts ?? {};
  const roles = new Set(document.roles ?? []);
  const hosted = hostedKindsOf(document);
  const relations = new Set(Object.entries(document.kinds).flatMap(([kind, spec]) => Object.keys(localEdges(spec.edges, hosted, kind))));
  // Relations to other apps' kinds (FR-171), and to kinds the host keeps: kept on the record that links, set by its edit, walked by name.
  const linkedHere = (kind: string, name: string) => linkedEdges(document.kinds[kind]?.edges, hosted, kind).has(name);
  const linkedAnywhere = (name: string) => Object.keys(document.kinds).some((kind) => linkedHere(kind, name));
  const parsed = <T>(parse: () => T): T | undefined => {
    try {
      return parse();
    } catch {
      return undefined;
    }
  };

  findings.push(...touchedReadsKept(document));
  // What a view's blocks say, name and are shaped as (Graview HQ feature:f-view-checks-off-the-page); the limits a view is drawn within (its depth, its size, a template's length) the compile says itself (`view-limits.ts`), once.
  const saidOnThePage = saidByTheLimits(viewLimits(document));
  findings.push(...validateViews(document).filter((finding) => !saidOnThePage(finding)));

  for (const [kind, spec] of Object.entries(document.kinds)) {
    const at = `kinds.${kind}`;
    // A glance may say a computed field: the surfaces that draw a glance work it out over the seat's graph (FR-83). And one of the four every record keeps (`touched.ts`).
    const computedHere = (name: string) => spec.computed !== undefined && Object.hasOwn(spec.computed, name);
    for (const field of spec.glance ?? []) {
      if (!spec.fields[field] && !computedHere(field) && !isTouchedField(field)) findings.push(error("glance-field", `${at}.glance`, `a glance at ${kind} is to say "${field}", and ${kind} has no field or computed field called that`, `use one of: ${[...Object.keys(spec.fields), ...Object.keys(spec.computed ?? {}), ...TOUCHED_FIELDS].join(", ")}`));
    }
    findings.push(...pageFieldFindings(kind, spec));
    // A kind nothing names its records by (Graview HQ feature:f-add-kind-asks-for-a-name-field).
    const unnamed = kindUnnamed(kind, spec);
    if (unnamed) findings.push(unnamed);
    for (const key of ["label", "describe"] as const) {
      const source = spec[key];
      // One that does not parse is the compile's to say.
      const parts = source ? parsed(() => parseTemplate(source)) : undefined;
      for (const part of parts ?? []) {
        if (!part.expr) continue;
        for (const name of analyzeExpr(part.expr).names) {
          if (spec.fields[name] || isTouchedField(name)) continue;
          // A computed field worked out from the record alone is said like a field; one that reads beyond it cannot be, with no graph in hand.
          if (computedHere(name)) {
            if (!workedOutAlone(spec, name)) findings.push(error("template-field", `${at}.${key}`, `${kind}'s ${name} is worked out from beyond the record, and a ${key} is said with no graph to read`, `show it in a view instead, or name a computed field worked out from ${kind}'s own fields`));
            continue;
          }
          findings.push(error("template-field", `${at}.${key}`, `${kind} has no field "${name}" for its ${key} to show`, key === "label" ? "a label can only show the record's own fields and what they work out" : undefined));
        }
      }
    }
    for (const [field, f] of Object.entries(spec.fields)) {
      if (f.default === undefined || f.type !== "enum") continue;
      // A choice that takes several (FR-233) starts as a list of its options; one that takes one, as one of them.
      const given = f.multiple ? (Array.isArray(f.default) ? f.default : [f.default]) : [f.default];
      const outside = given.find((one) => !f.options?.includes(String(one)));
      if (outside !== undefined || (!f.multiple && Array.isArray(f.default))) findings.push(error("default-option", `${at}.fields.${field}.default`, `"${String(outside ?? f.default)}" is not one of ${field}'s options`));
    }
  }

  for (const [name, rule] of Object.entries(document.rules ?? {})) {
    const at = `rules.${name}`;
    const spec = rule.over === "graph" ? undefined : document.kinds[rule.over];
    for (const key of ["when", "require"] as const) {
      const source = rule[key];
      const expr: Expr | undefined = source ? parsed(() => parseExpr(source)) : undefined;
      if (!expr) continue;
      const shape = analyzeExpr(expr, { linked: (one, bare) => (bare ? rule.over !== "graph" && linkedHere(rule.over, one) : linkedAnywhere(one)) });
      for (const n of shape.names) {
        if (rule.over === "graph") findings.push(error("rule-name", `${at}.${key}`, `"${n}" means nothing in a rule over the whole graph`, "name a kind in \"over\", or use all('kind')"));
        else if (spec && !spec.fields[n] && !isTouchedField(n) && !spec.edges?.[n] && spec.computed?.[n] === undefined) {
          const hyphenated = Object.keys(spec.edges ?? {}).find((e) => e.includes("-") && e.split("-").includes(n));
          findings.push(error("rule-name", `${at}.${key}`, `${rule.over} has no field or relation called "${n}"`, hyphenated ? `"${hyphenated}" reads as a subtraction in a rule; rename the relation to one camelCase word, like "${hyphenated.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())}"` : undefined));
        }
      }
      for (const e of shape.edges) if (!relations.has(e) && !linkedAnywhere(e)) findings.push(error("rule-edge", `${at}.${key}`, `"${e}" is not a relation any kind declares`));
      for (const k of shape.sweeps) {
        if (!kinds.has(k)) findings.push(error("rule-kind", `${at}.${key}`, `"${k}" is not a kind this document declares`));
        else if (rule.over !== "graph") findings.push(warning("rule-cost", `${at}.${key}`, `this rule looks at every ${k} for every ${rule.over}, which grows slowly as the app grows`, "walk a relation with out()/in() instead of all() where you can"));
      }
    }
    (rule.repairs ?? []).forEach((repair, i) => {
      if (!acts[repair.act] && !derivedActOf(repair.act) && !documentRelationActOf(repair.act, document.kinds)) findings.push(error("repair-act", `${at}.repairs.${i}.act`, `"${repair.act}" is not an act this document declares`, didYouMeanAct(repair.act, document)));
    });
  }

  // A kind that says who holds which role in which record: a relation to that record, one to the person, a field for the role (Graview HQ feature:f-sights-say-a-control-plane).
  for (const kind of Object.keys(document.kinds)) for (const problem of membershipProblems(document.kinds, kind)) findings.push(error(problem.code, `kinds.${kind}.${problem.key}`, problem.message, problem.fix));
  const policy = document.policy;
  if (!policy) return findings;
  // A grant or a sight names "visitor" for whoever never joined, never one of the declared roles.
  policy.grants.forEach((grant, i) => {
    if (grant.roles !== "*" && roles.size > 0) for (const r of grant.roles) if (r !== VISITOR_SEAT && !roles.has(r)) findings.push(error("grant-role", `policy.grants.${i}.roles`, `"${r}" is not one of the document's roles`));
    // A grant held in a record reads a membership kind of the record it is on, as a sight's does.
    for (const problem of grantHeldInProblems(document.kinds, grant)) findings.push(error(problem.code, `policy.grants.${i}.${problem.key}`, problem.message, problem.fix));
    for (const key of ["mutations", "propose"] as const) {
      const named = grant[key];
      if (named === undefined || named === "*") continue;
      // Binding an account to a person is refused by the compile itself (`grant-gives-binding`): a grant that names it gives nothing.
      for (const m of named) if (!isBindingAct(m) && !acts[m] && !derivedActOf(m) && !documentRelationActOf(m, document.kinds)) findings.push(error("grant-act", `policy.grants.${i}.${key}`, `"${m}" is not an act this document declares`, didYouMeanAct(m, document)));
    }
  });
  (policy.sees ?? []).forEach((sight, i) => {
    for (const k of sight.kinds) if (!kinds.has(k)) findings.push(error("sight-kind", `policy.sees.${i}.kinds`, `"${k}" is not a kind this document declares`));
    if (sight.roles !== "*" && roles.size > 0) for (const r of sight.roles) if (r !== VISITOR_SEAT && !roles.has(r)) findings.push(error("sight-role", `policy.sees.${i}.roles`, `"${r}" is not one of the document's roles`));
    // What it asks of what a record holds: a field each kind has, a relation it can follow, one that names the people (Graview HQ feature:f-sight-follows-record-state).
    for (const problem of sightConditionProblems(document.kinds, sight, policy.sees)) {
      const path = `policy.sees.${i}.${problem.key}`;
      findings.push(problem.severity === "note" ? { severity: "note", code: problem.code, path, message: problem.message, fix: problem.fix } : (problem.severity === "warning" ? warning : error)(problem.code, path, problem.message, problem.fix));
    }
  });
  return findings;
}

/*
 * WHEN A RECORD WAS MADE OR TOUCHED IS KEPT AS EACH SEAT MAY SEE IT
 * (`touched.ts`): a seat from whom a sight keeps anything is told none of
 * the four, so a rule, an act's condition or a computed value that reads
 * them cannot be judged for it. Said, not refused.
 */
function touchedReadsKept(document: GraviewDocument): Finding[] {
  const findings: Finding[] = [];
  const sights = (document.policy as { readonly sees?: readonly Record<string, unknown>[] } | undefined)?.sees ?? [];
  const keepsSomething = sights.some((sight) => sight["hide"] !== undefined || sight["fields"] !== undefined || sight["own"] !== undefined || sight["via"] !== undefined || sight["owner"] !== undefined) ||
    (sights.length > 0 && new Set(sights.flatMap((sight) => (Array.isArray(sight["kinds"]) ? (sight["kinds"] as string[]) : []))).size < Object.keys(document.kinds).length) ||
    // A declared role no sight names sees nothing at all.
    (sights.length > 0 && !sights.some((sight) => sight["roles"] === "*") && (document.roles ?? []).some((role) => !sights.some((sight) => Array.isArray(sight["roles"]) && (sight["roles"] as string[]).includes(role))));
  if (!keepsSomething) return findings;
  const parsedOr = (source: unknown): unknown => {
    if (typeof source !== "string") return undefined;
    try {
      return parseExpr(source);
    } catch {
      return undefined;
    }
  };
  // Every computed value and fact that reads them, however it reaches them: a warning may say too much, never too little.
  const sourceOf = (value: unknown): unknown => (typeof value === "string" ? value : (value as { readonly expr?: unknown } | undefined)?.expr);
  const computedShapes = new Map<string, { readonly computed: ReadonlyMap<string, unknown> }>([
    ...Object.entries(document.kinds).map(([kind, spec]) => [kind, { computed: new Map(Object.entries(spec.computed ?? {}).map(([name, value]) => [name, parsedOr(sourceOf(value))])) }] as const),
    ["", { computed: new Map(Object.entries((document as { readonly computed?: Record<string, unknown> }).computed ?? {}).map(([name, value]) => [name, parsedOr(sourceOf(value))])) }],
  ]);
  const touchedNames = namesReadingTouched(computedShapes);
  const readsKept = (source: unknown, path: string, what: string, template = false) => {
    if (typeof source !== "string") return;
    let parsed: unknown;
    try {
      parsed = template ? parseTemplate(source) : parseExpr(source);
    } catch {
      return;
    }
    if (readsTouchedThrough(parsed, touchedNames)) findings.push(warning("touched-read-kept", path, `${what} reads when a record was made or last touched, which a seat the policy keeps anything from is not told: it cannot be judged for that seat`, "judge by a field of the record's own, or keep nothing from the seats that act or read it"));
  };
  for (const [name, rule] of Object.entries(document.rules ?? {})) {
    for (const key of ["when", "require"] as const) readsKept((rule as Record<string, unknown>)[key], `rules.${name}.${key}`, `The rule "${name}"`);
    readsKept((rule as Record<string, unknown>)["says"], `rules.${name}.says`, `The rule "${name}"`, true);
  }
  for (const [at, job] of ((document as { readonly purpose?: { readonly jobs?: readonly Record<string, unknown>[] } }).purpose?.jobs ?? []).entries()) {
    readsKept(job["where"], `purpose.jobs.${at}.where`, `The job "${String(job["name"] ?? at)}"`);
    const by = typeof job["sort"] === "string" ? job["sort"] : (job["sort"] as { readonly by?: unknown } | undefined)?.by;
    readsKept(by, `purpose.jobs.${at}.sort`, `The job "${String(job["name"] ?? at)}"`);
  }
  for (const [name, act] of Object.entries(document.acts ?? {})) {
    const spec = act as Record<string, unknown>;
    readsKept(spec["allowedWhen"], `acts.${name}.allowedWhen`, `The act "${name}"`);
    readsKept(spec["refusal"], `acts.${name}.refusal`, `The act "${name}"`, true);
    // A value an effect works out (`{ expr }`), wherever in its effects it is.
    const exprsIn = (value: unknown, at: string): void => {
      if (value === null || typeof value !== "object") return;
      if (!Array.isArray(value) && typeof (value as { readonly expr?: unknown }).expr === "string") return readsKept((value as { readonly expr: string }).expr, at, `The act "${name}"`);
      for (const [key, inner] of Object.entries(value)) exprsIn(inner, `${at}.${key}`);
    };
    exprsIn(spec["effects"], `acts.${name}.effects`);
  }
  for (const [kind, spec] of Object.entries(document.kinds)) for (const [name, value] of Object.entries(spec.computed ?? {})) readsKept(sourceOf(value), `kinds.${kind}.computed.${name}`, `${kind}'s ${name}`);
  for (const [name, value] of Object.entries((document as { readonly computed?: Record<string, unknown> }).computed ?? {})) readsKept(sourceOf(value), `computed.${name}`, `The fact "${name}"`);
  return findings;
}
