import { knownAcrossCopies } from "./across-copies.js";
import { isArchived } from "./graph/archived.js";
import type { GraphDiff } from "./graph/diff.js";
import type { AnyGraphNode, GraphEdge } from "./graph/types.js";
import { nameKey } from "./labels.js";
import { ActRefusal } from "./refused.js";
import { humanizeField, nounOf } from "./schema/define-node.js";

/*
 * A FIELD NO TWO OF A KIND'S RECORDS SHARE (docs/larger-apps.md, D11, P2).
 *
 * A kind declares `unique: { code: true }`, and no two of its live records
 * hold the same code: an act that would make a second is refused, whichever
 * store judges it. Text compares as a name does (`nameKey`): case, marks
 * and compatibility forms folded, spaces trimmed and each run of them one,
 * digits as written, so "Acme" and "acme" are one value and "A-01" and
 * "A-1" are two. That is how an act finds a record by its name and how an
 * import's `match` finds one, so `unique` never admits two records a name
 * could not tell apart. `unique: { code: { asWritten: true } }` compares the
 * text as written instead. A number compares by value.
 *
 * A value is judged when a record is made with it, when it changes, and
 * when a record holding it is brought back or changes kind; an act that
 * leaves it alone is never refused for it, so records that shared a value
 * before the kind declared `unique` stay as they are, and a finding says so
 * (`unique-shared`, `validate-graph.ts`) until somebody tells them apart.
 * An archived record holds no value. A blank text holds none either.
 *
 * Said here once, so the memory store and a storage port judge alike: the
 * port reads its field index (F) for what lies past the records an act
 * holds, and both compare with what is said here.
 *
 * ACROSS THE APP, OR WITHIN WHAT A SEAT SEES. A value is held unique
 * across every record of the kind, so a refusal tells whoever wrote the
 * value that it is taken. `within: "app"` says the field is meant to be
 * unique across the app (an id, a number, a slug, a username), and the
 * checker's warning that a narrow seat may write it
 * (`unique-beside-a-narrow-sight`) is answered. `within: "sight"` holds
 * the value unique only among the records the writing seat sees, with the
 * field in sight (a per-person or per-team label); in a change several
 * seats wrote, each value is judged by the seat that wrote it.
 *
 * WHAT "sight" DOES NOT PROMISE. It is a label, not a key: when someone
 * writes it, no record they see holds it. Records they can't see may.
 * Duplicates become visible when records come into someone's view, and
 * nothing reports them (`sharedValues` leaves the field out). A seat that
 * sees more is held to what it sees, so bringing a record back or renaming
 * one can be refused by a value a narrower seat wrote. An import, a link
 * or a lookup by such a field must refuse or resolve within what the seat
 * sees.
 *
 * WITHIN A RELATION. `within: "team"`, one of the kind's own relations,
 * holds the value among the records linked to the same record through it:
 * two tickets of one team can't share a key, whoever writes it, and two
 * teams can each hold "A-1". A record linked to several through it is held
 * in each. Records with no link through it are one scope among themselves.
 * A link of the relation made or broken is judged as the value written
 * again, so a move into a team that holds the key is refused, and so is
 * leaving a team for no team where a record in no team holds it. A record
 * is in the scope of the record it links to whether that one is archived
 * or not. Records that share a value within one scope are reported, said
 * with the scope (`sharedValues`). The keywords win: a relation named "app"
 * or "sight" can't be named here, and the checker says so.
 */

/**
 * Where a value is held unique: across every record of the kind (`"app"`),
 * among those the writing seat sees (`"sight"`), or among the records
 * linked to the same record through one of the kind's relations (its name,
 * `"team"`). "sight" is a label, not a key: records the writer can't see
 * may hold the value, a seat that sees more will see duplicates, and
 * nothing reports them; don't use it for anything looked up, linked or
 * imported by this value. A relation's scope is a key, held whoever writes.
 */
export type UniqueWithin = "app" | "sight" | (string & {});

/** The relation a value is held unique within, or undefined where it is held across the app or within sight. */
export const relationWithin = (within: UniqueWithin | undefined): string | undefined => (within === undefined || within === "app" || within === "sight" ? undefined : within);

/** Whether two records are in one scope of a relation: they link to one record through it, or neither links to any. */
const oneScope = (asked: readonly string[], other: readonly string[]): boolean => (asked.length === 0 ? other.length === 0 : other.some((one) => asked.includes(one)));

/** The records a record links to through a relation, in id order, each once. */
export const scopesIn = (edges: readonly Pick<GraphEdge, "to">[]): string[] => [...new Set(edges.map((edge) => edge.to))].sort();

/** How a field is held unique: by name (`true`), or as written, and across the app or within the writer's sight. */
export type UniqueDeclaration = true | { readonly asWritten?: true; readonly within?: UniqueWithin };

/** A field a kind holds unique, and how it compares. */
export interface UniqueField {
  readonly field: string;
  readonly asWritten: boolean;
  /** Where it is held unique, as the kind says it; unsaid, across the app. */
  readonly within?: UniqueWithin;
}

/** A declaration's object form read, or undefined where it is not one: only `asWritten: true` and `within: "app" | "sight" | <relation>`, each optional. */
function readObject(said: object): { readonly asWritten: boolean; readonly within?: UniqueWithin } | undefined {
  const { asWritten, within, ...rest } = said as { readonly asWritten?: unknown; readonly within?: unknown };
  if (Object.keys(rest).length > 0 || (asWritten !== undefined && asWritten !== true) || (within !== undefined && (typeof within !== "string" || within === ""))) return undefined;
  return { asWritten: asWritten === true, ...(within !== undefined ? { within: within as UniqueWithin } : {}) };
}

/** A field held unique written as a declaration says it: `true` where it compares by name across the app unsaid, else the object form. */
export function uniqueDeclarationOf(field: Pick<UniqueField, "asWritten" | "within">): UniqueDeclaration {
  if (!field.asWritten && field.within === undefined) return true;
  return { ...(field.asWritten ? { asWritten: true as const } : {}), ...(field.within !== undefined ? { within: field.within } : {}) };
}

type Declares = { readonly unique?: Readonly<Record<string, unknown>> } | undefined;

/** The fields a kind holds unique, in name order. */
export function uniqueFieldsOf(definition: Declares): readonly UniqueField[] {
  const unique = definition?.unique;
  if (!unique) return [];
  const out: UniqueField[] = [];
  for (const field of Object.keys(unique).sort()) {
    const said = unique[field];
    if (said === true) out.push({ field, asWritten: false });
    else if (said !== null && typeof said === "object") {
      const read = readObject(said);
      if (read) out.push({ field, ...read });
    }
  }
  return out;
}

/** The longest text a field index keeps, as written and in its compatibility form, and so the longest a `unique` field holds. */
export const MOST_KEPT_TEXT = 512;

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/** Whether a field index can keep this text: at most `MOST_KEPT_TEXT` characters (twice that in its compatibility form), and one UTF-8 can hold. */
export const keptText = (value: string): boolean => value.length <= MOST_KEPT_TEXT && !LONE_SURROGATE.test(value) && value.normalize("NFKD").length <= 2 * MOST_KEPT_TEXT;

/**
 * WHAT A VALUE IS COMPARED AS, or undefined where it holds nothing: a
 * number by value, a text by `nameKey` (or as written), and nothing else —
 * a blank text, a list, a choice of several, a boolean, a text too long to
 * keep. Two values hold the same where these are equal.
 */
export function uniqueKeyOf(value: unknown, asWritten: boolean): string | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? `n:${value === 0 ? 0 : value}` : undefined;
  if (typeof value !== "string" || value.trim() === "" || !keptText(value)) return undefined;
  return `s:${asWritten ? value : nameKey(value)}`;
}

/** A value a record of a kind is to hold alone: asked of a record made with it, changed to it, or brought back holding it. */
export interface UniqueAsk {
  readonly id: string;
  readonly kind: string;
  readonly field: string;
  readonly asWritten: boolean;
  /** Where it is held unique (`UniqueField.within`). */
  readonly within?: UniqueWithin;
  readonly value: string | number;
  readonly key: string;
  /** Held within a relation: the records this one links to through it after the change, in id order; none where it links to none. */
  readonly scopes?: readonly string[];
}

/** Thrown where an act would give a record a value another live record of its kind holds. */
export class NotUniqueError extends ActRefusal {
  constructor(
    readonly kind: string,
    readonly field: string,
    /** The value the act wrote, as it wrote it. Never the record that holds it, nor that record's text. */
    readonly value: string | number,
    sentence: string,
  ) {
    super(sentence, "invalid");
  }
}
knownAcrossCopies(NotUniqueError, "NotUniqueError");

type DefinitionOf = (kind: string) => (Declares & { readonly noun?: string }) | undefined;

/** The refusal of one value, said with the value the act wrote and nothing of the record that holds it. */
function refusal(definitionOf: DefinitionOf, ask: Pick<UniqueAsk, "kind" | "field" | "asWritten" | "value">, why: string): NotUniqueError {
  const noun = nounOf(definitionOf(ask.kind), ask.kind);
  const field = humanizeField(ask.field).toLowerCase();
  return new NotUniqueError(ask.kind, ask.field, ask.value, why.replace("{noun}", noun).replace("{field}", field));
}

/** Where a change's records and links are read, for a value held within a relation. */
export interface ScopeReader {
  /** A record as the change leaves it. */
  nodeOf(id: string): AnyGraphNode | undefined;
  /** The records a record links to through a relation as the change leaves it, in id order (`scopesIn`). */
  scopesOf(id: string, relation: string): readonly string[];
  /** The same, asked of a record that holds the value: a store may read it where it keeps it, past what it holds in memory. Unasked, `scopesOf`. */
  heldScopesOf?(id: string, relation: string): readonly string[];
}

/**
 * THE VALUES A CHANGE ASKS TO HOLD ALONE, in id then field order: each
 * live record it made, changed a held field of, brought back or moved to
 * another kind, and each `unique` field of its kind that holds a value;
 * and, for a field held within a relation, each live record whose links of
 * that relation the change made or broke. Throws where a text is too long
 * to be held unique.
 */
export function uniqueAsks(definitionOf: DefinitionOf, diff: Pick<GraphDiff, "addedNodes" | "changedNodes"> & Partial<Pick<GraphDiff, "addedEdges" | "removedEdges" | "removedNodes">>, scopes?: ScopeReader): UniqueAsk[] {
  const asks: UniqueAsk[] = [];
  const asked = new Set<string>();
  const ask = (node: AnyGraphNode, changed: (field: string, within: UniqueWithin | undefined) => boolean) => {
    if (isArchived(node)) return;
    for (const { field, asWritten, within } of uniqueFieldsOf(definitionOf(node.kind))) {
      if (!changed(field, within) || asked.has(`${node.id}\u0000${field}`)) continue;
      asked.add(`${node.id}\u0000${field}`);
      const value = (node as Record<string, unknown>)[field];
      if (typeof value === "string" && value.trim() !== "" && !keptText(value)) throw refusal(definitionOf, { kind: node.kind, field, asWritten, value }, LONE_SURROGATE.test(value) ? "A {noun}'s {field} is held unique, so it is text that can be written down whole: this one holds half a character." : `A {noun}'s {field} is held unique, so it is at most ${MOST_KEPT_TEXT} characters.`);
      const key = uniqueKeyOf(value, asWritten);
      if (key === undefined) continue;
      const relation = relationWithin(within);
      asks.push({ id: node.id, kind: node.kind, field, asWritten, ...(within !== undefined ? { within } : {}), value: value as string | number, key, ...(relation !== undefined && scopes ? { scopes: scopes.scopesOf(node.id, relation) } : {}) });
    }
  };
  for (const node of diff.addedNodes) ask(node, () => true);
  for (const { before, after } of diff.changedNodes) {
    const anew = before.kind !== after.kind || isArchived(before);
    ask(after, (field) => anew || (before as Record<string, unknown>)[field] !== (after as Record<string, unknown>)[field]);
  }
  // A link of a relation a value is held within, made or broken: the value judged again in the scope it leaves its record in. A link broken because the record it led to went in the same change is not a move: its records' values are kept, and any they come to share are said (`sharedValues`).
  if (scopes) {
    const removed = new Set((diff.removedNodes ?? []).map((node) => node.id));
    for (const edge of [...(diff.addedEdges ?? []), ...(diff.removedEdges ?? []).filter((one) => !removed.has(one.to))]) {
      const node = scopes.nodeOf(edge.from);
      if (node) ask(node, (_field, within) => within === edge.kind);
    }
  }
  return asks.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : a.field < b.field ? -1 : a.field > b.field ? 1 : 0));
}

/** Where a store reads who else holds a value. */
export interface UniqueReader {
  /** The ids of the live records of a kind this store holds whose field compares as `key`: one lookup in what the store keeps (`Graph.uniqueHolders`), read as no act's own read. */
  holders(kind: string, field: string, asWritten: boolean, key: string): ReadonlySet<string>;
  /** Whether a record this store does not hold holds the value: a port's field index, past an act's working set. */
  beyond?(ask: UniqueAsk): boolean;
  /** Where the change's records and links are read, for a value held within a relation; unasked, such a value is held across the app. */
  scopes?: ScopeReader;
  /**
   * Whether the seat that wrote a value held `within: "sight"` sees this
   * record of the kind, and the field on it: a holder it does not is not
   * counted. Unasked, every holder counts.
   */
  seen?(ask: UniqueAsk, id: string): boolean;
}

/**
 * A CHANGE HELD TO ITS KINDS' `unique` FIELDS: refused with a
 * `NotUniqueError` where a value it asks to hold is held by another live
 * record of the kind. Each value is one lookup in who the store keeps as
 * holding it (`holders`), never a read of the kind.
 */
export function holdUnique(definitionOf: DefinitionOf, diff: Pick<GraphDiff, "addedNodes" | "changedNodes"> & Partial<Pick<GraphDiff, "addedEdges" | "removedEdges" | "removedNodes">>, reader: UniqueReader): void {
  const asks = uniqueAsks(definitionOf, diff, reader.scopes);
  for (const ask of asks) {
    const held = reader.holders(ask.kind, ask.field, ask.asWritten, ask.key);
    const relation = relationWithin(ask.within);
    // Held within the writer's sight: only a holder it sees, with the field, counts, so the answer rests on nothing it may not see. Held within a relation: only a holder in one of its scopes.
    const counts =
      ask.within === "sight" && reader.seen ? (id: string) => reader.seen!(ask, id) : relation !== undefined && ask.scopes && reader.scopes ? (id: string) => oneScope(ask.scopes!, (reader.scopes!.heldScopesOf ?? reader.scopes!.scopesOf)(id, relation)) : () => true;
    let others = false;
    for (const id of held) if (id !== ask.id && counts(id)) {
      others = true;
      break;
    }
    if (!others && !reader.beyond?.(ask)) continue;
    const shown = typeof ask.value === "number" ? String(ask.value) : `"${ask.value}"`;
    const scope = relation === undefined || !ask.scopes ? "" : ask.scopes.length === 0 ? ` in no ${humanizeField(relation).toLowerCase()}` : ` in the same ${humanizeField(relation).toLowerCase()}`;
    throw refusal(definitionOf, ask, ask.asWritten || typeof ask.value === "number" ? `Another {noun}${scope} already has the {field} ${shown}.` : `Another {noun}${scope} already has the {field} ${shown}, as a name compares: case, accents and spacing aside.`);
  }
}

/** Records of a kind that share a `unique` field's value: each group of two or more, by the field. */
export interface SharedValue {
  readonly kind: string;
  readonly field: string;
  readonly asWritten: boolean;
  /** Held within a relation: its name, and the record they all link to through it, or null where none of them links to any. */
  readonly within?: { readonly relation: string; readonly scope: string | null };
  /** The records that share it, in id order. */
  readonly ids: readonly string[];
}

/**
 * THE LIVE RECORDS THAT ALREADY SHARE A `unique` FIELD'S VALUE: what a
 * kind declaring `unique` over stored records finds, near duplicates
 * included ("Acme" and "acme"). In kind, field and first id order. A field
 * held `within: "sight"` is not said: records seen by different seats may
 * share a value, and which seat sees which is no stored record's to say.
 * A field held within a relation is said per scope, read from `edges`:
 * records that share a value and link to one record through it, or that
 * link to none; without `edges` it is not said.
 */
export function sharedValues(definitionOf: DefinitionOf, kinds: Iterable<string>, nodes: Iterable<AnyGraphNode>, edges?: Iterable<GraphEdge>): SharedValue[] {
  const tally = sharedValueTally(definitionOf, kinds, edges !== undefined);
  if (!tally.holds) return [];
  for (const node of nodes) tally.node(node);
  for (const edge of edges ?? []) tally.edge(edge);
  return tally.finish();
}

/** `sharedValues` handed its records and links one at a time, in any order and in as many pieces as a reader holds: the same groups, however it is fed. */
export interface SharedValueTally {
  /** Whether any kind holds a field `sharedValues` would say: where none does, the records need not be handed. */
  readonly holds: boolean;
  node(node: AnyGraphNode): void;
  edge(edge: GraphEdge): void;
  /** The groups, as `sharedValues` says them. Once, after the last record and link. */
  finish(): SharedValue[];
}

/** A group of records that hold one value, as a tally keeps it: the field and how it compares, where it is held, and the records. */
export interface SharedGroupOf {
  readonly kind: string;
  readonly field: string;
  readonly asWritten: boolean;
  readonly within?: SharedValue["within"];
}

/** A record's value held within a relation, kept until its links are in: its scopes are the records it links to through that relation. */
export interface ScopedValue {
  readonly id: string;
  readonly kind: string;
  readonly field: string;
  readonly asWritten: boolean;
  readonly key: string;
  readonly relation: string;
}

/**
 * WHERE A TALLY KEEPS WHAT IT IS HANDED (Cloud PS-9): in memory for
 * `sharedValueTally`, or in a storage port for a migration planned in
 * steps, so what a tally keeps outlives the call that fed it.
 */
export interface SharedValueKeep {
  /** A record's value under its group (`sharedGroupKey`): one held across the app as it comes, one held within a relation once its scope is known. */
  group(at: string, one: SharedGroupOf, id: string): void;
  /** A record's value held within a relation, waiting for its links. */
  scoped(entry: ScopedValue): void;
  /** A record's link through a relation some field is held unique within. */
  link(from: string, relation: string, to: string): void;
}

/** What a tally is fed: the records and links, in any order and in any number of pieces. */
export interface SharedValueFeed {
  /** Whether any kind holds a field `sharedValues` would say: where none does, the records need not be handed. */
  readonly holds: boolean;
  node(node: AnyGraphNode): void;
  edge(edge: GraphEdge): void;
}

/** A group's key, said whole, so no kind, field, value or scope can run into the next and two groups never meet. */
export const sharedGroupKey = (kind: string, field: string, key: string, scope: string | null): string => JSON.stringify([kind, field, key, scope]);

/** The groups a record's value held within a relation joins, its links through that relation read (`to`, each link's far end): one a scope, or the one of no scope. */
export function scopedGroups(entry: ScopedValue, to: readonly string[]): { readonly at: string; readonly one: SharedGroupOf }[] {
  const scopes: (string | null)[] = scopesIn(to.map((one) => ({ to: one })));
  if (scopes.length === 0) scopes.push(null);
  return scopes.map((scope) => ({ at: sharedGroupKey(entry.kind, entry.field, entry.key, scope), one: { kind: entry.kind, field: entry.field, asWritten: entry.asWritten, within: { relation: entry.relation, scope } } }));
}

const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The groups said as `sharedValues` says them: those of more than one record, each one's ids in id order, the groups in kind, field, first id and scope order. */
export function sharedGroupsSaid(groups: Iterable<SharedGroupOf & { readonly ids: readonly string[] }>): SharedValue[] {
  return [...groups]
    .filter((one) => one.ids.length > 1)
    .map((one) => ({ kind: one.kind, field: one.field, asWritten: one.asWritten, ...(one.within !== undefined ? { within: one.within } : {}), ids: [...one.ids].sort(byString) }))
    .sort((a, b) => byString(a.kind, b.kind) || byString(a.field, b.field) || byString(a.ids[0]!, b.ids[0]!) || byString(a.within?.scope ?? "", b.within?.scope ?? ""));
}

/**
 * `sharedValues` fed to a keep of the caller's (Cloud PS-9): a value held
 * across the app goes under its group as its record is handed; one held
 * within a relation is kept by its record until every link is in, since a
 * record's scopes are its links and those may come after it.
 */
export function sharedValueFeed(definitionOf: DefinitionOf, kinds: Iterable<string>, keep: SharedValueKeep, withEdges = true): SharedValueFeed {
  const fieldsOf = new Map<string, readonly UniqueField[]>();
  for (const kind of kinds) {
    const fields = uniqueFieldsOf(definitionOf(kind)).filter((one) => one.within !== "sight" && (withEdges || relationWithin(one.within) === undefined));
    if (fields.length > 0) fieldsOf.set(kind, fields);
  }
  // Each record's links by relation: only those a held field is within.
  const relations = new Set([...fieldsOf.values()].flatMap((fields) => fields.flatMap((one) => relationWithin(one.within) ?? [])));
  return {
    holds: fieldsOf.size > 0,
    node(node) {
      if (isArchived(node)) return;
      for (const { field, asWritten, within } of fieldsOf.get(node.kind) ?? []) {
        const key = uniqueKeyOf((node as Record<string, unknown>)[field], asWritten);
        if (key === undefined) continue;
        const relation = relationWithin(within);
        if (relation === undefined) keep.group(sharedGroupKey(node.kind, field, key, null), { kind: node.kind, field, asWritten }, node.id);
        else keep.scoped({ id: node.id, kind: node.kind, field, asWritten, key, relation });
      }
    },
    edge(edge) {
      if (relations.has(edge.kind)) keep.link(edge.from, edge.kind, edge.to);
    },
  };
}

/** A keep in memory, and the groups it holds said (`sharedGroupsSaid`), its values held within a relation grouped by the links it was handed. Said once, after the last record and link. */
export function memorySharedKeep(): SharedValueKeep & { said(): SharedValue[] } {
  const links = new Map<string, string[]>();
  const groups = new Map<string, SharedGroupOf & { readonly ids: string[] }>();
  const scoped: ScopedValue[] = [];
  const group = (at: string, one: SharedGroupOf, id: string) => {
    const kept = groups.get(at) ?? { ...one, ids: [] };
    kept.ids.push(id);
    groups.set(at, kept);
  };
  return {
    group,
    scoped: (entry) => void scoped.push(entry),
    link(from, relation, to) {
      const at = JSON.stringify([from, relation]);
      links.set(at, [...(links.get(at) ?? []), to]);
    },
    said() {
      for (const entry of scoped) for (const { at, one } of scopedGroups(entry, links.get(JSON.stringify([entry.id, entry.relation])) ?? [])) group(at, one, entry.id);
      return sharedGroupsSaid(groups.values());
    },
  };
}

/**
 * `sharedValues` as a tally (Cloud PS-9), kept in memory: a value held
 * across the app is grouped as its record is handed; one held within a
 * relation is kept by its record until every link is in. Neither the order
 * records and links come in nor how they are cut into pieces changes a
 * group, nor the order they are said in: each group's ids are said in id
 * order, and the groups in kind, field, first id and scope order.
 */
export function sharedValueTally(definitionOf: DefinitionOf, kinds: Iterable<string>, withEdges = true): SharedValueTally {
  const keep = memorySharedKeep();
  const feed = sharedValueFeed(definitionOf, kinds, keep, withEdges);
  return { holds: feed.holds, node: (node) => feed.node(node), edge: (edge) => feed.edge(edge), finish: () => keep.said() };
}
