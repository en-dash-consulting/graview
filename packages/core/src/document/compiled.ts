/*
 * From the barrel on purpose: a hosted page handed a compiled app imports
 * this file first, and imported from each file that holds them its names
 * split the page's first chunks differently, a third of a kilobyte more up
 * front (docs/hosted-page.md).
 */
import { ruleReach } from "./computed-reach.js";
import type { AnySchema } from "../schema/schema.js";
import { withRooms } from "../rooms/kind.js";
import { readTouched, TOUCHED_FIELDS } from "../graph/touched.js";
import {
  createSchema,
  defineInvariant,
  defineMutation,
  defineNode,
  edgeId,
  humanizeField,
  humanizeValue,
  RuleBudgetError,
  withArticle,
  type AnyGraphNode,
  type AnyMutationDefinition,
  type Brand,
  type GraphReader,
  type GraviewApp,
  type InvariantDefinition,
  type MutationContext,
  type Policy,
  type Repair,
  type Violation,
} from "../index.js";
import { refTo } from "../mutations/node-ref.js";
import type { HeldDay } from "../mutations/types.js";
import { mayKeepField, quotesKeptField } from "../permissions/sight.js";
import { ActRefusal } from "../refused.js";
import * as z from "../schema/zod.js";
import { fileSchema } from "../schema/files.js";
import { appLinkSchema } from "../schema/app-link.js";
import { hostedKindsOf, linkedEdges, localEdges, type LinkedReader } from "../schema/linked.js";
import { linkedSchema } from "../schema/linked-schema.js";
import { repeatKey, repeatSchema } from "../repeat.js";
import { geoKey, geoSchema } from "../geo.js";
import { markTyped, PHONE } from "../schema/typed-fields.js";
import { evaluateExpr, ExprBudgetError, ExprEvalError, GRAPH_FACTS, unreadSaid, type KindShape, type UnreadLink, type Value } from "./expr/evaluate.js";
import type { Expr } from "./expr/parse.js";
import { error, type Finding } from "./findings.js";
import type { EffectSpec, FieldSpec, GraviewDocument, KindSpec, SightSpec, ValueSpec } from "./schema.js";
import { formatValue, renderTemplate, type Money, type TemplatePart } from "./template.js";
import type { CoverPlan } from "./covers.js";
import { uncovered } from "./uncovered.js";
import { rememberDocument } from "./remembered.js";
import { isRecord, respellDocument } from "./respell.js";
import { asFormat2 } from "./upgrade-to-2.js";
import { moneyOf } from "./money-of.js";
import { WORDS_SAID } from "../words-said.js";
import { markAmount } from "../schema/amount-mark.js";
import { DATE_VALUE, ISO_DAY, isMoment, isoToday, TIME_OF_DAY } from "../days.js";
import type { HomeView, ViewSpecsByKind } from "./views.js";
import type { DerivesDeclaration } from "../keep-linked.js";
import { namedByName } from "./named.js";
import { plainData } from "../own.js";

/*
 * A COMPILED APP, HANDED TO THE PAGE (FR-123).
 *
 * Compiling a document is two halves. The first reads it — the format, its
 * upgrades, every reference and expression judged, every template and rule
 * parsed — and says what each act asks for and does. The second builds the
 * GraviewApp from that: zod schemas for the fields and arguments, and the
 * closures that run acts, judge rules and say labels.
 *
 * The first half's answer is plain data, `CompiledApp`, and this module is
 * the second half alone. `compileDocumentWithoutCheck` is the first half
 * then `build` — so a host that compiled a document on its server can hand
 * the page `serializeCompiled(compiled)` as JSON, and the page's `appFrom`
 * builds the same app without the reader, the validator, the expression
 * parser or the view checker. What stays is what an app needs to RUN in the
 * page: the field schemas the store validates with, the evaluator that
 * judges guards, rules, computed values and template parts, and the
 * template renderer that says labels and refusals.
 *
 * A compiled app is the host's own data, from its own server, and is
 * trusted as the document it was compiled from is: `appFrom` checks its
 * format and that its parts match its document, so a stale one cached from
 * another build is refused by name and the page compiles the document
 * instead, but it does not judge the document again.
 */

/** The format a compiled app says it is in; another is refused, never misread (docs/stability.md). */
export const COMPILED_FORMAT = "graview-compiled@1";

/**
 * What `replaces` means (FR-115): before the act connects, the subject's
 * links of these relations are severed — each at the subject's own end —
 * all but the link the act is making. Only an act's shorthand says it.
 */
export interface ReplaceEffect {
  readonly replace: readonly string[];
  /** The relation the act connects: its link to `$to` is the one kept. */
  readonly keep: string;
}

/**
 * What `setsLinked` means (Roadmap f-acts-update-linked): these fields set
 * on every record the subject is already linked to through the relation,
 * in the same change — each far record in turn the value's `$to`, its
 * expressions read standing on the subject. Only an act's shorthand says it.
 */
export interface LinkedSetEffect {
  readonly set: Readonly<Record<string, ValueSpec>>;
  /** The relation walked from the subject, from whichever end the declaration puts it on. */
  readonly through: string;
}

/** An effect as an act means it: one a document lists, or what a shorthand alone says. */
export type ActEffect = EffectSpec | ReplaceEffect | LinkedSetEffect;

/** One argument an act asks for: a field's value, a record of some kinds, or anything (a value set on a record of no known kind). */
export type ArgPlan =
  | { readonly field: FieldSpec; readonly optional: boolean; readonly required: boolean }
  | { readonly ref: readonly string[] | "*"; readonly required: boolean; /** The question it asks, where the declaration says one. */ readonly description?: string }
  | { readonly any: true; readonly required: false };

/** The argument of an act's that takes the record at the far end of what it ties, when it takes a `kind`: never its subject. */
export function farEndArg(args: readonly (readonly [string, ArgPlan])[], kind: string): string | undefined {
  return args.find(([name, arg]) => name !== SUBJECT_ARG && "ref" in arg && (arg.ref === "*" || arg.ref.includes(kind)))?.[0];
}

/** A relation, as every kind that declares it says it. */
export interface EdgePlan {
  readonly from: readonly string[];
  readonly to: readonly string[] | "*";
  readonly cardinality: "one" | "many";
}

export interface KindPlan {
  readonly label?: readonly TemplatePart[];
  readonly describe?: readonly TemplatePart[];
  /** Its computed fields, parsed, in declaration order. */
  readonly computed?: readonly (readonly [string, Expr])[];
  /** Those of them that work out a length of time, read from their parse as it was compiled (`durations.ts`): a face says them as durations. */
  readonly durations?: readonly string[];
  /** The fields a declared connection maps (`kept-in-step.ts`): its derived edit writes them whoever else does. */
  readonly keptInStep?: readonly string[];
  /** What it follows (Roadmap f-keep-linked): each field's value parsed, and the fields set from the source's own as they are. */
  readonly derives?: DerivesPlan;
}

/** A kind's `derives`, as the compile read it: the source's end of the relation, each value parsed, what goes back. */
export interface DerivesPlan {
  readonly from: string;
  readonly via: string;
  readonly sourceEnd: "from" | "to";
  readonly set: readonly (readonly [string, { readonly expr: Expr } | { readonly value: unknown }])[];
  readonly back: Readonly<Record<string, string>>;
}

export interface ActPlan {
  readonly title: string;
  readonly effects: readonly ActEffect[];
  /** In the order its form asks them. */
  readonly args: readonly (readonly [string, ArgPlan])[];
  readonly guard?: Expr;
  readonly refusal?: readonly TemplatePart[];
  /** Each `{ "expr": … }` value it sets, parsed, by its source. */
  readonly exprs: readonly (readonly [string, Expr])[];
  readonly destructive: boolean;
  /** Whether it loses nothing a person made: declared, or read off its effects (`lossesOf`). Absent from a compiled app made before it was said. */
  readonly losesNothing?: boolean;
  readonly idempotent: boolean;
  readonly creates: readonly string[];
  readonly connects: readonly string[];
  readonly severs: readonly string[];
  readonly writes: readonly string[];
  readonly writesOther: Readonly<Record<string, readonly string[]>>;
  readonly sets: Readonly<Record<string, string | number | boolean>>;
  /** Fields of its subject it stamps with the time it runs (`$now`, `$today`). */
  readonly stamps?: readonly string[];
  /** The to-one relations of the record it makes that it links as it makes it, each an optional argument of the same name, and the connect act each is judged as (Graview HQ feature:f-add-acts-take-links). */
  readonly linksMade?: Readonly<Record<string, string>>;
}

export interface RulePlan {
  readonly title: string;
  /** What must hold, parsed — or, for a coverage rule, nothing: `covers` says its walk. */
  readonly require?: Expr;
  /** A coverage rule's walk, each step with its direction resolved (Roadmap f-rule-covers-every). */
  readonly covers?: CoverPlan;
  readonly when?: Expr;
  readonly says?: readonly TemplatePart[];
}

/**
 * A DOCUMENT, COMPILED, AS DATA: JSON in and out, with no function in it.
 * `serializeCompiled` gives one; `appFrom` builds the app from one.
 */
export interface CompiledApp {
  readonly format: typeof COMPILED_FORMAT;
  /** The document as read: upgraded to the current format. */
  readonly document: GraviewDocument;
  /** What compiling it said — notes and warnings, never an error. */
  readonly findings: readonly Finding[];
  readonly kinds: Readonly<Record<string, KindPlan>>;
  /** The whole graph's facts (the document's top-level `computed`), parsed, in declaration order. */
  readonly facts?: readonly (readonly [string, Expr])[];
  readonly edges: readonly (readonly [string, EdgePlan])[];
  readonly acts: Readonly<Record<string, ActPlan>>;
  readonly rules: Readonly<Record<string, RulePlan>>;
  /** The brand as derived from the document's accent, when it has one. */
  readonly brand?: Brand;
  readonly viewSpecs?: ViewSpecsByKind;
  readonly home?: HomeView;
}

export interface CompiledDocument {
  readonly ok: true;
  readonly app: GraviewApp;
  readonly document: GraviewDocument;
  /** Notes and warnings — never errors, or this would not be ok. */
  readonly findings: readonly Finding[];
  /** Who sees which kinds — the policy's `sees`, as the document said it. */
  readonly sights: readonly SightSpec[] | undefined;
  readonly kinds: ReadonlyMap<string, KindShape>;
}

export interface RefusedDocument {
  readonly ok: false;
  readonly findings: readonly Finding[];
}

export interface AppFromOptions {
  /** The clock rules read as today(); injectable for tests. Unsaid, the date in the document's `brand.timeZone`, else the UTC date. */
  readonly today?: () => string;
}

export const SUBJECT_ARG = "id";

export const refName = (v: unknown): string | undefined => (typeof v === "string" && /^\$[A-Za-z][A-Za-z0-9]*$/.test(v) ? v.slice(1) : undefined);

/** What one of these is called, when the kind says nothing: the first required word-ish field. */
export function defaultLabelField(spec: KindSpec): string | undefined {
  const entries = Object.entries(spec.fields);
  /* Among the fields that could name it, one called `name` or `title` before a `label` (a release's record label) or anything else. */
  const first = (fits: readonly (readonly [string, KindSpec["fields"][string]])[]) => (["name", "title", "label"] as const).find((word) => fits.some(([n]) => n === word)) ?? fits[0]?.[0];
  return first(entries.filter(([, f]) => f.required && (f.type === "string" || f.type === "text"))) ?? first(entries.filter(([, f]) => f.type === "string"));
}

/*
 * A FIELD'S SCHEMA, in zod/mini (schema/zod.ts): a page that builds an app
 * in the browser pays for the checks it calls, not for classic zod whole
 * (FR-57). The checks, their messages and their definitions are the ones
 * classic's methods make.
 */
/**
 * THE KINDS WITHOUT THEIR NOTES (Graview HQ
 * feature:f-sights-say-a-control-plane): notes are the maintainers', kept
 * in the declaration and carried into nothing a running app holds. One
 * copy a declaration, so every rule shares it.
 */
const UNNOTED = new WeakMap<object, GraviewDocument["kinds"]>();
function unnotedKinds(kinds: GraviewDocument["kinds"]): GraviewDocument["kinds"] {
  const kept = UNNOTED.get(kinds);
  if (kept) return kept;
  const bare = <T extends object>(spec: T): T => {
    if (!("notes" in spec)) return spec;
    const { notes: _notes, ...rest } = spec as T & { notes?: unknown };
    return rest as T;
  };
  const made = Object.fromEntries(
    Object.entries(kinds).map(([name, spec]) => [
      name,
      bare({
        ...spec,
        fields: Object.fromEntries(Object.entries(spec.fields).map(([field, one]) => [field, bare(one)])),
        ...(spec.edges ? { edges: Object.fromEntries(Object.entries(spec.edges).map(([edge, one]) => [edge, bare(one)])) } : {}),
      }),
    ]),
  ) as GraviewDocument["kinds"];
  UNNOTED.set(kinds, made);
  return made;
}

export function fieldSchema(spec: FieldSpec, optional: boolean, money?: Money): z.ZodMiniType {
  let schema: z.ZodMiniType;
  switch (spec.type) {
    case "string":
    case "place":
      // A place is a line of words, drawn as a link to the reader's maps app.
      schema = z.string().check(z.maxLength(500));
      break;
    case "phone":
      schema = z.string().check(z.maxLength(40, { abort: true }), z.regex(PHONE, "a phone number"));
      break;
    case "text":
      schema = z.string().check(z.maxLength(20_000));
      // Prose written in Markdown (FR-180): the record's page draws it, every list says its start. The mark `schema/markdown.ts` reads, set here so a page's first chunk reaches no module a fetched one shares.
      if (spec.format) (z.defOf(schema) as Record<symbol, 1>)[Symbol.for("@graview/core:markdown")] = 1;
      break;
    case "number":
    case "integer":
    case "duration": {
      // Its range (FR-114) is the schema's: every form, tool and apply reads it from here. A duration is whole minutes, none less than none.
      const min = spec.min ?? (spec.type === "duration" ? 0 : undefined);
      const range = [
        ...(spec.type === "number" ? [] : [z.int()]),
        ...(min === undefined ? [] : [z.gte(min)]),
        ...(spec.max === undefined ? [] : [z.lte(spec.max)]),
        ...(spec.step === undefined ? [] : [z.multipleOf(spec.step)]),
      ];
      schema = range.length > 0 ? z.number().check(...range) : z.number();
      break;
    }
    case "boolean":
      schema = z.boolean();
      break;
    case "date":
      // A day, or a month or a year alone where no more is known (Roadmap f-partial-dates).
      schema = z.string().check(z.regex(DATE_VALUE, "a date like 2026-10-02, or a month (2016-05) or a year (2006) alone"));
      break;
    case "datetime":
      schema = z.string().check(z.refine(isMoment, "a date and time like 2026-10-02T14:30:00Z"));
      break;
    case "time":
      // A time of day with no day and no zone: the wall's, wherever it is read.
      schema = z.string().check(z.regex(TIME_OF_DAY, "a time of day like 15:00"));
      break;
    case "enum":
      schema = z.enum(spec.options as [string, ...string[]]);
      // A choice that takes several of its options (FR-233): a list of them, each at most once.
      if (spec.multiple) schema = z.array(schema).check(z.maxLength(spec.options!.length));
      break;
    case "list":
      schema = z.array(spec.of === "number" ? z.number() : spec.of === "date" ? z.string().check(z.regex(ISO_DAY)) : spec.of === "image" || spec.of === "video" || spec.of === "file" ? fileSchema(spec.of) : z.string().check(z.maxLength(500))).check(z.maxLength(200));
      break;
    case "image":
    case "video":
    case "file":
      schema = fileSchema(spec.type);
      break;
    case "app-link":
      // Another app's address (FR-171): the host's `resolveApp` says what it is called.
      schema = appLinkSchema();
      break;
    case "url":
      schema = z.url();
      break;
    case "email":
      schema = z.email();
      break;
  }
  // A phone, a place and a duration say so, for a face to say and link each. A number shown as a duration IS one: whole minutes, said, typed and told to a model as the duration type is.
  const numeric = spec.type === "number" || spec.type === "integer";
  markTyped(schema, numeric && spec.format === "duration" ? "duration" : spec.type);
  // Typed together or written whole, where the field says (Roadmap f-collab-text): the mark `schema/collaborative.ts` reads.
  if (spec.collaborative !== undefined && (spec.type === "text" || spec.type === "string")) (z.defOf(schema) as Record<symbol, 0 | 1>)[Symbol.for("@graview/core:collaborative")] = spec.collaborative ? 1 : 0;
  // Where its value came from (Roadmap f-field-cites-marker): the mark `schema/cites.ts` reads.
  if (spec.cites !== undefined) (z.defOf(schema) as Record<symbol, string>)[Symbol.for("@graview/core:cites")] = spec.cites;
  if (spec.description) schema = schema.check(z.describe(spec.description));
  // What a number is said as — money in the app's currency, a percent, a measure — read by every face, every form and every tool.
  if (numeric && (spec.format === "money" || spec.format === "percent" || (!spec.format && spec.unit))) markAmount(schema, { ...money, ...(spec.format ? { format: spec.format } : {}), ...(spec.unit ? { unit: spec.unit } : {}), ...(spec.places === 0 ? { places: 0 as const } : {}) });
  return optional ? z.optional(schema) : schema;
}

/** A call naming a record that is not there: the call as sent is wrong (`invalid`), not the act. */
const noRecord = (id: string): never => {
  throw new ActRefusal(`there is no record "${id}"`, "invalid");
};

/** A document act writing one of the framework's own marks (`$archived`, `$seat`): refused, whatever the checker let by. */
const marks = (fields: Readonly<Record<string, unknown>>): void => {
  const mark = Object.keys(fields).find((field) => field.startsWith("$"));
  if (mark !== undefined) throw new ActRefusal(`"${mark}" is the framework's own mark, not a field: no act can set it`, "invalid");
};

// A record an act may be handed or not (Roadmap f-optional-record-input-in-create) is an optional reference: its picker offers an empty choice.
const refArg = (arg: Extract<ArgPlan, { ref: unknown }>): z.ZodMiniType => {
  const ref = arg.description ? refTo(arg.ref).check(z.describe(arg.description)) : refTo(arg.ref);
  return arg.required ? ref : z.optional(ref);
};
const argSchema = (arg: ArgPlan, money: Money): z.ZodMiniType => ("field" in arg ? fieldSchema(arg.field, arg.optional, money) : "ref" in arg ? refArg(arg) : z.optional(z.unknown()));

/*
 * An act's own refusal is the framework's typed one (FR-110), which a host
 * shows rather than calling it a failure. Its condition, and a value it
 * could not work out, are `refused` (FR-119); a call naming what is not
 * there, or a subject of the wrong kind, says `invalid` — the call as sent.
 */

/** The compiled app each app was built from, so it can be handed on. */
const PLANS = new WeakMap<object, CompiledApp>();

/**
 * A compiled document as JSON-safe data, for a host to hand its pages: the
 * app minus its functions, every expression and template already parsed.
 * `appFrom` builds the same app from it. The findings are the ones this
 * compile said — `compileDocument`'s, checker and all, when that compiled it.
 */
export function serializeCompiled(compiled: CompiledDocument): CompiledApp {
  const plan = PLANS.get(compiled.app);
  if (!plan) throw new Error("this app was not compiled from a document: serializeCompiled takes what compileDocument, compileDocumentWithoutCheck or appFrom returned");
  // As plain data, as JSON is: a host may hand it across a Workers RPC call as well as a page.
  return plainData({ ...plan, findings: [...compiled.findings] });
}

/**
 * A compiled app an older build made carries its document as that build read
 * it, format 1 among them: read in format 2, as `compileDocument` reads one,
 * so its views are where this build reads them; and a format-1 document a
 * host hands beside the app it compiled of it is read so too, as one
 * document (`appFromOrCompile`). The step imports nothing, so the page pays
 * for no schema.
 */
export { asFormat2 };

const sameNames = (a: Readonly<Record<string, unknown>> | undefined, b: unknown) => isRecord(b) && Object.keys(a ?? {}).length === Object.keys(b).length && Object.keys(a ?? {}).every((name) => Object.hasOwn(b, name));

/**
 * The app a compiled document describes, built in the page without the
 * compiler (FR-123). `compiled` is what the host's server made with
 * `serializeCompiled`, read back from JSON. Another format, or parts that do
 * not match their document, is refused with a finding — `compiled-format`
 * or `compiled-shape` — and the page compiles the document instead.
 */
export function appFrom(compiled: unknown, options: AppFromOptions = {}): CompiledDocument | RefusedDocument {
  const format = isRecord(compiled) ? compiled["format"] : undefined;
  if (format !== COMPILED_FORMAT) {
    return { ok: false, findings: [error("compiled-format", "format", format === undefined ? "this is not a compiled Graview app" : `this compiled app is ${JSON.stringify(format)}, and this build reads ${COMPILED_FORMAT}`, "compile the document instead")] };
  }
  /*
   * Its document is read as this build spells it (FR-134): a compiled app an
   * older build made carries the document as that build read it, and 0.1.15
   * read a setting's `honored` under its old name.
   */
  const handed = compiled as unknown as CompiledApp;
  const respelled = asFormat2(respellDocument(handed.document as GraviewDocument | undefined).document);
  // Its tables of names hold only what it declares, as a compile reads them.
  const document = isRecord(respelled) && isRecord((respelled as { kinds?: unknown }).kinds) ? namedByName(respelled as GraviewDocument) : respelled;
  const plan: CompiledApp = document === handed.document ? handed : { ...handed, document: document as GraviewDocument };
  const whole =
    isRecord(document) &&
    typeof document.name === "string" &&
    isRecord(document.kinds) &&
    sameNames(document.kinds, plan.kinds) &&
    sameNames(document.acts, plan.acts) &&
    sameNames(document.rules, plan.rules) &&
    Array.isArray(plan.edges) &&
    Array.isArray(plan.findings);
  const torn = { ok: false as const, findings: [error("compiled-shape", "", "this compiled app's parts do not match its document", "compile the document instead")] };
  if (!whole) return torn;
  // One torn on its way — a plan that is not there, a list that is not one — is refused as torn, never thrown out of the page.
  try {
    return build(plan, options);
  } catch {
    return torn;
  }
}

/** The app, from a compiled document: the second half of compiling one, and all of `appFrom`. */
export function build(plan: CompiledApp, options: AppFromOptions = {}): CompiledDocument {
  const { document } = plan;
  // The day is the app's: the date in its `brand.timeZone`, never the server's or the reader's (Roadmap f-app-time-zone).
  const zone = document.brand?.timeZone;
  const today = options.today ?? (() => isoToday(zone));
  /*
   * ONE ACT READS ONE CLOCK: where the store held a day for it
   * (`holdRulesDay`), its `$today` is the app's day at the instant held and
   * its `$now` (and the language's `now()`) that instant, on every run of it
   * and for every kind that follows what it changed; else the clock, as read.
   */
  const clockOf = (held: HeldDay | undefined): { readonly day: string; readonly now?: string } =>
    held ? { day: options.today ? options.today() : isoToday(zone, held.at), now: new Date(held.at).toISOString() } : { day: today() };
  // And so are the locale a value the language says is said in and the clock it builds a moment on (`format`, `datetime`): the app's, never the reader's.
  const saying = { ...(document.brand?.locale ? { locale: document.brand.locale } : {}), ...(zone ? { timeZone: zone } : {}) };
  const edges = new Map<string, EdgePlan>(plan.edges.map(([name, edge]) => [name, edge]));
  // A relation from a kind kept here to kinds the host keeps is a link kept on the record, as one to another app is (Graview HQ feature:f-host-backed-kinds).
  const hosted = hostedKindsOf(document);
  const shapes = new Map<string, KindShape>();
  for (const [kind, spec] of Object.entries(document.kinds)) {
    const computed = plan.kinds[kind]?.computed;
    const linked = linkedEdges(spec.edges, hosted, kind);
    const choices = new Map(Object.entries(spec.fields).flatMap(([name, f]) => (f.type === "enum" ? [[name, f.optionLabels ?? {}] as const] : [])));
    // What cites each cited field (Roadmap f-field-cites-marker), which `uncited(…)` reads.
    const cites = new Map(Object.entries(spec.fields).flatMap(([name, f]) => (f.cites ? [[name, f.cites] as const] : [])));
    // Its date and time fields, which read as none where they hold no moment (`moment-from-before.ts`).
    const moments = new Set(Object.entries(spec.fields).flatMap(([name, f]) => (f.type === "datetime" ? [name] : [])));
    shapes.set(kind, {
      fields: new Set([...Object.keys(spec.fields), ...linked.keys(), ...TOUCHED_FIELDS]),
      edges: new Map(Object.entries(localEdges(spec.edges, hosted, kind)).map(([name, e]) => [name, e.cardinality ?? "many"])),
      ...(computed ? { computed: new Map(computed) } : {}),
      ...(linked.size > 0 ? { linked } : {}),
      ...(choices.size > 0 ? { choices } : {}),
      ...(cites.size > 0 ? { cites } : {}),
      ...(moments.size > 0 ? { moments } : {}),
    });
  }
  // No record is of the whole graph's shape: it is its facts alone.
  if (plan.facts) shapes.set(GRAPH_FACTS, { computed: new Map(plan.facts) } as Partial<KindShape> as KindShape);
  // What `{x | money}` says in a label, a sentence or a refusal: the app's currency and locale (FR-100).
  const money = moneyOf(document);
  /*
   * WHAT A KIND FOLLOWS (Roadmap f-keep-linked), as the store keeps it:
   * each value read standing on the source record, `to` the record that
   * follows it. One that cannot be worked out is left as it is.
   */
  const following = (plan: DerivesPlan): DerivesDeclaration => ({
    from: plan.from,
    via: plan.via,
    sourceEnd: plan.sourceEnd,
    back: plan.back,
    fields: plan.set.map(([field]) => field),
    values(graph, source, derived, held) {
      const values: Record<string, unknown> = {};
      const clock = clockOf(held);
      for (const [field, value] of plan.set) {
        if ("value" in value) values[field] = value.value ?? undefined;
        else {
          try {
            const worked = evaluateExpr(value.expr, { graph, subject: source, kinds: shapes, bindings: { to: derived }, today: clock.day, ...(clock.now ? { now: clock.now } : {}), ...saying });
            // A value a field holds: a record or a set of them is not one; nothing clears it, as no field holds null.
            if (worked === null) values[field] = undefined;
            else if (typeof worked !== "object" || Array.isArray(worked)) values[field] = worked;
          } catch (e) {
            if (!(e instanceof ExprEvalError)) throw e;
          }
        }
      }
      return values;
    },
  });

  // ── kinds ────────────────────────────────────────────────────────────────
  // Each kind's defaults: what a record is made with before an act sets anything.
  const madeAs = new Map<string, Record<string, unknown>>();
  const definitions = Object.entries(document.kinds).map(([kind, spec]) => {
    const shape: Record<string, z.ZodMiniType> = {};
    for (const [field, f] of Object.entries(spec.fields)) {
      shape[field] = fieldSchema(f, !f.required, money);
      // How a date repeats, kept beside it (`repeat.ts`); none (null) when it no longer does.
      if (f.repeats) shape[repeatKey(field)] = z.optional(repeatSchema());
      // Where a place is, as the host found it (`geo.ts`): kept beside its words, never typed.
      if (f.type === "place") shape[geoKey(field)] = z.optional(geoSchema());
    }
    /*
     * A RELATION TO ANOTHER APP'S KINDS (FR-171) is kept on the record that
     * links, under the relation's name — `house:h1`, or a list — so its edit,
     * undo, history and sight are the record's own, and the far app is
     * never written. Never required: a record is made before it is linked.
     */
    for (const [name, relation] of linkedEdges(spec.edges, hosted, kind)) shape[name] = z.optional(linkedSchema(relation));
    const { label: labelParts, describe: describeParts, durations } = plan.kinds[kind] ?? {};
    const computed = Object.entries(spec.computed ?? {}).map(([name, field]) => [name, typeof field === "string" ? { expr: field } : field] as const);
    // A computed field's words are said like a field's: its label, where it has one.
    /* A field called `label` the kind is not named by is an ordinary field, said as "Label" rather than as the record's name. */
    const ordinaryLabel = Object.hasOwn(spec.fields, "label") && !spec.fields["label"]!.label && !/\{\s*label\b/.test(spec.label ?? `{${defaultLabelField(spec) ?? ""}}`);
    const labels = Object.fromEntries([
      ...(ordinaryLabel ? [["label", "Label"] as const] : []),
      ...Object.entries(spec.fields).filter(([, f]) => f.label).map(([n, f]) => [n, f.label!]),
      ...computed.filter(([, c]) => c.label).map(([n, c]) => [n, c.label!]),
    ]);
    const named = Object.keys(labels).length > 0;
    /*
     * A CHOICE SAID BY ITS OPTION'S LABEL (Roadmap f-option-labels): an enum
     * field's `optionLabels`, else the option's id spoken ("state-sponsored"
     * is "State sponsored"), on every face that says a value — a card, a
     * page, a form's picker, a group's heading, a change in Activity.
     */
    const optionLabeled = Object.entries(spec.fields).filter(([, f]) => f.type === "enum" && ((f.optionLabels && Object.keys(f.optionLabels).length > 0) || f.multiple));
    // A choice that takes several (FR-233) says each option it holds by its label, in one line: "CTO, QA".
    const optionWords = (f: FieldSpec) => (value: unknown): string => (typeof value === "string" && f.optionLabels && Object.hasOwn(f.optionLabels, value) ? f.optionLabels[value]! : humanizeValue(String(value)));
    const format = Object.fromEntries(optionLabeled.map(([n, f]) => [n, f.multiple ? (value: unknown) => (Array.isArray(value) ? value.map(optionWords(f)).join(", ") : optionWords(f)(value)) : optionWords(f)]));
    const formatted = optionLabeled.length > 0;
    // Defaults stay out of the zod schema (hydration must not invent values) and ride beside it, for a repair to read.
    const defaults = Object.fromEntries(Object.entries(spec.fields).filter(([, f]) => f.default !== undefined).map(([n, f]) => [n, f.default]));
    madeAs.set(kind, defaults);
    // The fields no two of its records share, by field, as the kind declares them (`unique.ts`).
    const unique = Object.fromEntries(Object.entries(spec.fields).flatMap(([n, f]) => (f.unique !== undefined ? [[n, f.unique === true || (f.unique.asWritten === undefined && f.unique.within === undefined) ? true : { ...(f.unique.asWritten ? { asWritten: true as const } : {}), ...(f.unique.within !== undefined ? { within: f.unique.within } : {}) }] as const] : [])));
    // A relation as the kind declares it, less the name it had in the version before, which is the migration's.
    const edgeDecls = Object.fromEntries(Object.entries(localEdges(spec.edges, hosted, kind)).map(([n, { renamedFrom: _, notes: _notes, ...e }]) => [n, e]));
    // What the definition says as the document says it, where it is said.
    const fieldAliases = Object.entries(spec.fields).flatMap(([n, f]) => (f.aliases ? [[n, f.aliases] as const] : []));
    const said = <K extends "plural" | "noun" | "aliases" | "description" | "figure" | "fieldRoles" | "lifecycle" | "people" | "mentionable" | "persona">(key: K) => (spec[key] ? { [key]: spec[key] } : {});
    const definition = defineNode(kind, {
      fields: z.object(shape) as never,
      edges: edgeDecls,
      ...said("plural"),
      ...said("noun"),
      ...said("aliases"),
      // Other words for its fields (Roadmap f-learned-suggestions), by field.
      ...(fieldAliases.length > 0 ? { fieldAliases: Object.fromEntries(fieldAliases) } : {}),
      ...said("description"),
      ...(labelParts ? { label: (node: { id: string }) => renderTemplate(labelParts, { node: node as AnyGraphNode, kinds: shapes, today: today(), money }) || node.id } : {}),
      ...(describeParts ? { describe: (node: { id: string }) => renderTemplate(describeParts, { node: node as AnyGraphNode, kinds: shapes, today: today(), money }) } : {}),
      ...said("lifecycle"),
      ...said("figure"),
      ...said("fieldRoles"),
      ...said("people"),
      ...said("mentionable"),
      ...said("persona"),
      archives: spec.archives,
      ...(spec.tidying ? { tidying: spec.tidying } : {}),
      // Kept by the host, not here (Graview HQ feature:f-host-backed-kinds): no derived edit, create or remove.
      ...(spec.host !== undefined ? { host: spec.host } : {}),
      // Page copy, changed by the roles it names through its derived edit (Graview HQ feature:f-site-starter-and-site-mode).
      ...(spec.content ? { content: { editableBy: [spec.content.editableBy].flat() } } : {}),
      // As the document says them, each the compile read as a length of time saying `as: "duration"` (`durations.ts`).
      ...(computed.length > 0 ? { computed: Object.fromEntries(computed.map(([n, c]) => [n, workedOutAs(c, durations?.includes(n) ?? false, money) ?? spec.computed![n]])) } : {}),
      ...(named || formatted || spec.glance || spec.page
        ? { display: { ...(named ? { labels } : {}), ...(formatted ? { format } : {}), ...(spec.glance ? { glance: [...spec.glance] } : {}), ...(spec.page ? { page: spec.page } : {}) } }
        : {}),
      ...(Object.keys(defaults).length > 0 ? { defaults } : {}),
      ...(Object.keys(unique).length > 0 ? { unique } : {}),
      // The fields a declared connection maps, which its derived edit writes whoever else does.
      ...(plan.kinds[kind]?.keptInStep ? { keptInStep: plan.kinds[kind].keptInStep } : {}),
      // What it follows (Roadmap f-keep-linked): each value read standing on the source, `to` this record; the store keeps them in step.
      ...(plan.kinds[kind]?.derives ? { derives: following(plan.kinds[kind].derives) } : {}),
    } as never);
    // What its records are read by, as words: what a port's words index is kept under.
    WORDS_SAID.set(definition as object, JSON.stringify([spec, money ?? null]));
    return definition;
  });
  const schema = createSchema(definitions as never, document.computed);

  function labelFor(node: AnyGraphNode): string {
    const definition = (schema as unknown as { tryDefinition(kind: string): { label?: (n: unknown) => string } | undefined }).tryDefinition(node.kind);
    return definition?.label?.(node) ?? node.id;
  }

  // ── acts ─────────────────────────────────────────────────────────────────
  /** A record of a kind as it is made: its defaults, before what an act sets. */
  const blank = (kind: string): Record<string, unknown> => ({ id: "", kind, ...madeAs.get(kind) });
  const mutations: AnyMutationDefinition[] = [];
  for (const [name, act] of Object.entries(document.acts ?? {})) {
    const planned = plan.acts[name]!;
    const { title, effects, guard, refusal, destructive, losesNothing, idempotent, creates, connects, severs, writes, writesOther, sets, stamps, linksMade } = planned;
    /*
     * WHAT A SEAT TOLD NONE OF A RECORD'S FOUR CANNOT BE JUDGED BY
     * (`toldTouches`): whether a judgment read one, by any route, is known as
     * it is made, not guessed from what it says. For such a seat, a condition,
     * its refusal or a value an act works out that read one is refused.
     */
    const untoldBy = (graph: GraphReader): boolean => (graph as { readonly toldTouches?: boolean }).toldTouches === false;
    const unjudged = (subject: AnyGraphNode | null) => `"${title}" asks when ${subject ? labelFor(subject) : "a record"} was made or last changed, which is not said to you here, so it cannot be judged for you`;
    /** What `run` worked out, and whether it read one of the four, for a seat told none of them; any other seat is never asked. */
    /*
     * AN ACT NEVER JUDGED, NOR WORKED OUT, FROM TEXT NOT HERE YET (Graview HQ
     * feature:f-page-keeps-its-copy): a condition or a value that reads text
     * whose whole has not arrived waits for it, refused in the words the
     * store refuses a write over it in, never judged on its first words.
     */
    const stillLoading = (): never => {
      throw new ActRefusal("That text has not finished loading here yet. Try again in a moment.");
    };
    const tracked = <T>(graph: GraphReader, run: (onTouched?: () => void) => T): { readonly value: T; readonly touched: boolean } => {
      if (!untoldBy(graph)) return { value: run(), touched: false };
      let touched = false;
      const value = run(() => (touched = true));
      return { value, touched };
    };
    // What it carries to the records linked to its subject, by relation (Roadmap f-acts-update-linked): the store judges each far record's own edit.
    const writesLinked: Record<string, readonly string[]> = {};
    for (const e of effects) if ("through" in e) writesLinked[e.through] = [...new Set([...(writesLinked[e.through] ?? []), ...Object.keys(e.set)])];
    const args = new Map(planned.args);
    const shape: Record<string, z.ZodMiniType> = {};
    for (const [arg, a] of args) shape[arg] = argSchema(a, money);
    const subjectKinds: readonly string[] = [act.on ?? []].flat();
    const exprs = new Map(planned.exprs);
    /*
     * WHAT A CREATING ACT MADE, BY ITS OWN LABEL. With no subject, the line
     * the log keeps took the first string argument, which is whatever the
     * caller happened to send first: "Add a feature: framework" for a
     * feature named in another field. The first record the act creates is
     * labeled from the arguments its fields are set from.
     */
    const creation = effects.find((e): e is Extract<ActEffect, { create: string }> => "create" in e);
    /**
     * THE ACT'S CONDITION ON ITS RECORD, AND THE WORDS IT REFUSES IN: one
     * judgment, which `apply` throws on and the act hands as its `condition`,
     * so the two cannot say different things. Undefined where it holds.
     */
    const refusedBy = (graph: GraphReader, subject: AnyGraphNode, bindings: Record<string, Value>, day: string = today(), now?: string): string | undefined => {
      let allowed: { readonly value: Value; readonly touched: boolean };
      try {
        allowed = tracked(graph, (onTouched) => evaluateExpr(guard!, { graph, subject, kinds: shapes, bindings, args: bindings, today: day, ...(now ? { now } : {}), ...saying, onHeld: stillLoading, ...(onTouched ? { onTouched } : {}) }));
      } catch (e) {
        if (e instanceof ExprEvalError) throw new ActRefusal(`"${title}" could not be judged: ${e.sentence}`);
        throw e;
      }
      // A condition that read when a record was made or touched, for a seat told none of them: it cannot be judged here, and says so.
      if (allowed.touched) return unjudged(subject);
      if (allowed.value === true) return undefined;
      const plain = `"${title}" is not allowed for ${labelFor(subject)} right now`;
      if (!refusal) return plain;
      // Its words, unless what they say is one of the four a seat told none of them is not told.
      const said = tracked(graph, (onTouched) => renderTemplate(refusal, { node: subject, kinds: shapes, graph, bindings, args: bindings, today: day, money, ...(onTouched ? { onTouched } : {}) }));
      return said.touched ? plain : said.value;
    };
    /** What an effect's value is, as the act works it out: an expression, a literal (`$$` saying one `$`), the time or an argument. */
    const valueOf = (value: ValueSpec, bindings: Record<string, unknown>, graph: GraphReader, subject: AnyGraphNode | null = null, day: string = today(), now?: string): unknown => {
      if (isRecord(value) && "expr" in value) {
        const worked = tracked(graph, (onTouched) => evaluateExpr(exprs.get(value.expr)!, { graph, subject, kinds: shapes, bindings: bindings as Record<string, Value>, args: bindings as Record<string, Value>, today: day, ...(now ? { now } : {}), ...saying, onHeld: stillLoading, ...(onTouched ? { onTouched } : {}) }));
        // A value worked out from one of the four, by an actor told none of them: refused, so it is never written where others read it.
        if (worked.touched) throw new ActRefusal(unjudged(subject));
        return worked.value;
      }
      const ref = refName(value);
      return ref === undefined ? (typeof value === "string" && value.startsWith("$$") ? value.slice(1) : value) : ref === "now" ? (now ?? new Date().toISOString()) : ref === "today" ? day : bindings[ref];
    };
    /*
     * Labeled as it would be made: its defaults, then what the act sets (the review before 0.1.27).
     * THEN THE REST IT WAS GIVEN (FR-169), as the record says them: "Add a revenue stream: nascent"
     * was read as a stream called nascent, by the person and then by the model.
     */
    const madeLabel = (input: Record<string, unknown>, graph: GraphReader): string => {
      if (!creation) return "";
      const fields = document.kinds[creation.create]!.fields;
      const node = blank(creation.create);
      const given: string[] = [];
      for (const [field, value] of Object.entries(creation.set ?? {})) {
        try {
          node[field] = valueOf(value, input, graph) ?? node[field];
        } catch {
          // A value that cannot be worked out here is left unsaid: the act refuses it in its own words.
        }
        const arg = refName(value);
        // Every field it sets is one of the kind's: the reader refused any other (`act-field`).
        if (arg && input[arg] !== undefined) given.push(field);
      }
      const label = labelFor(node as unknown as AnyGraphNode).trim();
      // Said once: what the label already says, a no, a long text and a sentence held in a string (over 40 characters, or words ending in a stop that is not an abbreviation's, "Inc." or "U.S.") are not said again.
      const rest = given
        .filter((field) => node[field] !== false && fields[field]!.type !== "text" && !(/[^]{41}/.test(node[field] as string) || (/ .*[.!?]$/.test(node[field] as string) && !/[ .][A-Z]\w{0,3}\.$/.test(node[field] as string))) && labelFor({ ...node, [field]: undefined } as unknown as AnyGraphNode).trim() === label)
        .map((field) => (node[field] === true ? (fields[field]!.label ?? humanizeField(field)) : formatValue(node[field] as Value, fields[field]!.format as never, today(), [], money)));
      return label && rest.length > 0 ? `${label} (${rest.join(", ")})` : label;
    };

    mutations.push(
      defineMutation(name, {
        input: z.object(shape) as never,
        title,
        ...(act.description ? { description: act.description } : {}),
        ...(act.fromTheOtherEnd ? { fromTheOtherEnd: act.fromTheOtherEnd } : {}),
        ...(args.has(SUBJECT_ARG) ? { subject: { kinds: subjectKinds.length > 0 ? subjectKinds : "*", arg: SUBJECT_ARG } } : {}),
        ...(destructive ? { destructive: true } : {}),
        ...(losesNothing !== undefined ? { losesNothing } : {}),
        ...(idempotent ? { idempotent: true } : {}),
        ...(JSON.stringify(act).includes('"$me"') ? { doneAsMe: true as const } : {}),
        ...(creates.length > 0 ? { creates } : {}),
        ...(connects.length > 0 ? { connects } : {}),
        ...(severs.length > 0 ? { severs } : {}),
        // Said even when empty (FR-110): a document act's writes are read off it, so nothing guesses them from its arguments' names.
        writes,
        ...(Object.keys(writesOther).length > 0 ? { writesOther } : {}),
        ...(Object.keys(writesLinked).length > 0 ? { writesLinked } : {}),
        ...(Object.keys(sets).length > 0 ? { sets } : {}),
        ...(stamps && stamps.length > 0 ? { stamps } : {}),
        ...(linksMade && creation ? { linksMade: { kind: creation.create, acts: linksMade } } : {}),
        // Its condition, judged on a record without the call's arguments: what lends typing into a field it writes (`type-text`).
        ...(guard
          ? {
              allowedOn: (graph: GraphReader, id: string) => {
                const subject = graph.getNode(id);
                if (!subject || (subjectKinds.length > 0 && !subjectKinds.includes(subject.kind))) return false;
                try {
                  const allowed = tracked(graph, (onTouched) => evaluateExpr(guard, { graph, subject, kinds: shapes, bindings: {}, today: today(), ...saying, onHeld: stillLoading, ...(onTouched ? { onTouched } : {}) }));
                  return !allowed.touched && allowed.value === true;
                } catch {
                  return false;
                }
              },
              // Its condition as data, and the one judgment `apply` throws on: what `mayRun` (`@graview/core/seat`) asks of part of a call.
              condition: { expr: guard, refusedBy },
            }
          : {}),
        describe: (input: Record<string, unknown>, graph: GraphReader) => {
          const subject = typeof input[SUBJECT_ARG] === "string" ? graph.getNode(input[SUBJECT_ARG] as string) : undefined;
          // Never the first string it was handed (FR-169): that was a stream's maturity read as its name.
          const what = subject ? labelFor(subject) : madeLabel(input, graph);
          return what ? `${title}: ${what}` : title;
        },
        // The host's act (Graview HQ feature:f-host-backed-kinds): who may run it, and what to ask the host. Its records are not kept here.
        ...(act.host !== undefined ? { host: act.host, hostKind: [act.on ?? act.creates ?? []].flat()[0], ...(act.by ? { by: act.by } : {}) } : {}),
        apply(context: MutationContext<never>, input: Record<string, unknown>) {
          // Nothing here does the host's act: a store with no host for it refuses it before this, and this refuses it too.
          if (act.host !== undefined) throw new ActRefusal(`"${title}" changes records the host keeps, and none are kept here`);
          const graph = context.graph as unknown as GraphReader;
          // The app's day at the instant the store held one for the act (`holdRulesDay`), on every run of it, else its clock now, read once: its `$today`, its condition and what it carries read that day.
          const { day, now } = clockOf(context.heldDay);
          const subjectId = typeof input[SUBJECT_ARG] === "string" ? (input[SUBJECT_ARG] as string) : undefined;
          const subject = subjectId ? graph.getNode(subjectId) : undefined;
          if (subjectId && !subject) noRecord(subjectId);
          if (subject && subjectKinds.length > 0 && !subjectKinds.includes(subject.kind)) throw new ActRefusal(`"${title}" acts on ${subjectKinds.join(" or ")}, not on ${withArticle(subject.kind)}`, "invalid");
          const bindings: Record<string, Value> = {};
          for (const [k, v] of Object.entries(input)) if (v !== undefined) bindings[k] = v as Value;
          /*
           * AN ARGUMENT LEFT OUT IS ITS DEFAULT to what the act's condition
           * reads and to a record the act makes; a field it sets on a record
           * already there from an argument left out stays as it stands.
           */
          const defaulted: Record<string, Value> = { ...bindings };
          for (const [k, a] of args) if (defaulted[k] === undefined && "field" in a && a.field.default !== undefined) defaulted[k] = a.field.default as Value;
          if (guard && subject) {
            const no = refusedBy(graph, subject, defaulted, day, now);
            if (no !== undefined) throw new ActRefusal(no);
          }
          const made = new Map<string, string>();
          // A record is there when the graph has it or this act has just made it.
          const there = (id: string) => graph.has(id) || [...made.values()].includes(id);
          /*
           * A LINK IS SEVERED ONCE (FR-156). Every effect reads the graph as
           * it stood before the act, so `replaces` and a cardinality-one
           * connect each found the record's old link and each planned its
           * removal; the store refused the second, and the act with it.
           */
          const severed = new Set<string>();
          const sever = (edge: { readonly kind: string; readonly from: string; readonly to: string }) => {
            const key = edgeId(edge);
            if (severed.has(key)) return;
            severed.add(key);
            context.removeEdge(edge);
          };
          /*
           * A FIELD SET TO A LITERAL NULL IS CLEARED (Roadmap f-act-clears-optional-field):
           * an optional one loses its value — `undefined` is what a patch
           * removes a key with — and a required one is refused, by its name.
           * A value worked out to null (an argument not given, `first()` of
           * nothing) is not a clearing, and is judged by the store as before.
           */
          const cleared = (kind: string | undefined, field: string, of?: AnyGraphNode): undefined => {
            const declared = kind === undefined ? undefined : document.kinds[kind];
            const f = declared?.fields[field];
            if (f?.required) {
              const named = f.label ?? humanizeField(field);
              throw new ActRefusal(`"${title}" cannot clear ${named}${of ? ` of ${labelFor(of)}` : ""}: every ${declared!.noun ?? kind} has one`, "invalid");
            }
            return undefined;
          };
          const resolve = (value: ValueSpec, current: AnyGraphNode | undefined, making = false): unknown => {
            const ref = refName(value);
            if (ref === "subject") return subjectId;
            // The acting person's own record of the people kind (Roadmap f-act-as-me), never an argument.
            if (ref === "me") {
              const me = context.me;
              if (me && document.kinds[graph.getNode(me)?.kind as string]?.people) return me;
              throw new ActRefusal(`"${title}" is done as you, and you have no record here`);
            }
            if (made.has(ref!)) return made.get(ref!);
            try {
              return valueOf(value, making ? defaulted : bindings, graph, current ?? subject ?? null, day, now);
            } catch (e) {
              if (e instanceof ExprEvalError) throw new ActRefusal(`"${title}" could not work out a value: ${e.sentence}`);
              throw e;
            }
          };
          /*
           * A RECORD LEFT OUT IS NO LINK (Roadmap f-optional-record-input-in-create):
           * an effect that reads an argument the act may be handed or not —
           * a record's, or a value declared optional — and was not, is skipped — the dish is made, and
           * linked to no household — rather than refused as "there is no
           * record """.
           */
          const leftOut = (value: ValueSpec | undefined): boolean => {
            const name = refName(value);
            const arg = name === undefined ? undefined : args.get(name);
            // "" names no record: an empty choice, as an agent sends one (HQ f-forms-and-downloads-follow-ups).
            return arg !== undefined && !("any" in arg) && !arg.required && (input[name!] === undefined || input[name!] === "");
          };
          // The record the act makes, which what it links as it makes it leaves (Graview HQ feature:f-add-acts-take-links).
          let madeId: string | undefined;
          for (const effect of effects) {
            if (("connect" in effect || "sever" in effect) && (leftOut(effect.from) || leftOut(effect.to))) continue;
            if ("set" in effect && !("create" in effect) && !("through" in effect) && leftOut(effect.target)) continue;
            if ("remove" in effect && leftOut(effect.remove)) continue;
            if ("create" in effect) {
              const kind = document.kinds[effect.create]!;
              const node = blank(effect.create);
              for (const [field, value] of Object.entries(effect.set ?? {})) {
                const v = value === null ? cleared(effect.create, field) : resolve(value, undefined, true);
                if (v !== undefined) node[field] = v;
              }
              const labelField = defaultLabelField(kind);
              // An id is served wherever its record is: never minted from a name some sight keeps from a role (Roadmap f-field-sight).
              // Asked of the document's own policy, so it holds for an act compiled outside a store too.
              const named = String((labelField && node[labelField]) ?? effect.create);
              const kept = quotesKeptField(named, effect.create, node, (one, field) => mayKeepField(document.policy?.sees, one, field));
              const id = context.freshId(kept ? effect.create : named, effect.create, node);
              marks(node);
              context.addNode({ ...node, id } as never);
              if (effect.as) made.set(effect.as, id);
              if (effect === creation) madeId = id;
            } else if ("connect" in effect || "sever" in effect) {
              const kind = "connect" in effect ? effect.connect : effect.sever;
              const from = String(resolve(effect.from, undefined) ?? "");
              const to = String(resolve(effect.to, undefined) ?? "");
              if (!there(from)) noRecord(from);
              if (!there(to)) noRecord(to);
              if ("connect" in effect) {
                if (edges.get(kind)?.cardinality === "one") for (const existing of graph.out(from, kind)) if (existing.id !== to) sever({ kind, from, to: existing.id });
                if (!graph.out(from, kind).some((n) => n.id === to)) context.addEdge({ kind, from, to });
              } else {
                // A link that is not there is nothing to take away, said in words rather than as the graph's missing key.
                const ends = [graph.getNode(from), graph.getNode(to)] as const;
                if (ends[0] && ends[1] && !graph.out(from, kind, { archived: "all" }).some((n) => n.id === to)) throw new ActRefusal(`"${title}" has nothing to take away: ${labelFor(ends[0])} is not linked to ${labelFor(ends[1])} that way`);
                sever({ kind, from, to });
              }
            } else if ("through" in effect) {
              /*
               * CARRIED ACROSS A LINK (Roadmap f-acts-update-linked): every
               * record the subject reaches through the relation, from
               * whichever end it stands on, takes the fields — each in turn
               * the value's `$to`, the expressions read on the subject with
               * `to` the far record. Under the seat's sight, so a record it
               * may not see is not reached; whether it may change each one
               * the store judged before this ran (`writesLinked`).
               */
              if (!subject) throw new ActRefusal(`"${title}" carries a change to linked records, and has no record to start from`, "invalid");
              const fromSubject = edges.get(effect.through)?.from.includes(subject.kind) ?? true;
              const far = fromSubject ? graph.out(subject.id, effect.through) : graph.in(subject.id, effect.through);
              for (const node of far) {
                const patch: Record<string, unknown> = {};
                for (const [field, value] of Object.entries(effect.set)) {
                  let v: unknown;
                  if (refName(value) === "to") v = node.id;
                  else if (isRecord(value) && "expr" in value) {
                    try {
                      v = evaluateExpr(exprs.get(value.expr)!, { graph, subject, kinds: shapes, bindings: { ...bindings, to: node }, args: bindings, today: day, ...(now ? { now } : {}), ...saying });
                    } catch (e) {
                      if (e instanceof ExprEvalError) throw new ActRefusal(`"${title}" could not work out a value for ${labelFor(node)}: ${e.sentence}`);
                      throw e;
                    }
                  } else v = resolve(value, undefined);
                  if (value === null) patch[field] = cleared(node.kind, field, node);
                  else if (v !== undefined) patch[field] = v;
                }
                marks(patch);
                if (Object.keys(patch).length > 0) context.patchNode(node.id, patch);
              }
            } else if ("set" in effect) {
              const targetId = String(resolve(effect.target ?? "$subject", undefined) ?? "");
              const target = graph.getNode(targetId);
              if (!target && !there(targetId)) noRecord(targetId);
              const patch: Record<string, unknown> = {};
              for (const [field, value] of Object.entries(effect.set)) {
                if (value === null) patch[field] = cleared(target?.kind, field, target);
                else {
                  const v = resolve(value, target);
                  if (v !== undefined) patch[field] = v;
                }
              }
              marks(patch);
              if (Object.keys(patch).length > 0) context.patchNode(targetId, patch);
            } else if ("remove" in effect) {
              const id = String(resolve(effect.remove, undefined) ?? "");
              if (!graph.has(id)) noRecord(id);
              context.removeNode(id);
            } else if ("replace" in effect && subject) {
              // The subject's links of each relation, at its own end, severed — all but the one being made (FR-115).
              const kept = input["to"];
              for (const relation of effect.replace) {
                const fromSubject = edges.get(relation)?.from.includes(subject.kind) ?? true;
                for (const other of fromSubject ? graph.out(subject.id, relation) : graph.in(subject.id, relation)) {
                  if (relation === effect.keep && other.id === kept) continue;
                  sever(fromSubject ? { kind: relation, from: subject.id, to: other.id } : { kind: relation, from: other.id, to: subject.id });
                }
              }
            }
          }
          /*
           * AND THE RECORD IT MADE, LINKED AS IT WAS ASKED (Graview HQ
           * feature:f-add-acts-take-links): each to-one relation given, in
           * the same change, so one undo takes back the record and its links.
           * Whether this seat may link it the store judged first, as the
           * relation's connect act (`linksRefused`).
           */
          for (const relation of Object.keys(linksMade ?? {})) {
            const to = input[relation];
            if (to === undefined || to === "" || madeId === undefined) continue;
            // Of the kinds the relation reaches: the store keeps a record argument to its kinds (`keepsToItsKinds`), and the graph an edge to its targets.
            if (!graph.has(String(to))) noRecord(String(to));
            context.addEdge({ kind: relation, from: madeId, to: String(to) });
          }
        },
      } as never) as AnyMutationDefinition,
    );
  }

  // ── rules ────────────────────────────────────────────────────────────────
  const invariants: InvariantDefinition[] = [];
  for (const [name, rule] of Object.entries(document.rules ?? {})) {
    const { title, require, when, says, covers } = plan.rules[name]!;
    const repairs = rule.repairs ?? [];
    // The store's day when it hands one (pinned, or ticked: FR-176), else the clock.
    const judge = (graph: GraphReader, subject: AnyGraphNode | null, day = today(), linked?: LinkedReader): Violation[] => {
      // A link to another app that could not be read is noted (FR-171): a rule that holds without it holds; one that does not cannot be judged, and says why.
      const unread: UnreadLink[] = [];
      // Whether judging it, or saying it, read when a record was made or touched, or who did (`READ_TOUCHED`): never shown to a seat told none of them.
      let touched = false;
      const onTouched = () => void (touched = true);
      // A rule that read text whose whole has not arrived is pending, never judged on its first words (Graview HQ feature:f-page-keeps-its-copy).
      let pending = false;
      const ctx = { graph, subject, kinds: shapes, today: day, ...saying, ...(linked ? { linked } : {}), onUnread: (u: UnreadLink) => unread.push(u), onTouched, onHeld: () => void (pending = true) };
      let holds: boolean;
      /*
       * A RULE THAT CANNOT ANSWER IS THE ENGINE'S TO SAY (FR-29). Out of
       * budget it throws RuleBudgetError, and the violation's status is
       * `over-budget`; any other mistake (a word added to a number) is
       * `could-not-judge`. Both name the rule and its subject, and neither
       * is a hang or a crash that takes the other rules down.
       */
      /** The records a coverage rule's subject does not reach: one problem each, naming both (Roadmap f-rule-covers-every). */
      let missing: AnyGraphNode[] = [];
      try {
        if (when && evaluateExpr(when, ctx) !== true) return [];
        if (covers && subject) {
          // One pass over the subject's links, never through the evaluator: nothing here can run out of budget.
          missing = uncovered(graph, subject, covers);
          holds = missing.length === 0;
        } else {
          holds = evaluateExpr(require!, ctx) === true;
        }
        if (!holds && pending) return [];
        if (!holds && unread.length > 0) throw new ExprEvalError(`it reads ${unreadSaid(unread[0]!)}`, 0);
      } catch (e) {
        if (pending) return [];
        if (e instanceof ExprBudgetError) throw new RuleBudgetError(e.sentence);
        if (e instanceof ExprEvalError) throw new Error(e.sentence);
        throw e;
      }
      if (holds) return [];
      const repairList: Repair[] = repairs.flatMap((r) => {
        const act = document.acts?.[r.act];
        const args: Record<string, unknown> = {};
        /*
         * AN ACT ON THE OTHER END OF A RELATION. A rule over findings that
         * wants each serious one to have an initiative is repaired by
         * `resolve-finding`, an act on the initiative read from the finding
         * as "Name the work that fixes it" — so it is handed the finding as
         * its far end, and the initiative is the question left open, as a
         * record page standing on the finding offers it.
         */
        const far = subject && act?.on && act.fromTheOtherEnd && ![act.on].flat().includes(subject.kind) ? farEndArg(plan.acts[r.act]!.args, subject.kind) : undefined;
        if (far) args[far] = subject!.id;
        else if (subject && (act?.on || /^(edit|remove|archive|unarchive|merge|skip|detach|split)-/.test(r.act))) args[SUBJECT_ARG] = subject.id;
        for (const [k, v] of Object.entries(r.args ?? {})) args[k] = refName(v) === "subject" ? subject?.id : v;
        const declared = act ? plan.acts[r.act]!.args : [];
        const missing = declared.filter(([k, a]) => a.required && args[k] === undefined).map(([k]) => k);
        // Said as the act reads from where the rule stands: from the finding, "Name the work that fixes it".
        return [{ mutation: r.act, label: r.label ?? (far ? act!.fromTheOtherEnd : act?.title) ?? r.act.replace(/-/g, " "), args, ...(missing.length > 0 ? { missing } : {}) }];
      });
      if (covers && subject) {
        /*
         * EACH MISSING PAIR IS ONE PROBLEM naming both records. The sentence
         * may say either by its kind's name — "{candidate} has no stance on
         * {issue}" — bound beside the subject's own fields.
         */
        return missing.map((far) => {
          const message = says
            ? renderTemplate(says, { node: subject, kinds: shapes, graph, today: day, money, bindings: { [subject.kind]: subject, [far.kind]: far }, onTouched })
            : `${labelFor(subject)}: ${title} — ${labelFor(far)}`;
          return readTouched({ invariant: name, subjectId: subject.id, label: title, message, nodeIds: [subject.id, far.id], repairs: repairList }, touched);
        });
      }
      const message = says ? renderTemplate(says, { node: subject, kinds: shapes, graph, today: day, money, onTouched }) : subject ? `${labelFor(subject)}: ${title}` : title;
      return [readTouched({ invariant: name, ...(subject ? { subjectId: subject.id } : {}), label: title, message, nodeIds: subject ? [subject.id] : [], repairs: repairList }, touched)];
    };
    const declared = {
      label: title,
      // What its line is said from (`@graview/core/lines`): data, so a page that judges carries no words.
      shape: { over: rule.over, require, ...(covers ? { covers } : {}), when, says, declared: unnotedKinds(document.kinds), money, kinds: shapes, today },
      judgment: { ...(rule.require ? { require: rule.require } : {}), ...(rule.covers ? { covers: rule.covers } : {}), ...(rule.when ? { when: rule.when } : {}), ...(rule.says ? { says: rule.says } : {}) },
      ...(rule.description ? { description: rule.description } : {}),
      ...(repairs.length > 0 ? { repairs: repairs.map((r) => r.act) } : {}),
      // What it can read, so a store judges it again only for a change that reaches it (HQ feature:f-hq-feels-laggy); a coverage rule's walk is not read so.
      ...(rule.over === "graph" || covers ? {} : { reads: (schema: AnySchema) => ruleReach(schema, shapes, rule.over, [require, when, says]) }),
    };
    invariants.push(
      (rule.over === "graph"
        ? defineInvariant(name, { scope: "graph", ...declared, evaluate: ({ graph, today: day, context }: { graph: unknown; today?: string; context?: { linked?: LinkedReader } }) => judge(graph as GraphReader, null, day, context?.linked) } as never)
        : defineInvariant(name, { scope: { kind: rule.over }, ...declared, evaluate: ({ graph, subject, today: day, context }: { graph: unknown; subject: unknown; today?: string; context?: { linked?: LinkedReader } }) => judge(graph as GraphReader, subject as AnyGraphNode, day, context?.linked) } as never)) as InvariantDefinition,
    );
  }

  // ── policy, brand, the rest ──────────────────────────────────────────────
  /*
   * WHO SEES WHAT is the app's, in the framework's one meaning (FR-02):
   * absent, everybody sees everything; present, a kind no sight names is
   * seen by nobody but the system, and `own` is the principal's own records.
   */
  // A sight's notes are its maintainers', kept in the declaration and carried into no running app (Graview HQ feature:f-sights-say-a-control-plane).
  const unnoted = (sight: Policy["sees"] extends readonly (infer S)[] | undefined ? S : never) => {
    if (sight.notes === undefined) return sight;
    const { notes: _notes, ...rest } = sight;
    return rest;
  };
  // The kinds whose records say who holds which role in which record, gathered for `heldIn` (Graview HQ feature:f-sights-say-a-control-plane).
  const memberships = Object.entries(document.kinds).flatMap(([kind, spec]) => (spec.membership ? [{ kind, ...spec.membership }] : []));
  // The kinds a host may name as the record a request was let in by, gathered for a sight's credential (Graview HQ feature:f-principal-names-its-grant).
  const credentials = Object.entries(document.kinds).flatMap(([kind, spec]) => (spec.credential === true ? [kind] : []));
  const policy: Policy | undefined = document.policy && {
    ...(document.policy as Policy),
    ...((document.policy as Policy).sees ? { sees: (document.policy as Policy).sees!.map(unnoted) } : {}),
    ...(document.roles ? { roles: document.roles } : {}),
    ...(memberships.length > 0 ? { memberships } : {}),
    ...(credentials.length > 0 ? { credentials } : {}),
  };

  const declared: GraviewApp = {
    name: document.name,
    // The address it claims (FR-243): a host may give it another.
    ...(document.address !== undefined ? { address: document.address } : {}),
    schema,
    mutations,
    invariants,
    ...(policy ? { policy } : {}),
    ...(plan.brand ? { brand: plan.brand } : {}),
    ...(document.modules ? { modules: document.modules as never } : {}),
    ...(document.lenses ? { lenses: document.lenses as never } : {}),
    // Its views, one ordered list (format 2): a kind's lists and its pictures, which every face reads.
    ...(Array.isArray((document.views as Record<string, unknown> | undefined)?.["items"]) ? { viewItems: (document.views as Record<string, unknown>)["items"] as never } : {}),
    // The arrangement is the app's (FR-80): every face reads it beside the places.
    ...(document.pages ? { pages: document.pages as never } : {}),
    ...(document.settings ? { settings: document.settings as never } : {}),
    // The calendars and other systems it is kept in step with: data a host runs (`runConnections`).
    ...(document.connections ? { connections: document.connections as never } : {}),
    // Its forms for visitors (Roadmap f-public-forms): data a host draws alone.
    ...(document.forms ? { forms: document.forms as never } : {}),
    // When edits reach readers (Roadmap f-publishing-lifecycle): the store a host makes honors it.
    ...(document.publishing ? { publishing: document.publishing } : {}),
    // What it says of suggestions as a whole (Roadmap f-suggestion-votes): the store a host makes honors it.
    ...(document.tidying ? { tidying: document.tidying } : {}),
    // Who it is for and what they come to do (Roadmap f-app-jobs): data the checker, the describer and a seat read.
    ...(document.purpose ? { purpose: document.purpose } : {}),
    // The screens a device offers (Roadmap f-device-nav-bar): data the e-ink render draws as its strip.
    ...(document.devices ? { devices: document.devices } : {}),
    // How it is found by search and AI (Graview HQ feature:f-app-found-by-search-and-ai): data a host's outputs read.
    ...(document.findable !== undefined ? { findable: document.findable } : {}),
    // Where its people talk (Graview HQ feature:f-chat-rooms): folded in below, with the message kind and its acts.
    ...(document.rooms ? { rooms: document.rooms } : {}),
    // The document's views are the declaration's view specs (FR-03): data the framework draws.
    ...(plan.viewSpecs ? { viewSpecs: plan.viewSpecs as never } : {}),
    // And its home view, about no one record, is the app's home (FR-81).
    ...(plan.home ? { home: plan.home as never } : {}),
    version: document.version ?? 1,
  };
  // An app is given the message kind, its acts and their grant and sights — its rooms', and its conversations with the AI — as `defineApp` gives a TypeScript app (Graview HQ feature:f-chat-rooms, feature:f-conversations-in-the-graph).
  const app: GraviewApp = withRooms(declared);

  // Read by name inside, handed out as plain data: a host may copy it across a Workers RPC call (Graview HQ feature:f-public-values-cross-workerd-rpc).
  const handed = plainData(document);
  // `toDocument(app)` gives this document back, byte for byte; `serializeCompiled(…)` this compiled app.
  rememberDocument(app, handed);
  // And the app before the fold, which the checker and the studio read the author's declaration from.
  if (app !== declared) rememberDocument(declared, handed);
  PLANS.set(app, plan);
  return { ok: true, app, document: handed, findings: plan.findings, sights: handed.policy?.sees, kinds: shapes };
}

/**
 * A COMPUTED FIELD AS A FACE READS IT (FR-217): a length of time where the
 * compile read one or its document says `format: "duration"` (`as:
 * "duration"`), and money or a percent in the brand's currency and locale
 * (`amount`), as a number field of that format is marked. With nothing to
 * add, it is left as the document wrote it.
 */
function workedOutAs(entry: { readonly expr: string; readonly format?: string; readonly unit?: string; readonly places?: 0 }, duration: boolean, money: { readonly currency?: string; readonly locale?: string } | undefined): Record<string, unknown> | undefined {
  const asDuration = duration || entry.format === "duration";
  const amounted = entry.format === "money" || entry.format === "percent" || (!entry.format && entry.unit !== undefined);
  if (!asDuration && !amounted) return undefined;
  return {
    ...entry,
    ...(asDuration ? { as: "duration" } : {}),
    ...(amounted ? { amount: { ...money, ...(entry.format ? { format: entry.format } : {}), ...(entry.unit ? { unit: entry.unit } : {}), ...(entry.places === 0 ? { places: 0 } : {}) } } : {}),
  };
}
