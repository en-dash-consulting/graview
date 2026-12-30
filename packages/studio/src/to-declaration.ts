import {
  VISITOR_SEAT,
  appLinkField,
  citedFieldsOf,
  markCites,
  markdownField,
  bindsOf,
  fileField,
  imageField,
  videoField,
  linkedRecordField,
  createSchema,
  defineInvariant,
  defineNode,
  durationField,
  nodeRef,
  nodeRefArgs,
  phoneField,
  placeField,
  timeField,
  repeatField,
  repeatKey,
  geoKey,
  placeGeoField,
  type AnyMutationDefinition,
  type UniqueDeclaration,
  kindPath,
  type AnySchema,
  type EdgeDeclaration,
  type Grant,
  type GraphEdge,
  type GraphSnapshot,
  type GraviewApp,
  type InvariantDefinition,
  type LensDeclaration,
  type ViewItem,
  isLensItem,
  ofKinds,
  type PageFields,
  type Policy,
  type Sight,
  type UniqueWithin,
} from "@graview/core";
import { coverageRule, expressionRule } from "@graview/core/document";
import { isMarkdownField } from "@graview/core/words";
import { screenPlaceOf } from "@graview/core/devices";
import { withRooms } from "@graview/core/rooms";
import * as z from "zod";
import { DECLARED_KIND, type FieldType } from "./meta.js";
import { heldInOf, membershipOf, sightHeld } from "./sight-held.js";
import { fieldTypeOf, lensNodeId, studioLenses } from "./from-declaration.js";

/** Where a field the graph holds unique says it is held: across the app, among what its writer sees, within one of its kind's relations (by name), or unsaid. */
export const uniqueWithinOf = (field: { readonly [key: string]: unknown }): UniqueWithin | undefined => (typeof field["uniqueWithin"] === "string" && field["uniqueWithin"] !== "" ? (field["uniqueWithin"] as UniqueWithin) : undefined);

/*
 * THE GRAPH READ BACK AS A DECLARATION. Kinds become `defineNode`, fields
 * become zod, edges become edge declarations, acts become mutations, rules
 * become invariants, roles and grants a policy — an app the checker can
 * judge and the store can run. Where the checkout wrote an act's body or a
 * rule's judgment by hand, the base app supplies it by name; an act the
 * studio declared gets a body written from what it says (create, connect,
 * sever, write), and a rule the studio declared judges nothing until the
 * checkout gives it a body.
 */

type Node = { readonly id: string; readonly kind: string } & Record<string, unknown>;

export interface Reading {
  readonly nodes: readonly Node[];
  readonly edges: readonly GraphEdge[];
}

class Read {
  private readonly byId = new Map<string, Node>();
  constructor(private readonly snapshot: Reading) {
    for (const node of snapshot.nodes) this.byId.set(node.id, node);
  }
  ofKind(kind: string): Node[] {
    return this.snapshot.nodes.filter((node) => node.kind === kind);
  }
  node(id: string): Node | undefined {
    return this.byId.get(id);
  }
  /** Targets of `kind` edges leaving `from`. */
  out(from: string, kind: string): Node[] {
    return this.snapshot.edges.filter((edge) => edge.from === from && edge.kind === kind).map((edge) => this.byId.get(edge.to)).filter((node): node is Node => node !== undefined);
  }
  /** Sources of `kind` edges arriving at `to`. */
  in(to: string, kind: string): Node[] {
    return this.snapshot.edges.filter((edge) => edge.to === to && edge.kind === kind).map((edge) => this.byId.get(edge.from)).filter((node): node is Node => node !== undefined);
  }
}

const str = (node: Node, key: string): string | undefined => (typeof node[key] === "string" ? (node[key] as string) : undefined);
const bool = (node: Node, key: string): boolean => node[key] === true;
const list = (node: Node, key: string): string[] | undefined => (Array.isArray(node[key]) ? (node[key] as unknown[]).map(String) : undefined);
/** What a sight asks of what a record holds, as the studio keeps it on the sight's node. */
const held = (sight: Node): Pick<Sight, "where" | "unless" | "follows" | "reachedFrom" | "mine" | "heldIn" | "credential" | "whileCredential" | "name" | "description" | "notes"> => sightHeld(sight);
const name = (node: Node): string => str(node, "label") ?? node.id;

/** A computed field as a declaration writes it: the expression alone, or with the words it is shown by. */
export type ComputedWritten = string | { readonly expr: string; readonly label?: string; readonly description?: string };

/**
 * What a kind works out, from its computed nodes (FR-83), in the order they
 * were read: the short form — just the expression — where nothing else is
 * said, as a declaration writes it. Undefined when it works out nothing.
 */
/** A kind's page (FR-148), of the fields it still has: a group left with none goes, and no page when nothing is left. */
export function pageWhile(page: PageFields | undefined, here: (field: string) => boolean): PageFields | undefined {
  if (!page) return undefined;
  const lead = (page.lead ?? []).filter(here);
  const fields = (page.fields ?? []).filter(here);
  const groups = (page.groups ?? []).map((group) => ({ title: group.title, fields: group.fields.filter(here) })).filter((group) => group.fields.length > 0);
  if (lead.length === 0 && fields.length === 0 && groups.length === 0) return undefined;
  return { ...(lead.length > 0 ? { lead } : {}), ...(fields.length > 0 ? { fields } : {}), ...(groups.length > 0 ? { groups } : {}) };
}

export function computedFor(graph: { in(to: string, kind: string): readonly ({ readonly id: string } & Record<string, unknown>)[] }, kind: { readonly id: string }): Record<string, ComputedWritten> | undefined {
  const out: Record<string, ComputedWritten> = {};
  for (const node of graph.in(kind.id, "computed-on")) {
    const expr = typeof node["expr"] === "string" ? node["expr"] : undefined;
    const called = typeof node["label"] === "string" ? node["label"] : undefined;
    if (!expr || !called) continue;
    const shownAs = typeof node["shownAs"] === "string" ? node["shownAs"] : undefined;
    const description = typeof node["description"] === "string" ? node["description"] : undefined;
    out[called] = shownAs || description ? { expr, ...(shownAs ? { label: shownAs } : {}), ...(description ? { description } : {}) } : expr;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** The zod type a studio field declares. */
export function zodFor(type: FieldType, required: boolean, options?: readonly string[], markdown?: boolean, multiple?: boolean): z.ZodType {
  const base: z.ZodType =
    // A choice that takes several of its options (FR-233): a list of them.
    type === "enum" && multiple && options && options.length > 0
      ? z.array(z.enum(options as [string, ...string[]]))
      :
    // Prose written in Markdown (FR-180).
    type === "text" && markdown
      ? markdownField()
      : type === "app-link"
      ? appLinkField()
      : type === "image"
        ? imageField()
        : type === "video"
        ? videoField()
        : type === "file"
          ? fileField()
          : type === "number"
      ? z.number()
      : type === "integer"
        ? z.number().int()
        : type === "phone"
          ? phoneField()
          : type === "place"
            ? placeField()
            : type === "duration"
              ? durationField()
              : type === "time"
                ? timeField()
        : type === "url"
          ? z.url()
          : type === "email"
            ? z.email()
            : type === "datetime"
              ? z.iso.datetime()
              : type === "boolean"
        ? z.boolean()
        : type === "enum" && options && options.length > 0
          ? z.enum(options as [string, ...string[]])
          : type === "list"
            ? z.array(z.string())
            : type === "string"
              ? z.string().min(1)
              : z.string();
  return required ? base : base.optional();
}

/** A value a required field can start with, when an act creates a record without asking. */
export function defaultFor(type: FieldType, options?: readonly string[]): unknown {
  switch (type) {
    case "number":
    case "integer":
    case "duration":
      return 0;
    case "datetime":
      return new Date().toISOString();
    case "boolean":
      return false;
    case "enum":
      return options?.[0] ?? "";
    case "list":
      return [];
    case "date":
      return new Date().toISOString().slice(0, 10);
    case "time":
      return "12:00";
    default:
      return "";
  }
}

export interface DeclarationOptions<S extends AnySchema = AnySchema> {
  /** The checkout's app: bodies for acts and rules the studio only names. */
  readonly base?: GraviewApp<S>;
  readonly name?: string;
}

/**
 * WHAT THE STUDIO DOES NOT MODEL, IT MUST NOT SILENTLY DESTROY.
 *
 * A kind carries decisions the studio has no act for: how a field READS
 * (`display.labels`, `display.format`, `display.hide`), which fields are
 * `fixed` because nothing may rewrite them, and which of them answer a
 * lens's roles (`fieldRoles`). Rebuilding a kind from the graph alone threw
 * all of it away — so applying the studio to Things would have turned
 * "Blocked 09:00" back into `plannedAt: 540` on every task card, and
 * brought back the `field-without-writer` warning on a rationale that is
 * fixed on purpose. Neither is a change anyone asked for, and neither is
 * visible in the studio, which makes it the worst kind of loss.
 *
 * Carried from the checkout's own declaration, narrowed to the fields that
 * still exist — a label for a field somebody deleted is not preserved, it
 * is meaningless.
 */
function kept(
  base: GraviewApp<AnySchema> | undefined,
  kind: string,
  shape: Record<string, z.ZodType>,
  worked: ReadonlySet<string> = new Set(),
): Record<string, unknown> {
  const was = base?.schema?.tryDefinition?.(kind) as
    | {
        display?: {
          labels?: Record<string, string>;
          format?: Record<string, unknown>;
          hide?: readonly string[];
          glance?: readonly string[];
          page?: PageFields;
        };
        fixed?: Record<string, string>;
        fieldRoles?: Record<string, string>;
        label?: unknown;
      }
    | undefined;
  if (!was) return {};
  const here = (name: string) => name in shape;
  // A name built from fields ("2027 Subaru Forester Sport") is the checkout's function, carried
  // while the kind has no `label` field of its own to fall back on.
  const naming = typeof was.label === "function" && !here("label") ? { label: was.label } : undefined;
  const narrow = <T,>(record: Record<string, T> | undefined, also: ReadonlySet<string> = new Set()): Record<string, T> | undefined => {
    if (!record) return undefined;
    const left = Object.fromEntries(Object.entries(record).filter(([field]) => here(field) || also.has(field)));
    return Object.keys(left).length > 0 ? left : undefined;
  };
  // A computed field is said by its words too, while it is worked out.
  const labels = narrow(was.display?.labels, worked);
  const format = narrow(was.display?.format);
  const hide = was.display?.hide?.filter(here);
  // What a glance says, while its fields do (W-169: the round trip dropped it).
  const glance = was.display?.glance?.filter((field) => here(field) || worked.has(field));
  // How its page orders its facts (FR-148), while its fields do.
  const page = pageWhile(was.display?.page, (field) => here(field) || worked.has(field));
  const display =
    labels || format || (hide && hide.length > 0) || (glance && glance.length > 0) || page
      ? {
          ...(labels ? { labels } : {}),
          ...(format ? { format } : {}),
          ...(hide && hide.length > 0 ? { hide } : {}),
          ...(glance && glance.length > 0 ? { glance } : {}),
          ...(page ? { page } : {}),
        }
      : undefined;
  const fixed = narrow(was.fixed);
  // A role names a FIELD, so it survives only while its field does.
  const roles = was.fieldRoles
    ? Object.fromEntries(Object.entries(was.fieldRoles).filter(([, field]) => here(String(field))))
    : undefined;
  return {
    ...(display ? { display } : {}),
    ...(fixed ? { fixed } : {}),
    ...(roles && Object.keys(roles).length > 0 ? { fieldRoles: roles } : {}),
    ...(naming ?? {}),
  };
}

/**
 * THE ACTS A GRANT KEEPS OUT, BY THE NAMES THEY HAVE NOW (Graview HQ
 * feature:f-grants-can-deny). A grant's `except` is kept on its node as the
 * names it was written with; an act renamed in the studio, or an act derived
 * from a kind renamed (`remove-note` once `note` is `memo`), is said by its
 * new name, so the grant keeps out what it kept out. A name the studio holds
 * nothing for is kept as written, for the checker to judge.
 */
export function exceptNow(read: { node(id: string): Node | undefined; ofKind(kind: string): Node[] }, written: readonly string[]): string[] {
  const renamed: [string, string][] = [];
  for (const kind of read.ofKind("kind")) {
    const was = kind.id.startsWith(DECLARED_KIND) ? kind.id.slice(DECLARED_KIND.length) : undefined;
    const now = str(kind, "label") ?? kind.id;
    if (was !== undefined && was !== now) renamed.push([was, now]);
  }
  return written.map((act) => {
    const node = read.node(`act:${act}`);
    if (node) return str(node, "label") ?? act;
    // A derived act names its kind after its verb: `remove-note`, `connect-note-tags`.
    for (const [was, now] of renamed) {
      const at = act.indexOf(`-${was}`);
      const end = at + was.length + 1;
      if (at > 0 && (end === act.length || act[end] === "-")) return `${act.slice(0, at)}-${now}${act.slice(end)}`;
    }
    return act;
  });
}

/** The studio's graph as a checkable, runnable app. */
export function graphToDeclaration(snapshot: GraphSnapshot | Reading, options: DeclarationOptions = {}): GraviewApp<AnySchema> {
  const read = new Read(snapshot as Reading);
  const base = options.base;
  const kindName = new Map<string, string>();
  for (const kind of read.ofKind("kind")) kindName.set(kind.id, name(kind));
  // A kind called something else: `declared:plot` whose name is now "bed".
  // The checkout's acts still ask for a plot by name, so their references
  // follow.
  const renamed = new Map<string, string>();
  for (const [id, now] of kindName) {
    const was = id.slice(DECLARED_KIND.length);
    if (was !== now) renamed.set(was, now);
  }
  const follow = (kind: string) => renamed.get(kind) ?? kind;
  const edgeName = new Map<string, string>();
  for (const edge of read.ofKind("edge")) edgeName.set(edge.id, name(edge));

  const fieldsOf = (kind: Node) =>
    read.in(kind.id, "of").map((field) => ({
      name: name(field),
      type: (str(field, "type") ?? "string") as FieldType,
      required: bool(field, "required"),
      options: list(field, "options"),
      multiple: bool(field, "multiple"),
      repeats: bool(field, "repeats"),
      markdown: bool(field, "markdown"),
      unique: bool(field, "unique"),
      asWritten: bool(field, "asWritten"),
      within: uniqueWithinOf(field),
      cites: str(field, "cites"),
    }));

  const definitions = read.ofKind("kind").map((kind) => {
    const shape: Record<string, z.ZodType> = {};
    /*
     * THE CHECKOUT'S OWN SCHEMA for a field the graph still reads the same
     * way: its bounds are not in the graph, and rebuilding from the graph
     * alone dropped every one — a label's `.max(60)`, a track number's
     * `.int()` — so the app the studio applied validated less than the one
     * it opened on, and the checker said `label-unbounded` of every kind.
     */
    const baseShape = ((base?.schema.tryDefinition(name(kind))?.fields as { shape?: Record<string, z.ZodType> } | undefined)?.shape ?? {}) as Record<string, z.ZodType>;
    const baseCited = base?.schema.tryDefinition(name(kind)) ? citedFieldsOf(base.schema, name(kind)) : {};
    // No two records share these (`unique`), as the graph says each compares.
    const unique: Record<string, UniqueDeclaration> = {};
    for (const field of fieldsOf(kind)) {
      if (field.unique) unique[field.name] = !field.asWritten && field.within === undefined ? true : { ...(field.asWritten ? { asWritten: true as const } : {}), ...(field.within !== undefined ? { within: field.within } : {}) };
      const own = baseShape[field.name];
      const was = own ? fieldTypeOf(own) : undefined;
      const same =
        was !== undefined &&
        was.type === field.type &&
        was.required === field.required &&
        (was.options ?? []).join("|") === (field.options ?? []).join("|") &&
        (was.multiple === true) === field.multiple &&
        isMarkdownField(own) === field.markdown &&
        baseCited[field.name] === field.cites;
      // What cites it is marked on a schema of its own, never on the checkout's.
      shape[field.name] = same ? own! : field.cites !== undefined ? markCites(zodFor(field.type, field.required, field.options, field.markdown, field.multiple), field.cites) : zodFor(field.type, field.required, field.options, field.markdown, field.multiple);
      // A date that repeats keeps how beside it, as the framework's own field.
      if (field.repeats && (field.type === "date" || field.type === "datetime")) shape[repeatKey(field.name)] = repeatField();
      // A place keeps where the host found it beside it, as the framework's own field.
      if (field.type === "place") shape[geoKey(field.name)] = placeGeoField();
    }
    const edges: Record<string, EdgeDeclaration> = {};
    for (const edge of read.in(kind.id, "from-kind")) {
      // One to another app's kind (FR-171) is kept on the record that links: a field, as a declaration writes it.
      const far = list(edge, "toAnotherApp");
      if (far && far.length > 0) {
        shape[name(edge)] = linkedRecordField(far, { cardinality: str(edge, "cardinality") === "one" ? "one" : "many", ...(str(edge, "description") ? { description: str(edge, "description")! } : {}) }).optional();
        continue;
      }
      const targets = read.out(edge.id, "to-kind").map((target) => kindName.get(target.id) ?? name(target));
      edges[name(edge)] = {
        to: bool(edge, "toAny") ? "*" : targets,
        ...(str(edge, "cardinality") === "one" ? { cardinality: "one" as const } : {}),
        ...(str(edge, "description") ? { description: str(edge, "description")! } : {}),
        ...(str(edge, "inverse") ? { inverse: str(edge, "inverse")! } : {}),
        ...(bool(edge, "appendOnly") ? { appendOnly: true } : {}),
      };
    }
    const lifecycleField = str(kind, "lifecycleField");
    const retired = list(kind, "retired");
    const hasLabel = "label" in shape;
    const computed = computedFor(read, kind);
    return defineNode(name(kind), {
      fields: z.object(shape),
      edges,
      ...(str(kind, "plural") ? { plural: str(kind, "plural")! } : {}),
      ...(str(kind, "noun") ? { noun: str(kind, "noun")! } : {}),
      ...(str(kind, "description") ? { description: str(kind, "description")! } : {}),
      ...(hasLabel ? { label: (node: { id: string } & Record<string, unknown>) => String(node["label"] ?? node.id) } : {}),
      ...(lifecycleField && retired ? { lifecycle: { field: lifecycleField, retired: retired[0] === "date" ? ("date" as const) : retired } } : {}),
      ...(str(kind, "figure") ? { figure: str(kind, "figure")! } : {}),
      ...(bool(kind, "people") ? { people: true } : {}),
      ...(bool(kind, "neverArchived") ? { archives: false } : {}),
      ...(computed ? { computed } : {}),
      ...(Object.keys(unique).length > 0 ? { unique } : {}),
      // What the studio has no act for is CARRIED, not dropped — a glance may say a computed field too.
      ...kept(base, name(kind), shape, new Set(Object.keys(computed ?? {}))),
    } as never);
  });
  const schema = createSchema(definitions as never) as AnySchema;

  const baseMutations = new Map((base?.mutations ?? []).map((mutation) => [mutation.name, mutation as AnyMutationDefinition]));
  const mutations: AnyMutationDefinition[] = [];
  for (const act of read.ofKind("act")) {
    if (bool(act, "derived")) continue;
    const actName = name(act);
    const on = read.out(act.id, "on").map((kind) => kindName.get(kind.id) ?? name(kind));
    const creates = read.out(act.id, "creates").map((kind) => kindName.get(kind.id) ?? name(kind));
    const connects = read.out(act.id, "connects");
    const severs = read.out(act.id, "severs");
    const writes = list(act, "writes");
    const subjectArg = str(act, "subjectArg") ?? "id";
    const subject = bool(act, "onAny") ? { kinds: "*" as const, arg: subjectArg } : on.length > 0 ? { kinds: on, arg: subjectArg } : undefined;
    const said = {
      name: actName,
      ...(str(act, "title") ? { title: str(act, "title")! } : {}),
      ...(str(act, "fromTheOtherEnd") ? { fromTheOtherEnd: str(act, "fromTheOtherEnd")! } : {}),
      ...(str(act, "description") ? { description: str(act, "description")! } : {}),
      ...(bool(act, "destructive") ? { destructive: true } : {}),
      ...(subject ? { subject } : {}),
      ...(creates.length > 0 ? { creates } : {}),
      ...(connects.length > 0 ? { connects: connects.map(name) } : {}),
      ...(severs.length > 0 ? { severs: severs.map(name) } : {}),
      ...(writes ? { writes } : {}),
    };
    const kept = baseMutations.get(actName);
    if (kept) {
      // The checkout's body, under what the studio now says about it; its
      // node references follow a renamed kind.
      mutations.push({ ...kept, ...said, input: renamed.size > 0 ? followingRenames(kept.input, follow) : kept.input, apply: kept.apply } as AnyMutationDefinition);
      continue;
    }
    mutations.push(writtenBody(said, { creates, connects, severs, writes: writes ?? [], on, read, kindName, fieldsOf }));
  }

  const baseInvariants = new Map((base?.invariants ?? []).map((rule) => [rule.name, rule as InvariantDefinition]));
  const invariants: InvariantDefinition[] = read.ofKind("rule").map((rule) => {
    const ruleName = name(rule);
    const repairs = [...read.out(rule.id, "repairs").map(name), ...(list(rule, "derivedRepairs") ?? [])];
    const over = read.out(rule.id, "over")[0];
    const kept = baseInvariants.get(ruleName);
    const scope = bool(rule, "wholeGraph") || !over ? ("graph" as const) : { kind: kindName.get(over.id) ?? name(over) };
    const description = str(rule, "description");
    /*
     * A judgment in words is judged — the studio's own rule and the
     * checkout's alike, since the words are the judgment (FR-07).
     */
    const coversEvery = str(rule, "coversEvery");
    if (coversEvery && str(rule, "coversThrough")) {
      return coverageRule(ruleName, {
        over: scope === "graph" ? "graph" : scope.kind,
        covers: { every: coversEvery, through: str(rule, "coversThrough")!, ...(str(rule, "coversVia") ? { via: str(rule, "coversVia")! } : {}) },
        ...(str(rule, "when") ? { when: str(rule, "when")! } : {}),
        ...(str(rule, "says") ? { says: str(rule, "says")! } : {}),
        title: str(rule, "title") ?? ruleName,
        ...(description ? { description } : {}),
        ...(repairs.length > 0 ? { repairs } : {}),
        ...(bool(rule, "judgesPast") ? { judgesPast: true } : {}),
      });
    }
    const require = str(rule, "require");
    if (require) {
      return expressionRule(
        ruleName,
        {
          over: scope === "graph" ? "graph" : scope.kind,
          require,
          ...(str(rule, "when") ? { when: str(rule, "when")! } : {}),
          ...(str(rule, "says") ? { says: str(rule, "says")! } : {}),
          title: str(rule, "title") ?? ruleName,
          ...(description ? { description } : {}),
          ...(repairs.length > 0 ? { repairs } : {}),
          ...(bool(rule, "judgesPast") ? { judgesPast: true } : {}),
        },
      );
    }
    if (kept) return { ...kept, scope, ...(description ? { description } : {}), ...(repairs.length > 0 ? { repairs } : {}) } as InvariantDefinition;
    return defineInvariant(ruleName, {
      scope,
      label: ruleName,
      description: description ?? `${ruleName}: declared in the studio; the checkout gives it a judgment.`,
      ...(repairs.length > 0 ? { repairs } : {}),
      ...(bool(rule, "judgesPast") ? { judgesPast: true } : {}),
      ...(bool(rule, "readsTheClock") ? { readsTheClock: true } : {}),
      // Declared, not yet judged: a rule with no body holds nothing wrong.
      evaluate: () => [],
    } as never) as InvariantDefinition;
  });

  // A visitor is whoever never joined, never one of the declared roles: its grants and sights name it as it is.
  const roles = read.ofKind("role").map(name).filter((role) => role !== VISITOR_SEAT);
  const grants: Grant[] = read.ofKind("grant").map((g) => {
    const lets = read.out(g.id, "lets").map(name);
    const may = read.out(g.id, "may").map(name);
    const over = read.out(g.id, "allows-on").map((kind) => kindName.get(kind.id) ?? name(kind));
    return {
      roles: bool(g, "everyone") ? "*" : lets,
      mutations: bool(g, "allActs") ? "*" : may,
      ...(bool(g, "allKinds") ? {} : { kinds: over }),
      ...(str(g, "describe") ? { describe: str(g, "describe")! } : {}),
      ...(bool(g, "self") ? { self: true } : {}),
      ...(bool(g, "ownEnd") ? { ownEnd: true } : {}),
      ...(typeof g["visitors"] === "boolean" ? { visitors: g["visitors"] } : {}),
      ...(list(g, "propose")?.length ? { propose: list(g, "propose")!.includes("*") ? ("*" as const) : list(g, "propose")! } : {}),
      ...(list(g, "except")?.length ? { except: exceptNow(read, list(g, "except")!) } : {}),
      // Held in a record as written; JSON the studio cannot read is held by nobody, never by everybody (Graview HQ feature:f-sights-say-a-control-plane).
      ...(str(g, "heldIn") !== undefined ? { heldIn: heldInOf(str(g, "heldIn")) } : {}),
    };
  });
  // Who holds which role in which record, from the kinds that say so, by the names the kinds have now.
  const memberships = read.ofKind("kind").flatMap((kind) => {
    const membership = membershipOf(kindName.get(kind.id) ?? name(kind), str(kind, "membership"));
    return membership ? [membership] : [];
  });
  // What a request is let in by, from the kinds that say so, by the names they have now (Graview HQ feature:f-principal-names-its-grant).
  const credentials = read.ofKind("kind").flatMap((kind) => (bool(kind, "credential") ? [kindName.get(kind.id) ?? name(kind)] : []));
  /*
   * WHO SEES WHAT, read from the sights in the graph (FR-02), kept to the
   * kinds still declared — a sight whose every kind is gone keeps nothing.
   */
  // A kind a sight is reached from, renamed here, is named by its new name (Graview HQ feature:f-sights-say-a-control-plane).
  const reachedFollowing = <T extends Pick<Sight, "reachedFrom" | "whileCredential">>(sight: T): T => {
    const reached = sight.reachedFrom && sight.reachedFrom.kind !== "" ? { ...sight, reachedFrom: { ...sight.reachedFrom, kind: follow(sight.reachedFrom.kind) } } : sight;
    // And the kind a seat's credential must be (Graview HQ feature:f-principal-names-its-grant).
    return reached.whileCredential && reached.whileCredential.kind !== "" ? { ...reached, whileCredential: { ...reached.whileCredential, kind: follow(reached.whileCredential.kind) } } : reached;
  };
  const sees: Sight[] = read
    .ofKind("sight")
    .map((sight) => ({
      roles: bool(sight, "everyone") ? ("*" as const) : read.out(sight.id, "seen-by").map(name),
      kinds: read.out(sight.id, "shows").map((kind) => kindName.get(kind.id) ?? name(kind)),
      ...(bool(sight, "own") ? { own: true } : {}),
      ...(str(sight, "via") ? { via: str(sight, "via")! } : {}),
      ...(list(sight, "fields") ? { fields: list(sight, "fields")! } : {}),
      ...(list(sight, "hide")?.length ? { hide: list(sight, "hide")! } : {}),
      ...(bool(sight, "bindsOwner") ? { owner: "bound" as const } : {}),
      ...reachedFollowing(held(sight)),
      ...(str(sight, "describe") ? { describe: str(sight, "describe")! } : {}),
    }))
    .filter((sight) => sight.kinds.length > 0);
  const policy: Policy | undefined =
    roles.length > 0 || grants.length > 0 || sees.length > 0 ? { grants, ...(roles.length > 0 ? { roles } : {}), ...(sees.length > 0 ? { sees } : {}), ...(memberships.length > 0 ? { memberships } : {}), ...(credentials.length > 0 ? { credentials } : {}) } : undefined;

  /*
   * A LENS'S BINDINGS FOLLOW THE KINDS THEY NAME — and let go of the ones
   * that are gone.
   *
   * The bindings are carried from the checkout, because the studio has no
   * act that writes one. Carried VERBATIM, renaming `plot` to `bed` left the
   * coverage grid bound to a kind that no longer exists, and `graview check`
   * refused to apply the rename with an error about a lens nobody had
   * touched. Removing a kind left the same wreckage.
   *
   * So renames are followed, the same way an act's subject follows one; and
   * a lens that named something now deleted is dropped whole rather than
   * half-bound, on the principle this file already keeps for display labels
   * — what refers to something that is gone is not preserved, it is
   * meaningless.
   */
  const liveKinds = new Set(kindName.values());
  const liveEdges = new Set(edgeName.values());
  type Bound = Record<string, unknown>;
  const followBindings = (
    bindings: LensDeclaration["bindings"] | undefined,
    binds: "fields" | "entities",
  ): { readonly ok: true; readonly bindings?: LensDeclaration["bindings"] } | { readonly ok: false } => {
    if (!bindings) return { ok: true };
    if (binds === "entities") {
      const out: Bound = {};
      for (const [role, bound] of Object.entries(bindings as Record<string, Bound>)) {
        const kind = typeof bound?.["kind"] === "string" ? follow(bound["kind"] as string) : undefined;
        const edge = typeof bound?.["edge"] === "string" ? (bound["edge"] as string) : undefined;
        if (kind !== undefined && !liveKinds.has(kind)) return { ok: false };
        if (edge !== undefined && !liveEdges.has(edge)) return { ok: false };
        out[role] = kind !== undefined ? { ...bound, kind } : bound;
      }
      return { ok: true, bindings: out as LensDeclaration["bindings"] };
    }
    // A `fields` lens is keyed BY KIND, so a rename rekeys it.
    const out: Bound = {};
    for (const [kind, roles] of Object.entries(bindings as Record<string, Bound>)) {
      const now = follow(kind);
      if (!liveKinds.has(now)) return { ok: false };
      out[now] = roles;
    }
    return { ok: true, bindings: out as LensDeclaration["bindings"] };
  };

  const baseLenses = studioLenses(base);
  const baseByNode = new Map(baseLenses.map((entry) => [lensNodeId(entry.identity), entry]));
  const lenses: LensDeclaration[] = [];
  /** Each view a lens draws, as the studio now says it, by the view it was. */
  const lensItems = new Map<ViewItem, ViewItem>();
  for (const lens of read.ofKind("lens")) {
    const entry = baseByNode.get(lens.id) ?? baseLenses.find((one) => one.declared !== undefined && one.identity.name === name(lens) && !one.identity.title);
    const binds = (str(lens, "binds") as "fields" | "entities" | undefined) ?? (entry?.declared ? bindsOf(entry.declared) : entry ? bindsOf({ name: entry.identity.name } as LensDeclaration) : "fields");
    const followed = followBindings(entry?.identity.bindings as LensDeclaration["bindings"], binds);
    if (!followed.ok) continue;
    if (entry?.item) {
      // A view a lens draws: kept off the lists, or not, and offering "Export CSV", or not, as the studio now says (`set-view-hidden`, `set-view-export`).
      const { hidden: _hidden, export: _export, bindings: _bindings, of: was, ...rest } = entry.item;
      const of = ofKinds(entry.item).map(follow);
      if (of.some((kind) => !liveKinds.has(kind))) continue;
      lensItems.set(entry.item, {
        ...rest,
        // The kinds a view stands on follow a rename like its bindings (FR-79).
        ...(was === undefined ? {} : { of: Array.isArray(was) ? of : of[0]! }),
        ...(followed.bindings ? { bindings: followed.bindings as ViewItem["bindings"] } : {}),
        ...(bool(lens, "hidden") ? { hidden: true } : {}),
        ...((lens as { export?: unknown }).export === false ? { export: false } : {}),
      });
      continue;
    }
    lenses.push({
      ...(entry?.declared ?? {}),
      name: name(lens),
      requiredRoles: list(lens, "requires") ?? [],
      ...(str(lens, "binds") ? { binds: str(lens, "binds") as "fields" | "entities" } : {}),
      ...(followed.bindings ? { bindings: followed.bindings } : {}),
    } as LensDeclaration);
  }
  // The app's views in their order: a lens's as the studio says it, a kind's list and a host's view carried, following a renamed kind and leaving with a removed one.
  const viewItems = (base?.viewItems ?? []).flatMap((item): ViewItem[] => {
    if (isLensItem(item)) return lensItems.has(item) ? [lensItems.get(item)!] : [];
    const of = ofKinds(item).map(follow);
    if (of.some((kind) => !liveKinds.has(kind))) return [];
    return [item.of === undefined ? item : { ...item, of: Array.isArray(item.of) ? of : of[0]! }];
  });

  // The strip a device offers, in its order, as the studio now says it (Roadmap f-device-nav-bar).
  const screens = read
    .ofKind("screen")
    .map((node) => ({ place: str(node, "place") ?? "", label: name(node), at: typeof node["at"] === "number" ? (node["at"] as number) : 0 }))
    .sort((a, b) => a.at - b.at)
    .map(({ place, label }) => ({ place, label }));

  const brandNode = read.ofKind("brand")[0];
  const brand = base?.brand
    ? { ...base.brand, ...(brandNode ? { name: name(brandNode) } : {}) }
    : undefined;

  const declared: GraviewApp<AnySchema> = {
    name: options.name ?? base?.name ?? "Declared in the studio",
    // The address it claims (FR-243), carried: the studio edits what the app holds, not who it says it is.
    ...(base?.address !== undefined ? { address: base.address } : {}),
    schema,
    mutations,
    invariants,
    ...(policy ? { policy } : {}),
    ...(lenses.length > 0 ? { lenses } : {}),
    ...(viewItems.length > 0 ? { viewItems } : {}),
    ...(brand ? { brand } : {}),
    ...(base?.modules ? { modules: base.modules } : {}),
    ...(base?.intelligence ? { intelligence: base.intelligence } : {}),
    ...(base?.version !== undefined ? { version: base.version } : {}),
    ...(base?.migrations ? { migrations: base.migrations } : {}),
    // Who it is for and what they come to do (Roadmap f-app-jobs): carried, a renamed kind's jobs following it and a removed kind's let go.
    ...(base?.purpose
      ? {
          purpose: {
            ...base.purpose,
            ...(base.purpose.jobs ? { jobs: base.purpose.jobs.map((job) => ({ ...job, kind: follow(job.kind) })).filter((job) => liveKinds.has(job.kind)) } : {}),
          },
        }
      : {}),
    // The workflows are carried, not edited here yet (Roadmap f-jobs-declared): `graview check` says what a renamed or removed kind leaves them naming.
    ...(base?.workflows ? { workflows: base.workflows } : {}),
    // How it is found by search and AI is carried, not edited here yet (Graview HQ feature:f-app-found-by-search-and-ai): a renamed kind's say follows it, and `graview check` names what a removed one leaves.
    ...(base?.findable !== undefined
      ? {
          findable:
            base.findable === false
              ? false
              : {
                  ...base.findable,
                  ...(base.findable.hide ? { hide: { ...base.findable.hide, ...(base.findable.hide.kinds ? { kinds: base.findable.hide.kinds.map(follow) } : {}) } } : {}),
                  ...(base.findable.kinds ? { kinds: Object.fromEntries(Object.entries(base.findable.kinds).map(([kind, said]) => [follow(kind), said])) } : {}),
                },
        }
      : {}),
    // The connections are carried, not edited here yet: a renamed kind's calendar follows it.
    ...(base?.connections
      ? {
          connections: Object.fromEntries(
            Object.entries(base.connections).map(([key, connection]) => [
              key,
              connection.system === "notion"
                ? { ...connection, ...(connection.kind !== undefined ? { kind: follow(connection.kind) } : {}), ...(connection.sources ? { sources: connection.sources.map((source) => ({ ...source, kind: follow(source.kind) })) } : {}) }
                : { ...connection, kind: follow(connection.kind) },
            ]),
          ),
        }
      : {}),
  };
  /*
   * THE STRIP FOLLOWS WHAT IT SHOWS (Roadmap f-device-nav-bar), as the jobs
   * follow their kinds: a screen of a renamed kind's list names it by its
   * new address, and a screen whose place is gone — a kind taken away,
   * a lens no longer drawn — leaves the strip. One that named nothing before
   * is kept for the checker to say.
   */
  const strip = screens.flatMap((screen) => {
    const was = base ? screenPlaceOf(base, screen.place) : undefined;
    if (!was) return [screen];
    if (was.is === "place" && was.place.kind !== null && !was.place.address.startsWith("/places/")) {
      const kind = follow(was.place.kind);
      if (!liveKinds.has(kind)) return [];
      const now = screenPlaceOf(declared, screen.place);
      return [now?.is === "place" && now.place.kind === kind && !now.place.address.startsWith("/places/") ? screen : { ...screen, place: kindPath(schema, kind) }];
    }
    return screenPlaceOf(declared, screen.place) ? [screen] : [];
  });
  const screened = strip.length > 0 ? { ...declared, devices: { ...(base?.devices ?? {}), screens: strip } } : declared;
  /*
   * ITS ROOMS ARE CARRIED, a renamed kind's thread following it and a
   * removed kind's let go, and folded in again as `defineApp` folds them —
   * the message kind and its acts (Graview HQ feature:f-chat-rooms).
   */
  const rooms = base?.rooms ? Object.fromEntries(Object.entries(base.rooms).flatMap(([id, room]) => (room.about === undefined ? [[id, room]] : liveKinds.has(follow(room.about)) ? [[id, { ...room, about: follow(room.about) }]] : []))) : undefined;
  return rooms && Object.keys(rooms).length > 0 ? withRooms({ ...screened, rooms }) : screened;
}

/** The same input, with every node reference to a renamed kind pointing at its new name. */
function followingRenames(input: z.ZodType, follow: (kind: string) => string): z.ZodType {
  const shape = (input as { shape?: Record<string, z.ZodType> }).shape;
  if (!shape) return input;
  const refs = new Map(nodeRefArgs(input).map((ref) => [ref.name, ref]));
  const next: Record<string, z.ZodType> = {};
  for (const [key, type] of Object.entries(shape)) {
    const ref = refs.get(key);
    if (!ref || ref.kinds.length === 0) {
      next[key] = type;
      continue;
    }
    const kinds = ref.kinds.map(follow);
    const ofKind = nodeRef(kinds);
    next[key] = ref.optional ? ofKind.optional() : ofKind;
  }
  return z.object(next);
}

interface BodyContext {
  readonly creates: readonly string[];
  readonly connects: readonly Node[];
  readonly severs: readonly Node[];
  readonly writes: readonly string[];
  readonly on: readonly string[];
  readonly read: Read;
  readonly kindName: Map<string, string>;
  readonly fieldsOf: (kind: Node) => readonly { name: string; type: FieldType; required: boolean; options: string[] | undefined; multiple?: boolean }[];
}

/**
 * A body written from what the act says. Create: a record of the kind with
 * its required fields started; connect or sever: the edge between the
 * subject and a named far end; write: the named fields patched from the
 * arguments. Nothing else is guessed — an act that says none of these is
 * declared with a body that does nothing, and the interface withholds it
 * as an act that would change nothing.
 */
function writtenBody(said: Partial<AnyMutationDefinition> & { name: string }, ctx: BodyContext): AnyMutationDefinition {
  const subjectKinds = ctx.on.length > 0 ? ctx.on : "*";
  const arg = said.subject?.arg ?? "id";
  if (ctx.creates.length > 0) {
    const kind = ctx.creates[0]!;
    const kindNode = ctx.read.ofKind("kind").find((node) => (ctx.kindName.get(node.id) ?? "") === kind);
    const fields = kindNode ? ctx.fieldsOf(kindNode) : [];
    const shape: Record<string, z.ZodType> = { label: z.string().min(1) };
    for (const field of fields) if (field.name !== "label" && field.required && field.type !== "list") shape[field.name] = zodFor(field.type, false, field.options, undefined, field.multiple);
    return {
      ...said,
      input: z.object(shape),
      describe: (args: Record<string, unknown>) => `${said.title ?? said.name}: ${String(args["label"] ?? "")}`,
      apply(context, args: Record<string, unknown>) {
        const started: Record<string, unknown> = {};
        for (const field of fields) {
          if (field.name === "label") continue;
          if (args[field.name] !== undefined) started[field.name] = args[field.name];
          else if (field.required) started[field.name] = defaultFor(field.type, field.options);
        }
        context.addNode({ id: context.freshId(String(args["label"]), kind), kind, label: args["label"], ...started } as never);
      },
    } as AnyMutationDefinition;
  }
  const edgeToTouch = ctx.connects[0] ?? ctx.severs[0];
  if (edgeToTouch) {
    const edgeKind = name(edgeToTouch);
    const targets = ctx.read.out(edgeToTouch.id, "to-kind").map((kind) => ctx.kindName.get(kind.id) ?? name(kind));
    const making = ctx.connects.length > 0;
    return {
      ...said,
      input: z.object({ [arg]: nodeRef(subjectKinds === "*" ? "*" : subjectKinds), to: nodeRef(targets.length > 0 ? targets : "*") }),
      describe: (args: Record<string, unknown>) => `${said.title ?? said.name}: ${String(args[arg])} ${making ? "→" : "⇸"} ${String(args["to"])}`,
      apply(context, args: Record<string, unknown>) {
        const edge = { kind: edgeKind, from: String(args[arg]), to: String(args["to"]) };
        if (making) context.addEdge(edge);
        else context.removeEdge(edge);
      },
    } as AnyMutationDefinition;
  }
  const shape: Record<string, z.ZodType> = { [arg]: nodeRef(subjectKinds === "*" ? "*" : subjectKinds) };
  // A written field is asked for in its own type: the kind's declaration says what a size is.
  const declared = new Map<string, { type: FieldType; options: string[] | undefined; multiple?: boolean }>();
  for (const kindNode of ctx.read.ofKind("kind")) {
    if (!ctx.on.includes(ctx.kindName.get(kindNode.id) ?? "")) continue;
    for (const field of ctx.fieldsOf(kindNode)) declared.set(field.name, { type: field.type, options: field.options, ...(field.multiple ? { multiple: true } : {}) });
  }
  for (const field of ctx.writes) {
    const known = declared.get(field);
    shape[field] = known ? zodFor(known.type, false, known.options, undefined, known.multiple) : z.string().optional();
  }
  return {
    ...said,
    input: z.object(shape),
    describe: (args: Record<string, unknown>) => `${said.title ?? said.name}: ${String(args[arg])}`,
    apply(context, args: Record<string, unknown>) {
      const patch: Record<string, unknown> = {};
      for (const field of ctx.writes) if (args[field] !== undefined) patch[field] = args[field];
      if (Object.keys(patch).length > 0) context.patchNode(String(args[arg]), patch);
    },
  } as AnyMutationDefinition;
}
