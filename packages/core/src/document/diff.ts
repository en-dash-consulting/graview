import { navSentences } from "../nav-findings.js";
import { isTouchedField } from "../graph/touched.js";
import { withArticle } from "../schema/define-node.js";
import { canonicalize } from "./canonical.js";
import { darkLogoSentence, logoParts } from "./logo.js";
import { emojiIconSentence, splashSentence, subtitleSentence, viewsCssSentence, viewsFontsSentence, viewsMotionSentence } from "./brand-check.js";
import { emojiOf } from "../theme/marks.js";
import { quoted, quotedAtTheEnd } from "./quote.js";
import { narrows, rangeWords } from "./range.js";
import { formatWords } from "./format-words.js";
import { upgradeDocument } from "./upgrade.js";
import { isListItem, itemNamed, kindListOf, viewsOfDocument, type ViewItem } from "../view-items.js";
import type { GraviewDocument } from "./schema.js";
import { homeOf, VIEW_SLOTS, viewsOf } from "./views.js";
import { capitalize, listed, lowerFirst } from "../capital.js";
import { kindListWords, sortTypeOfDocumentField } from "../kind-list.js";
import type { HostView, KindList } from "../views/types.js";
import { derivedActsOf, RELATION_ACTS, relationActName } from "../mutations/derived-names.js";
import { documentRelations } from "./relation-acts.js";
import { sightNotices } from "./sight-notices.js";
import { formSentences } from "./form-words.js";
import { roomSentences } from "./room-words.js";
import { FIRST_GRANT, FIRST_SIGHT, grantGone, grantSentence, NO_GRANT_LEFT, NO_SIGHT_LEFT, appTidyingSentence, visitorVotesSentence, archivesSentence, mentionableSentence, tidyingSentence, peopleSentence, sightGone, sightSentence, whoWords } from "./policy-words.js";

/*
 * WHAT A CHANGE TO THE APP MEANS, IN WORDS — and whether data would move.
 *
 * A change is BREAKING when stored records could stop fitting the
 * declaration: a kind or a field removed, a field's type changed, an enum
 * option dropped, a field made required. Breaking changes are previewed with
 * what they would cost (how many records lose a value) and need an explicit
 * acknowledgment before they apply.
 */

export interface DocumentDiff {
  readonly sentences: readonly string[];
  readonly breaking: boolean;
  readonly removedKinds: readonly string[];
  readonly removedFields: readonly { readonly kind: string; readonly field: string }[];
  readonly retypedFields: readonly { readonly kind: string; readonly field: string; readonly from: string; readonly to: string }[];
  readonly droppedOptions: readonly { readonly kind: string; readonly field: string; readonly options: readonly string[] }[];
  readonly removedEdges: readonly { readonly kind: string; readonly edge: string }[];
  readonly newlyRequired: readonly { readonly kind: string; readonly field: string }[];
  /** Number fields whose range no longer takes a value it took (FR-114): records outside it are cleared. */
  readonly narrowedRanges: readonly { readonly kind: string; readonly field: string }[];
  /**
   * The kept views handed in (`views`) whose manifests read a name the stored
   * document declares and the proposed one does not: each would no longer
   * fit the app (HQ feature:f-rename-carries-kept-views). Empty where none
   * was handed, or each was carried (`editDocument`'s `views`).
   */
  readonly brokenViews: readonly BrokenView[];
  /** The rooms the change takes away, by id (Graview HQ feature:f-rooms-edit-ops-and-diff): what was said in each goes with it. */
  readonly removedRooms: readonly string[];
  readonly unchanged: boolean;
}

/** A kept view a change leaves reading what is no longer there: its name, its title, and each name it reads that the change takes away. */
export interface BrokenView {
  readonly name: string;
  readonly title?: string;
  /** Kinds by name, fields as "<kind>'s <field>", relations and declared acts by name. */
  readonly reads: readonly string[];
}

/** What a diff is told beyond the two documents. */
export interface DiffOptions {
  /**
   * The views the host keeps, as they will stand after the change: the
   * manifests `editDocument` carried (`EditOutcome.views`) where the host
   * keeps them in the same change, else the ones it keeps now. A view
   * reading a name the change takes away makes the change breaking.
   */
  readonly views?: readonly HostView[];
}

const keys = <T extends object>(o: T | undefined) => Object.keys(o ?? {});
/** The same meaning, whatever order the keys were written in: compared as documentHash compares. */
const same = (a: unknown, b: unknown) => canonicalize(a) === canonicalize(b);

/** What a change of the app's locale says (FR-178). */
export const localeSentence = (locale: string | undefined): string =>
  locale ? `Days, times, numbers and money are written for ${locale}.` : "Days, times, numbers and money are written for en-US, the default.";

/** What a change of the app's time zone says (Roadmap f-app-time-zone). */
export const timeZoneSentence = (timeZone: string | undefined): string => (timeZone ? `Times are said in ${timeZone}.` : "Times are said on each reader's own clock.");

/** What a change to what a kind follows says (Roadmap f-keep-linked). */
export function derivesSentence(kind: string, derives: { readonly from: string; readonly via: string; readonly set: Readonly<Record<string, unknown>> } | undefined): string {
  const words = (k: string) => k.replace(/-/g, " ");
  if (!derives) return `Each ${words(kind)} no longer follows another record; its records keep the values they hold.`;
  const fields = Object.keys(derives.set);
  return `Each ${words(kind)} follows its ${words(derives.from)} through "${derives.via}": ${fields.length > 1 ? `${fields.slice(0, -1).join(", ")} and ${fields.at(-1)}` : fields[0]} kept in step.`;
}

export function diffDocuments(stored: GraviewDocument, proposed: GraviewDocument, options: DiffOptions = {}): DocumentDiff {
  // A key renamed within the format is not a change (FR-134), nor is a move to the current format (format 2): both are read as this build spells and says them.
  const before = upgradeDocument(stored).document as GraviewDocument;
  const after = upgradeDocument(proposed).document as GraviewDocument;
  const sentences: string[] = [];
  const removedKinds: string[] = [];
  const removedFields: { kind: string; field: string }[] = [];
  const retypedFields: { kind: string; field: string; from: string; to: string }[] = [];
  const droppedOptions: { kind: string; field: string; options: string[] }[] = [];
  const removedEdges: { kind: string; edge: string }[] = [];
  const newlyRequired: { kind: string; field: string }[] = [];
  const narrowedRanges: { kind: string; field: string }[] = [];

  if (before.name !== after.name) sentences.push(`The app is now called ${quoted(after.name)}, where it was ${quotedAtTheEnd(before.name)}`);
  if (!same(before.description, after.description)) sentences.push(after.description === undefined ? "The app has no line under its name." : `The line under the app's name reads ${quotedAtTheEnd(after.description)}`);
  // A kind declared `renamedFrom` an old one continues it: compared as the same kind, said as a rename.
  const continues = new Map<string, string>();
  for (const [kind, spec] of Object.entries(after.kinds)) {
    const from = (spec as { renamedFrom?: string }).renamedFrom;
    if (from && before.kinds[from] && !before.kinds[kind]) {
      continues.set(from, kind);
      sentences.push(`The ${from} kind is renamed to ${kind}; its records are kept.`);
    }
  }
  for (const kind of keys(after.kinds)) if (!before.kinds[kind] && ![...continues.values()].includes(kind)) sentences.push(`A new kind, ${kind}, with ${keys(after.kinds[kind]!.fields).join(", ")}.`);
  for (const kind of keys(before.kinds)) {
    const was = before.kinds[kind]!;
    const now = after.kinds[continues.get(kind) ?? kind];
    if (!now) {
      removedKinds.push(kind);
      sentences.push(`The ${kind} kind is removed, and every ${kind} with it.`);
      continue;
    }
    const renamed = new Map<string, string>();
    for (const [field, f] of Object.entries(now.fields)) {
      const from = (f as { renamedFrom?: string }).renamedFrom;
      if (from && was.fields[from] && !was.fields[field]) {
        renamed.set(field, from);
        sentences.push(`${kind}'s ${from} is renamed to ${field}; its values are kept.`);
      }
    }
    for (const field of keys(now.fields)) {
      const f = now.fields[field]!;
      const old = was.fields[renamed.get(field) ?? field];
      if (!old) {
        const said = formatWords(f, after.brand);
        sentences.push(`${kind} gains a field, ${field} (${f.type}${said ? `, ${said}` : ""}${f.required ? ", required" : ""}).`);
        if (f.required && f.default === undefined) newlyRequired.push({ kind, field });
        continue;
      }
      if (old.type !== f.type) {
        retypedFields.push({ kind, field, from: old.type, to: f.type });
        sentences.push(`${kind}'s ${field} changes from ${old.type} to ${f.type}; values that convert are kept, the rest are cleared.`);
      }
      const dropped = (old.options ?? []).filter((o) => !(f.options ?? []).includes(o));
      if (dropped.length > 0 && old.type === f.type) {
        droppedOptions.push({ kind, field, options: dropped });
        sentences.push(`${kind}'s ${field} no longer offers ${dropped.map((o) => `"${o}"`).join(", ")}; records holding ${dropped.length === 1 ? "it" : "them"} are cleared.`);
      }
      // Written in Markdown or not (FR-180): the values are kept as written either way; only how the record's page draws them changes.
      if (old.type === f.type && f.type === "text" && (old.format === "markdown") !== (f.format === "markdown")) sentences.push(`${kind}'s ${field} ${f.format === "markdown" ? "is now written in Markdown, drawn as prose on the record's page" : "is no longer Markdown; it is drawn as written"}.`);
      const added = (f.options ?? []).filter((o) => !(old.options ?? []).includes(o));
      if (added.length > 0) sentences.push(`${kind}'s ${field} now also offers ${added.map((o) => `"${o}"`).join(", ")}.`);
      if (f.required && !old.required && f.default === undefined) {
        newlyRequired.push({ kind, field });
        sentences.push(`${kind}'s ${field} becomes required; records without one will need it.`);
      }
      // Its range (FR-114), said as the values it takes; a narrower one clears what it no longer takes.
      if (old.type === f.type && (old.min !== f.min || old.max !== f.max || old.step !== f.step)) {
        const narrower = narrows(old, f);
        if (narrower) narrowedRanges.push({ kind, field });
        sentences.push(`${kind}'s ${field} now takes ${rangeWords(f)}, where it took ${rangeWords(old)}${narrower ? "; values outside it are cleared" : ""}.`);
      }
      // What it is said as — money in USD, a percent — in words, with what a value reads as. A text field's Markdown is said above.
      if (f.type !== "text" && (old.format !== f.format || old.unit !== f.unit)) {
        const now = formatWords(f, after.brand);
        const then = formatWords(old, before.brand);
        sentences.push(`${kind}'s ${field} is now said as ${now ?? "a plain number"}, where it was said as ${then?.replace(/ — .*/, "") ?? "a plain number"}; its values are kept.`);
      }
      // A date that repeats, or no longer does: how each record's repeated is dropped with it.
      if (!old.repeats !== !f.repeats) {
        if (old.repeats) removedFields.push({ kind, field: `${field}Repeat` });
        sentences.push(f.repeats ? `${kind}'s ${field} may now repeat.` : `${kind}'s ${field} no longer repeats; how each ${kind} repeated is dropped.`);
      }
      if (!same({ ...old, type: 0, options: 0, required: 0, renamedFrom: 0, min: 0, max: 0, step: 0, format: 0, unit: 0, repeats: 0 }, { ...f, type: 0, options: 0, required: 0, renamedFrom: 0, min: 0, max: 0, step: 0, format: 0, unit: 0, repeats: 0 })) sentences.push(`${kind}'s ${field} is described differently.`);
    }
    for (const field of keys(was.fields)) {
      if (!now.fields[field] && ![...renamed.values()].includes(field)) {
        removedFields.push({ kind, field });
        sentences.push(`${kind} loses its ${field} field, and every value in it.`);
      }
    }
    const renamedEdges = new Set(Object.values(now.edges ?? {}).map((e) => (e as { renamedFrom?: string }).renamedFrom).filter(Boolean));
    for (const [edge, e] of Object.entries(now.edges ?? {})) {
      const from = (e as { renamedFrom?: string }).renamedFrom;
      if (from && was.edges?.[from] && !was.edges?.[edge]) sentences.push(`The "${from}" relation from ${kind} is renamed to "${edge}"; its links are kept.`);
    }
    for (const edge of keys(was.edges)) {
      if (!now.edges?.[edge] && !renamedEdges.has(edge)) {
        removedEdges.push({ kind, edge });
        sentences.push(`The "${edge}" relation from ${kind} is removed, with every link of that kind.`);
      }
    }
    for (const edge of keys(now.edges)) if (!was.edges?.[edge] && !(now.edges?.[edge] as { renamedFrom?: string } | undefined)?.renamedFrom) sentences.push(`${kind} gains a relation, "${edge}".`);
    if (!same(was.label, now.label) || !same(was.describe, now.describe)) sentences.push(`How ${withArticle(kind)} is labeled changes.`);
    // A glance follows its fields: a rename or a removal is already said, so only a different choice is.
    const movedTo = new Map(Object.entries(now.fields).flatMap(([field, f]) => ((f as { renamedFrom?: string }).renamedFrom ? [[(f as { renamedFrom: string }).renamedFrom, field] as const] : [])));
    const wasGlance = (was.glance ?? []).map((field) => movedTo.get(field) ?? field).filter((field) => now.fields[field] || now.computed?.[field] !== undefined || isTouchedField(field));
    if (!same(wasGlance, now.glance ?? [])) sentences.push(`What a glance at ${withArticle(kind)} says changes.`);
    // Its page follows its fields the same way (FR-148): only a different order or grouping is said.
    const moved = (fields: readonly string[] | undefined) => (fields ?? []).map((field) => movedTo.get(field) ?? field).filter((field) => Object.hasOwn(now.fields, field) || (now.computed !== undefined && Object.hasOwn(now.computed, field)) || isTouchedField(field));
    const wasPage = { lead: moved(was.page?.lead), fields: moved(was.page?.fields), groups: (was.page?.groups ?? []).map((group) => ({ title: group.title, fields: moved(group.fields) })).filter((group) => group.fields.length > 0) };
    const nowPage = { lead: [...(now.page?.lead ?? [])], fields: [...(now.page?.fields ?? [])], groups: (now.page?.groups ?? []).map((group) => ({ title: group.title, fields: [...group.fields] })) };
    if (!same(wasPage, nowPage)) sentences.push(`How ${withArticle(kind)}'s page orders its facts changes.`);
    sentences.push(...computedSentences(now.plural ?? was.plural ?? `${kind}s`, was.computed, now.computed));
    // Its roles follow its fields the same way: only a different field for a role is said.
    const wasRoles = Object.fromEntries(Object.entries(was.fieldRoles ?? {}).map(([role, field]) => [role, movedTo.get(field) ?? field]).filter(([, field]) => Object.hasOwn(now.fields, field!)));
    if (!same(wasRoles, now.fieldRoles ?? {})) sentences.push(`Which of ${withArticle(kind)}'s fields is its time, its author or a lens's role changes.`);
    if (!was.people !== !now.people) sentences.push(peopleSentence(after.kinds, continues.get(kind) ?? kind, now.people === true));
    if (!was.mentionable !== !now.mentionable) sentences.push(mentionableSentence(after.kinds, continues.get(kind) ?? kind, now.mentionable === true));
    if ((was.archives === false) !== (now.archives === false)) sentences.push(archivesSentence(after.kinds, continues.get(kind) ?? kind, now.archives !== false));
    // What it follows (Roadmap f-keep-linked).
    if (!same(was.derives, now.derives)) sentences.push(derivesSentence(continues.get(kind) ?? kind, now.derives));
    // What the app's own actor may do on its own, to the kind and to each relation it keeps (`@graview/core/tidying`).
    if ((was.tidying ?? "allowed") !== (now.tidying ?? "allowed")) sentences.push(tidyingSentence(after.kinds, continues.get(kind) ?? kind, undefined, now.tidying ?? "allowed"));
    for (const [relation, edge] of Object.entries(now.edges ?? {})) {
      const before = was.edges?.[edge.renamedFrom ?? relation];
      if (before && (before.tidying === "never") !== (edge.tidying === "never")) sentences.push(tidyingSentence(after.kinds, continues.get(kind) ?? kind, relation, edge.tidying ?? "allowed"));
    }
  }
  sentences.push(...factSentences(before.computed, after.computed));
  for (const [section, noun] of [["acts", "act"], ["rules", "rule"]] as const) {
    const a = before[section] ?? {};
    const b = after[section] ?? {};
    for (const n of keys(b)) if (!(n in a)) sentences.push(`A new ${noun}: ${(b as Record<string, { title?: string }>)[n]!.title ?? n}.`);
    for (const n of keys(a)) if (!(n in b)) sentences.push(`The ${noun} "${(a as Record<string, { title?: string }>)[n]!.title ?? n}" is removed.`);
    for (const n of keys(b)) if (n in a && !same((a as Record<string, unknown>)[n], (b as Record<string, unknown>)[n])) sentences.push(`The ${noun} "${(b as Record<string, { title?: string }>)[n]!.title ?? n}" changes.`);
  }
  sentences.push(...policySentences(before, after));
  // What the app says of suggestions as a whole: the votes at which its own actor makes one.
  const autoAccept = (doc: GraviewDocument) => (doc.tidying as { autoAcceptAt?: number } | undefined)?.autoAcceptAt;
  if (autoAccept(before) !== autoAccept(after)) sentences.push(appTidyingSentence(autoAccept(after)));
  const visitorVotes = (doc: GraviewDocument) => (doc.tidying as { countVisitorVotes?: boolean } | undefined)?.countVisitorVotes === true;
  if (visitorVotes(before) !== visitorVotes(after)) sentences.push(visitorVotesSentence(visitorVotes(after)));
  if (!same(before.brand?.accent, after.brand?.accent) || !same(before.brand?.ground, after.brand?.ground)) sentences.push("The app's colors change.");
  sentences.push(...brandSentences(before.brand ?? {}, after.brand ?? {}, after.name));
  // The app's money (FR-100) and its locale (FR-178), said apart from its colors.
  if (!same(before.brand?.currency, after.brand?.currency)) {
    const currency = after.brand?.currency;
    sentences.push(currency ? `Money is said in ${currency}.` : "Money is said with no currency.");
  }
  if (!same(before.brand?.locale, after.brand?.locale)) sentences.push(localeSentence(after.brand?.locale));
  if (!same(before.brand?.timeZone, after.brand?.timeZone)) sentences.push(timeZoneSentence(after.brand?.timeZone));

  sentences.push(...viewSentences(before, after));
  // The lenses with no place, and the app's views a lens draws, each compared as itself; a kind's list with its arrangement.
  const pictures = (doc: GraviewDocument): LooseLens[] => [...(doc.lenses ?? []), ...viewsOfDocument(doc).filter((item) => !isListItem(item as unknown as ViewItem))];
  sentences.push(...lensSentences(pictures(before), pictures(after)));
  sentences.push(...pagesSentences(before.pages, after.pages, after.kinds, viewsOfDocument(before) as unknown as ViewItem[], viewsOfDocument(after) as unknown as ViewItem[]));
  sentences.push(...workflowSentences(before.workflows, after.workflows));
  // The visitors' forms and the rooms, however the change was made (Graview HQ feature:f-visitor-form-has-its-own-edit, feature:f-rooms-edit-ops-and-diff).
  sentences.push(...formSentences(before.forms, after.forms, after.acts, before.acts));
  const rooms = roomSentences(before.rooms, after.rooms);
  sentences.push(...rooms.sentences);
  for (const k of ["modules", "settings"] as const) if (!same(before[k], after[k])) sentences.push(`The app's ${k} change.`);

  const brokenViews = (options.views ?? []).flatMap((view) => {
    const reads = viewReadsTakenAway(view, before, after);
    return reads.length > 0 ? [{ name: view.name, ...(view.title !== undefined ? { title: view.title } : {}), reads }] : [];
  });
  for (const view of brokenViews) sentences.push(`The view "${view.title ?? view.name}" reads ${listed(view.reads)}, which this change takes away: its manifest would no longer fit the app.`);

  const breaking = removedKinds.length + removedFields.length + retypedFields.length + droppedOptions.length + removedEdges.length + newlyRequired.length + narrowedRanges.length + brokenViews.length + rooms.removed.length > 0;
  return { sentences, breaking, removedKinds, removedFields, retypedFields, droppedOptions, removedEdges, newlyRequired, narrowedRanges, brokenViews, removedRooms: rooms.removed, unchanged: sentences.length === 0 };
}

/**
 * WHAT A KEPT VIEW READS THAT A CHANGE TAKES AWAY: each kind, field,
 * relation and act — declared, or derived for a kind or a relation — its
 * manifest names that the stored document has and the proposed one does
 * not. What the stored document never had — another app's kind, a name
 * already wrong — is not this change's to answer for.
 */
function viewReadsTakenAway(view: HostView, before: GraviewDocument, after: GraviewDocument): string[] {
  const out: string[] = [];
  const add = (name: string) => {
    if (!out.includes(name)) out.push(name);
  };
  const hasEdge = (doc: GraviewDocument, edge: string) => Object.values(doc.kinds).some((spec) => spec.edges?.[edge] !== undefined);
  const pictures = view.pictures;
  const pictureKinds = Array.isArray(pictures) ? pictures.filter((kind): kind is string => typeof kind === "string") : pictures && typeof pictures === "object" ? Object.entries(pictures).filter(([key, value]) => !["width", "records", "most", "thumb"].includes(key) || typeof value === "string" || Array.isArray(value)).map(([key]) => key) : [];
  const kinds = [...(view.attach === "home" ? [] : [view.attach]), ...(view.reads?.kinds ?? []), ...(view.accepts ?? []).map((accept) => accept.kind), ...pictureKinds];
  for (const kind of kinds) if (before.kinds[kind] && !after.kinds[kind]) add(kind);
  const fields: [string, string][] = [...(view.accepts ?? []).map((accept): [string, string] => [accept.kind, accept.field])];
  if (pictures && typeof pictures === "object" && !Array.isArray(pictures))
    for (const kind of pictureKinds) {
      const chosen = (pictures as Record<string, unknown>)[kind];
      for (const field of typeof chosen === "string" ? [chosen] : Array.isArray(chosen) ? chosen : []) if (typeof field === "string") fields.push([kind, field]);
    }
  for (const [kind, field] of fields) if (before.kinds[kind]?.fields[field] && !after.kinds[kind]?.fields[field]) add(`${kind}'s ${field}`);
  for (const edge of view.reads?.edges ?? []) if (hasEdge(before, edge) && !hasEdge(after, edge)) add(edge);
  const actsOf = (doc: GraviewDocument) => new Set([...Object.keys(doc.acts ?? {}), ...Object.keys(doc.kinds).flatMap(derivedActsOf), ...documentRelations(doc.kinds as never).flatMap(([kind, relations]) => relations.flatMap((relation) => RELATION_ACTS.map((act) => relationActName(act, kind, relation))))]);
  const [had, has] = [actsOf(before), actsOf(after)];
  for (const one of view.acts ?? []) {
    const act = typeof one === "string" ? one : one.act;
    if (had.has(act) && !has.has(act)) add(act);
  }
  return out;
}

type Brand = NonNullable<GraviewDocument["brand"]>;
const ROLES = { display: "Headings", body: "Body text", mono: "Code" } as const;

/** The rest of the brand (FR-124, FR-125), key by key: "The logo changes.", "Headings are now set in system-serif." */
function brandSentences(was: Brand, now: Brand, appName: string): string[] {
  const out: string[] = [];
  if (!same(was.name, now.name)) out.push(now.name === undefined ? "The wordmark says the app's name." : `The wordmark says ${now.name}.`);
  const src = (logo: Brand["logo"]) => logoParts(logo)?.light;
  for (const [what, a, b] of [["logo", src(was.logo), src(now.logo)], ["page icon", was.favicon, now.favicon]] as const) {
    if (same(a, b)) continue;
    if (what === "page icon" && emojiOf(b) !== undefined) {
      out.push(emojiIconSentence(emojiOf(b)!, now.logo !== undefined));
      continue;
    }
    out.push(b === undefined ? `The app has no ${what}.` : a === undefined ? `The app gets a ${what}.` : `The ${what} changes.`);
  }
  const alt = (logo: Brand["logo"]) => logoParts(logo)?.alt;
  if (same(src(was.logo), src(now.logo)) && now.logo !== undefined && !same(alt(was.logo), alt(now.logo))) out.push(`The logo is said as ${quotedAtTheEnd(alt(now.logo) ?? now.name ?? appName)}`);
  // Its dark scheme, said as the edit says it.
  const dark = now.logo !== undefined ? darkLogoSentence(was.logo, now.logo) : undefined;
  if (dark) out.push(dark);
  for (const role of ["display", "body", "mono"] as const) {
    const [a, b] = [was.typography?.[role], now.typography?.[role]];
    if (!same(a, b)) out.push(b === undefined ? `${ROLES[role]} go${role === "display" ? "" : "es"} back to Graview's face.` : `${ROLES[role]} ${role === "display" ? "are" : "is"} now set in ${b}.`);
  }
  if (!same(was.shape?.radius, now.shape?.radius)) out.push(now.shape?.radius === undefined ? "Corners go back to Graview's own." : `Corners are now ${now.shape.radius}px.`);
  if (!same(was.shape?.density, now.shape?.density)) out.push(now.shape?.density === undefined ? "Spacing goes back to Graview's own." : `Spacing is now ${now.shape.density} times Graview's own.`);
  for (const kind of [...new Set([...keys(was.accents), ...keys(now.accents)])]) {
    const hue = now.accents?.[kind];
    if (!same(was.accents?.[kind], hue)) out.push(hue === undefined ? `${capitalize(kind)} goes back to its own hue.` : `${capitalize(kind)} is drawn at hue ${hue}°.`);
  }
  if ((was.subtitle === false) !== (now.subtitle === false)) out.push(subtitleSentence(now.subtitle !== false));
  if (!same(was.splash, now.splash)) out.push(splashSentence(now.splash));
  // What every view inherits (Roadmap f-app-wide-view-theme): the stylesheet's presence, its text, and the fade.
  if ((was.views?.css === undefined) !== (now.views?.css === undefined)) out.push(viewsCssSentence(now.views?.css !== undefined));
  else if (!same(was.views?.css, now.views?.css)) out.push("The stylesheet every view is drawn with changes.");
  if ((was.views?.motion === "fade") !== (now.views?.motion === "fade")) out.push(viewsMotionSentence(now.views?.motion));
  if (JSON.stringify(was.views?.fonts ?? []) !== JSON.stringify(now.views?.fonts ?? [])) out.push(viewsFontsSentence(now.views?.fonts));
  if (!same(was.scheme ?? "auto", now.scheme ?? "auto")) out.push(now.scheme === "light" || now.scheme === "dark" ? `The app opens ${now.scheme} when the reader has not chosen.` : "The app follows the reader's system for light and dark.");
  return out;
}

/** How the look of each kind changes, slot by slot: "How a vendor card looks changes." */
function viewSentences(before: GraviewDocument, after: GraviewDocument): string[] {
  const sentences: string[] = [];
  const was = viewsOf(before);
  const now = viewsOf(after);
  for (const kind of [...new Set([...keys(was), ...keys(now)])]) {
    const noun = after.kinds[kind]?.noun ?? before.kinds[kind]?.noun ?? kind;
    const a = /^[aeiou]/i.test(noun) ? "an" : "a";
    for (const slot of VIEW_SLOTS) {
      const old = was[kind]?.[slot];
      const next = now[kind]?.[slot];
      if (same(old, next)) continue;
      if (old === undefined) sentences.push(`${capitalize(a)} ${noun} ${slot} gets a look of its own.`);
      else if (next === undefined) sentences.push(`${capitalize(a)} ${noun} ${slot} goes back to Graview's own look.`);
      else sentences.push(`How ${a} ${noun} ${slot} looks changes.`);
    }
  }
  // The home view (FR-81), which is no kind's.
  const home = [homeOf(before), homeOf(after)] as const;
  if (!same(home[0], home[1])) sentences.push(home[0] === undefined ? "The front page gets a view of its own." : home[1] === undefined ? "The front page goes back to Graview's own." : "The front page changes.");
  return sentences;
}

/** What a kind works out, compared (FR-83, FR-84): "Packages work out "net".", in the kind's own plural. */
function computedSentences(plural: string, was: Record<string, unknown> | undefined, now: Record<string, unknown> | undefined): string[] {
  const out: string[] = [];
  const said = capitalize(plural);
  const exprOf = (c: unknown) => (typeof c === "string" ? c : (c as { expr?: string } | undefined)?.expr);
  for (const name of keys(now)) {
    if (was?.[name] === undefined) out.push(`${said} work out "${name}".`);
    else if (exprOf(was[name]) !== exprOf(now![name])) out.push(`How ${lowerFirst(plural)} work out "${name}" changes.`);
    else if (!same(typeof was[name] === "string" ? { expr: was[name] } : was[name], typeof now![name] === "string" ? { expr: now![name] } : now![name])) out.push(`${said}' "${name}" is described differently.`);
  }
  for (const name of keys(was)) if (now?.[name] === undefined) out.push(`${said} no longer work out "${name}".`);
  return out;
}

/** The whole graph's facts, compared: "The app works out "mapProposed"." */
function factSentences(was: Record<string, unknown> | undefined, now: Record<string, unknown> | undefined): string[] {
  const out: string[] = [];
  const exprOf = (c: unknown) => (typeof c === "string" ? c : (c as { expr?: string } | undefined)?.expr);
  for (const name of keys(now)) {
    if (was?.[name] === undefined) out.push(`The app works out "${name}" of the whole graph.`);
    else if (exprOf(was[name]) !== exprOf(now![name])) out.push(`How the app works out "${name}" changes.`);
    else if (!same(was[name], now![name])) out.push(`The app's "${name}" is described differently.`);
  }
  for (const name of keys(was)) if (now?.[name] === undefined) out.push(`The app no longer works out "${name}".`);
  return out;
}

type LooseLens = Record<string, unknown>;
/** A view by its id, which a new title keeps; a lens with no place by where it is and what it is. */
const lensKey = (lens: LooseLens, index: number) => (typeof lens["id"] === "string" ? `@${lens["id"]}` : `#${index}:${String(lens["name"] ?? "")}`);
const lensName = (lens: LooseLens) => (typeof lens["title"] === "string" ? `A lens "${lens["title"]}"` : `A ${String(lens["draws"] ?? lens["name"] ?? "")} lens`);

/** The lenses, compared by title: "A lens "The packages" is added." */
function lensSentences(before: readonly LooseLens[], after: readonly LooseLens[]): string[] {
  const out: string[] = [];
  const was = new Map(before.map((lens, i) => [lensKey(lens, i), lens]));
  const now = new Map(after.map((lens, i) => [lensKey(lens, i), lens]));
  for (const [key, lens] of now) {
    const old = was.get(key);
    const the = lensName(lens).replace(/^A lens/, "The lens").replace(/^A /, "The ");
    if (!old) out.push(`${lensName(lens)} is added${lens["hidden"] === true ? ", kept off the bar and the page list" : ""}.`);
    else if (!same(old, lens)) {
      // Called something else, at the same address.
      if (typeof old["title"] === "string" && typeof lens["title"] === "string" && old["title"] !== lens["title"]) out.push(`The lens "${old["title"]}" is now "${lens["title"]}"; it is still at /places/${String(lens["id"])}.`);
      // Kept off the lists or put back on them: said as itself, and whatever else changed besides.
      const hiding = (old["hidden"] === true) !== (lens["hidden"] === true);
      if (hiding) out.push(lens["hidden"] === true ? `${the} is kept off the bar and the page list; a link or navigate still reaches it.` : `${the} is listed on the bar and the page list again.`);
      // "Export CSV" offered or not (Roadmap f-view-export-csv), likewise.
      const exporting = (old["export"] === false) !== (lens["export"] === false);
      if (exporting) out.push(lens["export"] === false ? `${the} offers Export CSV to nobody.` : `${the} offers Export CSV again.`);
      const { hidden: _was, export: _wasExported, title: _wasTitle, ...oldRest } = old;
      const { hidden: _now, export: _nowExported, title: _nowTitle, ...rest } = lens;
      const retitled = old["title"] !== lens["title"];
      if ((!hiding && !exporting && !retitled) || !same(oldRest, rest)) out.push(`${the} changes.`);
    }
  }
  for (const [key, lens] of was) if (!now.has(key)) out.push(`${lensName(lens).replace(/^A lens/, "The lens").replace(/^A /, "The ")} is removed.`);
  const order = (lenses: readonly LooseLens[]) => lenses.map(lensKey).filter((key) => was.has(key) && now.has(key));
  if (out.length === 0 && !same(order(before), order(after))) out.push("The lenses are put in a different order.");
  return out;
}

type Arrangement = { order?: readonly string[]; hide?: readonly string[]; first?: string; primary?: readonly string[]; history?: boolean; nav?: unknown } | undefined;

/** The app's workflows (Roadmap f-jobs-declared), by name: added, removed, paused, resumed, or changed. */
function workflowSentences(before: GraviewDocument["workflows"], after: GraviewDocument["workflows"]): string[] {
  if (same(before, after)) return [];
  const out: string[] = [];
  const titled = (workflow: { readonly title?: string } | undefined, name: string) => `“${workflow?.title ?? name}”`;
  for (const name of new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])) {
    const was = before?.[name];
    const now = after?.[name];
    if (same(was, now)) continue;
    if (!was) out.push(`A new workflow, ${titled(now, name)}${now?.status === "paused" ? ", paused" : ""}.`);
    else if (!now) out.push(`The workflow ${titled(was, name)} is removed.`);
    else {
      const { status: wasStatus, ...wasRest } = was;
      const { status: nowStatus, ...nowRest } = now;
      if ((wasStatus ?? "active") !== (nowStatus ?? "active")) out.push(nowStatus === "paused" ? `The workflow ${titled(now, name)} is paused.` : `The workflow ${titled(now, name)} runs again.`);
      if (!same(wasRest, nowRest)) out.push(`The workflow ${titled(now, name)} changes: its next run is a dry run.`);
    }
  }
  return out;
}

/** The arrangement (FR-80), compared part by part. */
function pagesSentences(before: Arrangement, after: Arrangement, kinds: GraviewDocument["kinds"], itemsBefore: readonly ViewItem[], itemsAfter: readonly ViewItem[]): string[] {
  const listsOf = (items: readonly ViewItem[]): Readonly<Record<string, KindList & { hidden?: boolean }>> =>
    Object.fromEntries(items.filter(isListItem).flatMap((item) => (typeof item.of === "string" ? [[item.of, { ...kindListOf(items, item.of), ...(item.hidden === true ? { hidden: true } : {}) }]] : [])));
  const was = { lists: listsOf(itemsBefore) };
  const now = { lists: listsOf(itemsAfter) };
  if (same(before, after) && same(was, now)) return [];
  const out: string[] = [];
  // A host's view by its name (`view:<name>`), said as one.
  const word = (one: string) => (one.startsWith("view:") ? `the view "${one.slice(5)}"` : one);
  if (!same(before?.order, after?.order)) out.push(after?.order && after.order.length > 0 ? `The places are put in a new order: ${after.order.map(word).join(", ")}.` : "The kinds go back to the order they were declared in.");
  if (!same(before?.hide, after?.hide)) {
    const hidden = after?.hide ?? [];
    const shown = (before?.hide ?? []).filter((kind) => !hidden.includes(kind));
    const newly = hidden.filter((kind) => !(before?.hide ?? []).includes(kind));
    if (newly.length > 0) out.push(`The places and the front page leave off ${newly.join(", ")}.`);
    if (shown.length > 0) out.push(`The places and the front page show ${shown.join(", ")} again.`);
  }
  if (!same(before?.first, after?.first)) out.push(after?.first === undefined || after.first.trim().toLowerCase() === "home" ? "The app opens at its home." : after.first.startsWith("view:") ? `The app opens on ${word(after.first)}.` : `The app opens on "${itemsAfter.find((item) => item.id === after.first)?.title ?? after.first}".`);
  if (!same(before?.primary, after?.primary)) out.push(after?.primary && after.primary.length > 0 ? `The bar stands up ${after.primary.map(word).join(", ")} beside Home.` : "The bar stands up the main kinds and their pictures again.");
  // History is on unless it is switched off: `true` and unsaid are one.
  if ((before?.history === false) !== (after?.history === false)) out.push(after?.history === false ? "The app offers no History." : "The app offers History again.");
  // How the nav is drawn, said as `set-nav` says it.
  out.push(...navSentences(before?.nav, after?.nav));
  for (const kind of new Set([...Object.keys(was.lists ?? {}), ...Object.keys(now.lists ?? {})])) {
    const filters = now.lists?.[kind]?.filters;
    if (!same(was.lists?.[kind]?.filters, filters)) out.push(filters && filters.length > 0 ? `The ${kind} list filters by ${filters.join(", ")}.` : `The ${kind} list offers the filters it works out again.`);
    // The order and grouping it opens in, said as the edit says them.
    const spec = kinds[kind] as { fields?: Record<string, { type?: string }>; computed?: Record<string, unknown> } | undefined;
    const words = kindListWords(now.lists?.[kind] ?? {}, (key) => (spec?.computed?.[key] !== undefined ? "number" : sortTypeOfDocumentField(spec?.fields?.[key]?.type)));
    if (!same(was.lists?.[kind]?.sort, now.lists?.[kind]?.sort)) out.push(words.sort ? `The ${kind} list opens ${words.sort}.` : `The ${kind} list opens in its own order again.`);
    if (!same(was.lists?.[kind]?.group, now.lists?.[kind]?.group)) out.push(words.group ? `The ${kind} list opens ${words.group}.` : `The ${kind} list opens ungrouped again.`);
    if (!same(was.lists?.[kind]?.opens, now.lists?.[kind]?.opens)) out.push(now.lists?.[kind]?.opens ? `The ${kind} list opens as "${itemNamed(itemsAfter, now.lists[kind]!.opens!)?.title ?? now.lists[kind]!.opens}".` : `The ${kind} list opens as a list again.`);
    if ((was.lists?.[kind]?.export === false) !== (now.lists?.[kind]?.export === false)) out.push(now.lists?.[kind]?.export === false ? `The ${kind} list offers Export CSV to nobody.` : `The ${kind} list offers Export CSV again.`);
    // Who its page is drawn for (Graview HQ feature:f-kind-list-roles): the page only, its records are the sights'.
    const roles = now.lists?.[kind]?.roles;
    // Kept off the bar's places and the front page, or listed again.
    if ((was.lists?.[kind]?.hidden === true) !== (now.lists?.[kind]?.hidden === true)) out.push(now.lists?.[kind]?.hidden === true ? `The ${kind} list is kept off the bar's places and the front page; its address still reaches it.` : `The ${kind} list is listed on the bar's places and the front page again.`);
    if (!same(was.lists?.[kind]?.roles, roles)) out.push(roles && roles.length > 0 ? `The ${kind} list is drawn only for ${roles.map((role) => `"${role}"`).join(", ")}.` : `The ${kind} list is drawn for everybody again.`);
  }
  if (out.length === 0) out.push("The app's pages change.");
  return out;
}

/**
 * Who may do and see what (FR-170), in the words its edits say: a role, a
 * grant or a sight added or taken away, the first of either and the last.
 * A change those do not say — grants reordered — is "Who may do what changes."
 */
function policySentences(before: GraviewDocument, after: GraviewDocument): string[] {
  if (same(before.policy, after.policy) && same(before.roles, after.roles)) return [];
  const out: string[] = [];
  /** What is in `a` and not in `b`, each one as often as it is there more. */
  const less = <T>(a: readonly T[], b: readonly T[]): T[] => {
    const left = b.map((one) => canonicalize(one));
    return a.filter((one) => {
      const at = left.indexOf(canonicalize(one));
      if (at < 0) return true;
      left.splice(at, 1);
      return false;
    });
  };
  for (const role of less(after.roles ?? [], before.roles ?? [])) out.push(`${capitalize(whoWords([role]))} is a new role.`);
  for (const role of less(before.roles ?? [], after.roles ?? [])) out.push(`${capitalize(whoWords([role]))} is no longer a role.`);
  const [was, now] = [before.policy, after.policy];
  if (!now) out.push("The app has no policy now: everyone may do anything and sees everything.");
  else {
    if (!was) out.push(FIRST_GRANT);
    out.push(...less(was?.grants ?? [], now.grants).map((grant) => grantGone(before, grant)), ...less(now.grants, was?.grants ?? []).map((grant) => grantSentence(after, grant)));
    if (now.grants.length === 0 && (!was || was.grants.length > 0)) out.push(NO_GRANT_LEFT);
    if (!was?.sees?.length && now.sees?.length) out.push(FIRST_SIGHT);
    out.push(...less(was?.sees ?? [], now.sees ?? []).map((sight) => sightGone(before, sight)), ...less(now.sees ?? [], was?.sees ?? []).map((sight) => sightSentence(after, sight)));
    if (was?.sees?.length && !now.sees?.length) out.push(NO_SIGHT_LEFT);
    // What it keeps that nobody asked for, as the edit says it (Graview HQ feature:f-sights-sharp-edges).
    out.push(...sightNotices(before, after).map((notice) => `${notice.message} ${notice.fix}`));
  }
  return out.length > 0 ? out : ["Who may do what changes."];
}
