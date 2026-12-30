import { isTouchedField } from "../graph/touched.js";
import { unfoldedApp } from "../rooms/kind.js";
import type { GraviewApp } from "../app.js";
import type { InvariantDefinition } from "../invariants/types.js";
import type { Policy } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { error, warning, type Finding } from "./findings.js";
import { documentOf } from "./remembered.js";
import { fieldOf } from "./field-spec.js";
import { ANY_RECORD_TARGET, isAnyRecordRelation, linkedRelationOf } from "../schema/linked.js";
import { isRepeatField, repeatedBy, repeatKey } from "../repeat.js";
import { isPlacePoint } from "../geo.js";
import { plainData } from "../own.js";
import { uniqueDeclarationOf, uniqueFieldsOf } from "../unique.js";
import { FORMAT, FORMAT_VERSION, type ComputedSpec, type FieldSpec, type GraviewDocument, type KindSpec, type RuleSpec } from "./schema.js";

/**
 * A DECLARATION, WRITTEN AS A DOCUMENT (FR-01).
 *
 * An app compiled from a document comes back as that document, byte for
 * byte: the compiler remembers where each app came from. A TypeScript app
 * is read for everything that is already data — fields, relations, plurals,
 * lifecycles, rules judged in words, the policy, modules, lenses, settings
 * — and every surface that is code (a label written as a function, an act's
 * body, a rule's evaluate, a migration) is named in a finding instead of
 * being guessed at. What comes back compiles; what it could not say is
 * listed, so "this app cannot be hosted as a document" is a sentence per
 * reason, not a surprise.
 */
export interface ToDocumentResult {
  readonly document: GraviewDocument;
  /** One per surface the document could not express, at the path it would have had. */
  readonly findings: readonly Finding[];
}

export { documentOf, rememberDocument } from "./remembered.js";

/** Write an app as a declaration document, naming every surface the document cannot say. */
/** A declaration's computed fields as a document says them: a duration as its `format`, without the compile's `amount`, an expression alone as its words. */
function unsaid(computed: Readonly<Record<string, string | { readonly expr: string; readonly as?: string; readonly format?: string; readonly amount?: object }>>): Record<string, ComputedSpec> {
  return Object.fromEntries(
    Object.entries(computed).map(([name, entry]) => {
      if (typeof entry === "string") return [name, entry];
      const { as, amount: _, ...rest } = structuredClone(entry);
      if (as === "duration" && rest.format === undefined) (rest as { format?: string }).format = "duration";
      return [name, Object.keys(rest).length === 1 ? rest.expr : rest];
    }),
  ) as Record<string, ComputedSpec>;
}

export function toDocument<S extends AnySchema>(folded: GraviewApp<S>): ToDocumentResult {
  const remembered = documentOf(folded);
  // The app as its author wrote it: its rooms' message kind, acts, grant and sights are the framework's, folded in again as it compiles (Graview HQ feature:f-chat-rooms).
  const app = unfoldedApp(folded);
  if (remembered) return { document: plainData(remembered), findings: [] };

  const findings: Finding[] = [];
  const schema = app.schema as AnySchema;
  const kinds: Record<string, KindSpec> = {};
  for (const kind of schema.kinds as readonly string[]) {
    const definition = schema.tryDefinition(kind) as {
      fields?: { shape?: Record<string, unknown> };
      edges?: Record<string, { to: readonly string[] | "*"; cardinality?: "one" | "many"; description?: string; inverse?: string; appendOnly?: boolean; tidying?: "never" }>;
      plural?: string;
      noun?: string;
      aliases?: readonly string[];
      fieldAliases?: Readonly<Record<string, readonly string[]>>;
      description?: string;
      label?: unknown;
      describe?: unknown;
      lifecycle?: { field: string; retired: readonly (string | number | boolean)[] };
      display?: { glance?: readonly string[]; page?: { lead?: readonly string[]; fields?: readonly string[]; groups?: readonly { title: string; fields: readonly string[] }[] } };
      defaults?: Readonly<Record<string, unknown>>;
      unique?: Readonly<Record<string, unknown>>;
      computed?: KindSpec["computed"];
      fieldRoles?: Readonly<Record<string, string>>;
      people?: boolean;
      mentionable?: boolean;
      persona?: boolean;
      archives?: false;
      tidying?: "never" | "no-links";
      host?: string;
      content?: { readonly editableBy: readonly string[] };
    };
    const at = `kinds.${kind}`;
    const fields: Record<string, FieldSpec> = {};
    // A link to another app's record (FR-171) is a relation in a document: `"to": ["@nick/house/house"]`.
    const linked: Record<string, NonNullable<KindSpec["edges"]>[string]> = {};
    for (const [name, field] of Object.entries(definition?.fields?.shape ?? {})) {
      if (name === "id" || name === "kind") continue;
      const relation = linkedRelationOf(field);
      if (relation) {
        linked[name] = { to: isAnyRecordRelation(relation) ? [ANY_RECORD_TARGET] : relation.kinds.map((kind) => `@${relation.address.startsWith("@") ? relation.address.slice(1) : relation.address}/${kind}`), cardinality: relation.cardinality, ...(relation.description ? { description: relation.description } : {}) };
        continue;
      }
      // How a date repeats is the date's `repeats` in a document, not a field of its own.
      const repeated = isRepeatField(field) ? repeatedBy(name) : undefined;
      if (repeated && definition?.fields?.shape?.[repeated]) continue;
      // Where a place is kept beside it is a document place field's own, not a field of its own.
      if (isPlacePoint(definition?.fields?.shape ?? {}, name)) continue;
      const read = fieldOf(field);
      if ("spec" in read && isRepeatField(definition?.fields?.shape?.[repeatKey(name)]) && (read.spec.type === "date" || read.spec.type === "datetime")) (read.spec as { repeats?: boolean }).repeats = true;
      const beside = definition?.defaults?.[name];
      const aliases = definition?.fieldAliases?.[name];
      const unique = uniqueFieldsOf(definition).find((one) => one.field === name);
      if ("spec" in read) fields[name] = { ...(beside !== undefined && read.spec.default === undefined ? { ...read.spec, default: beside } : read.spec), ...(aliases && aliases.length > 0 ? { aliases: [...aliases] } : {}), ...(unique ? { unique: uniqueDeclarationOf(unique) } : {}) } as FieldSpec;
      else findings.push(error("field-is-code", `${at}.fields.${name}`, `the field "${name}" cannot be written in a document: ${read.why}`));
    }
    if (typeof definition?.label === "function") findings.push(warning("label-is-code", `${at}.label`, `${kind}'s label is a function; the document names it by its first required word field instead`, 'write it as a template, like "{name}"'));
    if (typeof definition?.describe === "function") findings.push(warning("describe-is-code", `${at}.describe`, `${kind}'s describe is a function, which a document cannot carry`, 'write it as a template, like "{status} · {quote|money}"'));
    const edges = Object.fromEntries(
      Object.entries(definition?.edges ?? {}).map(([name, edge]) => [
        name,
        {
          to: edge.to === "*" ? "*" : [...edge.to],
          ...(edge.cardinality ? { cardinality: edge.cardinality } : {}),
          ...(edge.description ? { description: edge.description } : {}),
          ...(edge.inverse ? { inverse: edge.inverse } : {}),
          ...(edge.appendOnly ? { appendOnly: true } : {}),
          ...(edge.tidying ? { tidying: edge.tidying } : {}),
        },
      ]),
    );
    Object.assign(edges, linked);
    // What a glance says, of the fields the document could carry (FR-39); one it could not is named above.
    // How its page orders its facts (FR-148), and what a glance says (a computed field among them), of the fields the document could carry.
    const carried = (names: readonly string[]) => names.filter((name) => Object.hasOwn(fields, name) || (definition?.computed !== undefined && Object.hasOwn(definition.computed, name)) || isTouchedField(name));
    const glance = carried(definition?.display?.glance ?? []);
    const pageLead = carried(definition?.display?.page?.lead ?? []);
    const pageFields = carried(definition?.display?.page?.fields ?? []);
    const pageGroups = (definition?.display?.page?.groups ?? []).map((group) => ({ title: group.title, fields: carried(group.fields) })).filter((group) => group.fields.length > 0);
    const page = pageLead.length > 0 || pageFields.length > 0 || pageGroups.length > 0 ? { ...(pageLead.length > 0 ? { lead: pageLead } : {}), ...(pageFields.length > 0 ? { fields: pageFields } : {}), ...(pageGroups.length > 0 ? { groups: pageGroups } : {}) } : undefined;
    kinds[kind] = {
      fields: Object.keys(fields).length > 0 ? fields : { label: { type: "string", required: true } },
      ...(definition?.noun ? { noun: definition.noun } : {}),
      ...(definition?.aliases && definition.aliases.length > 0 ? { aliases: [...definition.aliases] } : {}),
      ...(definition?.plural ? { plural: definition.plural } : {}),
      ...(definition?.description ? { description: definition.description } : {}),
      ...(definition?.lifecycle ? { lifecycle: { field: definition.lifecycle.field, retired: [...definition.lifecycle.retired] as [string | number | boolean, ...(string | number | boolean)[]] } } : {}),
      ...(glance.length > 0 ? { glance } : {}),
      ...(page ? { page } : {}),
      ...(Object.keys(edges).length > 0 ? { edges: edges as KindSpec["edges"] } : {}),
      // Computed fields are already data: an expression and its words (FR-83). `as` is the declaration's, or what a compile read; a document says neither.
      ...(definition?.computed && Object.keys(definition.computed).length > 0 ? { computed: unsaid(definition.computed) } : {}),
      ...(definition?.fieldRoles ? { fieldRoles: { ...definition.fieldRoles } } : {}),
      ...(definition?.people ? { people: true } : {}),
      ...(definition?.mentionable ? { mentionable: true } : {}),
      ...(definition?.persona ? { persona: true } : {}),
      ...(definition?.archives === false ? { archives: false as const } : {}),
      ...(definition?.tidying ? { tidying: definition.tidying } : {}),
      // Kept by the host (Graview HQ feature:f-host-backed-kinds): said back as it was, and judged again at compile, where only its host's mark lets it stand.
      ...(definition?.host !== undefined ? { host: definition.host } : {}),
      // Page copy (Graview HQ feature:f-site-starter-and-site-mode): one role said as a word, several as a list.
      ...(definition?.content ? { content: { editableBy: definition.content.editableBy.length === 1 ? definition.content.editableBy[0]! : [...definition.content.editableBy] } } : {}),
    } as KindSpec;
  }

  // Acts: the framework derives `edit-<kind>` and `remove-<kind>` from the kinds; any other act's body is code.
  const unwritten = new Set<string>();
  // The host's acts (Graview HQ feature:f-host-backed-kinds) are data, not a body: what to ask the host, on which kind, and who may.
  const hostActs: Record<string, NonNullable<GraviewDocument["acts"]>[string]> = {};
  for (const mutation of app.mutations ?? []) {
    if ((mutation as { derived?: unknown }).derived) continue;
    const asked = mutation as { host?: string; hostKind?: string; by?: readonly ("person" | "agent")[]; title?: string; description?: string; subject?: unknown };
    if (asked.host !== undefined) {
      const kind = asked.hostKind === undefined ? {} : asked.subject ? { on: asked.hostKind } : { creates: asked.hostKind };
      // Its title only where the declaration said one: the compile's own words for it are not written back, so the text stays the one its host marked.
      hostActs[mutation.name] = { ...(asked.title && asked.title !== mutation.name.replace(/-/g, " ") ? { title: asked.title } : {}), ...(asked.description ? { description: asked.description } : {}), ...kind, host: asked.host, ...(asked.by ? { by: [...asked.by] as ["person"] } : {}) };
      continue;
    }
    unwritten.add(mutation.name);
    findings.push(error("act-is-code", `acts.${mutation.name}`, `the act "${mutation.name}" is a function body, which a document cannot carry`, "write it as effects: create, set, connect, sever, remove"));
  }

  // Rules: one judged in words is a document rule; one judged in code is named.
  const rules: Record<string, RuleSpec> = {};
  for (const rule of (app.invariants ?? []) as readonly InvariantDefinition[]) {
    if (!rule.judgment) {
      // And the repairs it works out as it judges (their arguments are the function's too): said by name, so a host knows what it loses.
      const repairs = rule.repairs && rule.repairs.length > 0 ? `, nor the repairs it works out (${rule.repairs.join(", ")})` : "";
      findings.push(error("rule-is-code", `rules.${rule.name}`, `the rule "${rule.name}" is judged by a function, which a document cannot carry${repairs}`, "say what must hold in the rule language (expressionRule)"));
      continue;
    }
    rules[rule.name] = {
      over: rule.scope === "graph" ? "graph" : rule.scope.kind,
      ...(rule.judgment.require ? { require: rule.judgment.require } : {}),
      ...(rule.judgment.covers ? { covers: rule.judgment.covers } : {}),
      ...(rule.judgment.when ? { when: rule.judgment.when } : {}),
      ...(rule.judgment.says ? { says: rule.judgment.says } : {}),
      ...(rule.label ? { title: rule.label } : {}),
      ...(rule.description ? { description: rule.description } : {}),
      ...(rule.repairs && rule.repairs.length > 0 ? { repairs: rule.repairs.map((act) => ({ act })) } : {}),
    } as RuleSpec;
  }

  const policy = app.policy as Policy | undefined;
  // A grant names acts; those the document could not carry go with them, and a grant left with none is said.
  const grants = (policy?.grants ?? []).flatMap((grant, index) => {
    if (grant.mutations === "*") return [{ ...grant }];
    const kept = grant.mutations.filter((name) => !unwritten.has(name));
    if (kept.length === 0) {
      findings.push(warning("grant-for-code", `policy.grants.${index}`, `the grant ${grant.describe ? `"${grant.describe}" ` : ""}allows only acts the document could not carry, so it is left out`));
      return [];
    }
    return [{ ...grant, mutations: kept }];
  });
  if (app.brand) findings.push(warning("brand-is-a-palette", "brand", "the brand is a full palette; a document carries one accent color and derives the rest", 'say { "accent": "#…" }'));
  if ((app.migrations ?? []).length > 0) findings.push(error("migration-is-code", "migrations", "the app's migrations are functions; a document's are ship steps", "write each as steps (stepsMigration)"));

  const document = {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    name: app.name,
    ...(app.address !== undefined ? { address: app.address } : {}),
    ...(app.version ? { version: app.version } : {}),
    kinds,
    ...(schema.computed ? { computed: structuredClone(schema.computed) } : {}),
    ...(Object.keys(hostActs).length > 0 ? { acts: hostActs } : {}),
    ...(Object.keys(rules).length > 0 ? { rules } : {}),
    ...(policy?.roles ? { roles: [...policy.roles] } : {}),
    ...(policy ? { policy: { grants, ...(policy.sees ? { sees: policy.sees.map((sight) => ({ ...sight })) } : {}) } } : {}),
    ...(app.modules ? { modules: modules(app.modules as Record<string, { mutations?: readonly string[] } & Record<string, unknown>>, unwritten) } : {}),
    ...(app.lenses && app.lenses.length > 0 ? { lenses: structuredClone(app.lenses) as unknown as Record<string, unknown>[] } : {}),
    ...(app.pages ? { pages: app.pages as GraviewDocument["pages"] } : {}),
    ...(app.settings ? { settings: app.settings as unknown as Record<string, unknown>[] } : {}),
    ...(app.connections ? { connections: app.connections as GraviewDocument["connections"] } : {}),
    ...(app.forms ? { forms: structuredClone(app.forms) as GraviewDocument["forms"] } : {}),
    ...(app.publishing ? { publishing: structuredClone(app.publishing) as GraviewDocument["publishing"] } : {}),
    ...(app.tidying ? { tidying: structuredClone(app.tidying) as GraviewDocument["tidying"] } : {}),
    // Who it is for and its jobs are data (Roadmap f-app-jobs); a job's next act the document could not carry is left out, as a grant's is.
    ...(app.purpose ? { purpose: { ...structuredClone(app.purpose), ...(app.purpose.jobs ? { jobs: app.purpose.jobs.map((job) => (job.act !== undefined && unwritten.has(job.act) ? (({ act: _act, ...rest }) => structuredClone(rest))(job) : structuredClone(job))) } : {}) } as GraviewDocument["purpose"] } : {}),
    // The screens a device offers are data (Roadmap f-device-nav-bar).
    ...(app.devices ? { devices: structuredClone(app.devices) as GraviewDocument["devices"] } : {}),
    // How it is found by search and AI is data (Graview HQ feature:f-app-found-by-search-and-ai).
    ...(app.findable !== undefined ? { findable: structuredClone(app.findable) as GraviewDocument["findable"] } : {}),
    ...(app.rooms ? { rooms: structuredClone(app.rooms) as GraviewDocument["rooms"] } : {}),
    // View specs are already data: they are the document's views (FR-03).
    // …and the app's views are the list they are said in (format 2): a view offers "Export CSV" unless it says not to, so `export: true` is not written.
    ...((app.viewSpecs && Object.keys(app.viewSpecs).length > 0) || app.home || (app.viewItems?.length ?? 0) > 0
      ? { views: { ...(app.viewSpecs ?? {}), ...(app.home ? { home: app.home } : {}), ...((app.viewItems?.length ?? 0) > 0 ? { items: app.viewItems!.map((item) => structuredClone(item.export === true ? (({ export: _on, ...rest }) => rest)(item) : item)) } : {}) } as unknown as GraviewDocument["views"] }
      : {}),
    // The palette is code; the app's money, locale and time zone are data, and go across (FR-100).
    ...(app.brand?.currency || app.brand?.locale || app.brand?.timeZone
      ? { brand: { ...(app.brand.currency ? { currency: app.brand.currency } : {}), ...(app.brand.locale ? { locale: app.brand.locale } : {}), ...(app.brand.timeZone ? { timeZone: app.brand.timeZone } : {}) } }
      : {}),
  } as GraviewDocument;
  return { document, findings };
}

/** Modules as data, without the acts the document could not carry: those are named already, under `acts`. */
function modules(declared: Record<string, { mutations?: readonly string[] } & Record<string, unknown>>, unwritten: ReadonlySet<string>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(declared).map(([name, module]) => [name, module.mutations ? { ...module, mutations: module.mutations.filter((act) => !unwritten.has(act)) } : module]),
  );
}
