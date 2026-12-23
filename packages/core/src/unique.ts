import { knownAcrossCopies } from "./across-copies.js";
import { isArchived } from "./graph/archived.js";
import type { GraphDiff } from "./graph/diff.js";
import type { AnyGraphNode } from "./graph/types.js";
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
 */

/**
 * Where a value is held unique: across every record of the kind (`"app"`),
 * or among those the writing seat sees (`"sight"`). "sight" is a label, not
 * a key: records the writer can't see may hold the value, a seat that sees
 * more will see duplicates, and nothing reports them; don't use it for
 * anything looked up, linked or imported by this value.
 */
export type UniqueWithin = "app" | "sight";

/** How a field is held unique: by name (`true`), or as written, and across the app or within the writer's sight. */
export type UniqueDeclaration = true | { readonly asWritten?: true; readonly within?: UniqueWithin };

/** A field a kind holds unique, and how it compares. */
export interface UniqueField {
  readonly field: string;
  readonly asWritten: boolean;
  /** Where it is held unique, as the kind says it; unsaid, across the app. */
  readonly within?: UniqueWithin;
}

/** A declaration's object form read, or undefined where it is not one: only `asWritten: true` and `within: "app" | "sight"`, each optional. */
function readObject(said: object): { readonly asWritten: boolean; readonly within?: UniqueWithin } | undefined {
  const { asWritten, within, ...rest } = said as { readonly asWritten?: unknown; readonly within?: unknown };
  if (Object.keys(rest).length > 0 || (asWritten !== undefined && asWritten !== true) || (within !== undefined && within !== "app" && within !== "sight")) return undefined;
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

/**
 * THE VALUES A CHANGE ASKS TO HOLD ALONE, in id then field order: each
 * live record it made, changed a held field of, brought back or moved to
 * another kind, and each `unique` field of its kind that holds a value.
 * Throws where a text is too long to be held unique.
 */
export function uniqueAsks(definitionOf: DefinitionOf, diff: Pick<GraphDiff, "addedNodes" | "changedNodes">): UniqueAsk[] {
  const asks: UniqueAsk[] = [];
  const ask = (node: AnyGraphNode, changed: (field: string) => boolean) => {
    if (isArchived(node)) return;
    for (const { field, asWritten, within } of uniqueFieldsOf(definitionOf(node.kind))) {
      if (!changed(field)) continue;
      const value = (node as Record<string, unknown>)[field];
      if (typeof value === "string" && value.trim() !== "" && !keptText(value)) throw refusal(definitionOf, { kind: node.kind, field, asWritten, value }, LONE_SURROGATE.test(value) ? "A {noun}'s {field} is held unique, so it is text that can be written down whole: this one holds half a character." : `A {noun}'s {field} is held unique, so it is at most ${MOST_KEPT_TEXT} characters.`);
      const key = uniqueKeyOf(value, asWritten);
      if (key !== undefined) asks.push({ id: node.id, kind: node.kind, field, asWritten, ...(within !== undefined ? { within } : {}), value: value as string | number, key });
    }
  };
  for (const node of diff.addedNodes) ask(node, () => true);
  for (const { before, after } of diff.changedNodes) {
    const anew = before.kind !== after.kind || isArchived(before);
    ask(after, (field) => anew || (before as Record<string, unknown>)[field] !== (after as Record<string, unknown>)[field]);
  }
  return asks.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : a.field < b.field ? -1 : a.field > b.field ? 1 : 0));
}

/** Where a store reads who else holds a value. */
export interface UniqueReader {
  /** The ids of the live records of a kind this store holds whose field compares as `key`: one lookup in what the store keeps (`Graph.uniqueHolders`), read as no act's own read. */
  holders(kind: string, field: string, asWritten: boolean, key: string): ReadonlySet<string>;
  /** Whether a record this store does not hold holds the value: a port's field index, past an act's working set. */
  beyond?(ask: UniqueAsk): boolean;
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
export function holdUnique(definitionOf: DefinitionOf, diff: Pick<GraphDiff, "addedNodes" | "changedNodes">, reader: UniqueReader): void {
  const asks = uniqueAsks(definitionOf, diff);
  for (const ask of asks) {
    const held = reader.holders(ask.kind, ask.field, ask.asWritten, ask.key);
    // Held within the writer's sight: only a holder it sees, with the field, counts, so the answer rests on nothing it may not see.
    const counts = ask.within === "sight" && reader.seen ? (id: string) => reader.seen!(ask, id) : () => true;
    let others = false;
    for (const id of held) if (id !== ask.id && counts(id)) {
      others = true;
      break;
    }
    if (!others && !reader.beyond?.(ask)) continue;
    const shown = typeof ask.value === "number" ? String(ask.value) : `"${ask.value}"`;
    throw refusal(definitionOf, ask, ask.asWritten || typeof ask.value === "number" ? `Another {noun} already has the {field} ${shown}.` : `Another {noun} already has the {field} ${shown}, as a name compares: case, accents and spacing aside.`);
  }
}

/** Records of a kind that share a `unique` field's value: each group of two or more, by the field. */
export interface SharedValue {
  readonly kind: string;
  readonly field: string;
  readonly asWritten: boolean;
  /** The records that share it, in id order. */
  readonly ids: readonly string[];
}

/**
 * THE LIVE RECORDS THAT ALREADY SHARE A `unique` FIELD'S VALUE: what a
 * kind declaring `unique` over stored records finds, near duplicates
 * included ("Acme" and "acme"). In kind, field and first id order. A field
 * held `within: "sight"` is not said: records seen by different seats may
 * share a value, and which seat sees which is no stored record's to say.
 */
export function sharedValues(definitionOf: DefinitionOf, kinds: Iterable<string>, nodes: Iterable<AnyGraphNode>): SharedValue[] {
  const fieldsOf = new Map<string, readonly UniqueField[]>();
  for (const kind of kinds) {
    const fields = uniqueFieldsOf(definitionOf(kind)).filter((one) => one.within !== "sight");
    if (fields.length > 0) fieldsOf.set(kind, fields);
  }
  if (fieldsOf.size === 0) return [];
  const groups = new Map<string, { readonly kind: string; readonly field: string; readonly asWritten: boolean; readonly ids: string[] }>();
  for (const node of nodes) {
    if (isArchived(node)) continue;
    for (const { field, asWritten } of fieldsOf.get(node.kind) ?? []) {
      const key = uniqueKeyOf((node as Record<string, unknown>)[field], asWritten);
      if (key === undefined) continue;
      const at = `${node.kind}\u0000${field}\u0000${key}`;
      const group = groups.get(at) ?? { kind: node.kind, field, asWritten, ids: [] };
      group.ids.push(node.id);
      groups.set(at, group);
    }
  }
  const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return [...groups.values()]
    .filter((group) => group.ids.length > 1)
    .map((group) => ({ ...group, ids: [...group.ids].sort(byString) }))
    .sort((a, b) => byString(a.kind, b.kind) || byString(a.field, b.field) || byString(a.ids[0]!, b.ids[0]!));
}
