import { capitalize, listed, nameInPassing } from "../capital.js";
import { numberAsRead } from "../days.js";
import type { Primitive } from "../graph/primitives.js";
import { fieldWords, humanizeField, labelOf, nounOf, pluralOf } from "../schema/define-node.js";

/*
 * A CHANGE SAID IN ONE LINE. A sync that patched 66 records was said as
 * every record's id and every field's key, joined — a wall on the timeline
 * that showed a person the store's names and none of the app's. Here a
 * change's primitives are counted by kind and said in the declaration's
 * words: "Changed React tax forms on 52 tenants and 14 migration branches".
 * A record is named only by its label, never its id; a long list is cut to
 * its first few and "and N more". What each kind went through, record by
 * record, is the details a person opens, in the same words.
 */

/** What a change is said against: the declaration's words and the records it touched. */
export interface ChangeWordsContext {
  /** The declaration: plurals, nouns, field labels and record labels. Without it, kinds and fields are said as their names in words. */
  readonly schema?: { tryDefinition(kind: string): unknown };
  /** A record by id, for the kind and label of one a patch names: the graph now, or a snapshot. */
  readonly node?: (id: string) => ({ readonly id: string; readonly kind: string } & Record<string, unknown>) | undefined;
}

/** One change, said: a line a person reads, and the details behind it. */
export interface ChangeSummary {
  /** One short sentence: no ids, no field keys. */
  readonly line: string;
  /** How many records it added, changed or removed. */
  readonly records: number;
  /** One line per kind it touched, the records named by their labels: what a "Details" disclosure shows. */
  readonly details: readonly string[];
}

/** How many of a list a line names before "and N more". */
const FIRST_FEW = 2;
/** How many records a detail line names before "and N more". */
const NAMED = 5;
/** Keys every record keeps that are not a change a person made. */
const QUIET = new Set(["id", "kind"]);

interface Touched {
  readonly added: string[];
  readonly removed: string[];
  readonly changed: Map<string, Set<string>>;
  readonly labels: Map<string, string>;
}

const firstFew = (items: readonly string[], few: number, more: (n: number) => string): string =>
  items.length <= few + 1 ? listed(items) : listed([...items.slice(0, few), more(items.length - few)]);

/**
 * A CHANGE'S PRIMITIVES IN WORDS: counted by kind, fields by their labels,
 * records by theirs. Links are counted, not named.
 */
export function changeWords(primitives: readonly Primitive[], context: ChangeWordsContext = {}): ChangeSummary {
  const definition = (kind: string) => context.schema?.tryDefinition(kind) as Parameters<typeof labelOf>[0] & Parameters<typeof fieldWords>[0] & { readonly noun?: string; readonly plural?: string };
  // Inside a sentence, as a word is: "3 lists" where the kind declares "Lists", "tenants in MRNexus" as written.
  const plural = (kind: string) => nameInPassing(context.schema ? pluralOf(context.schema as never, kind) : `${humanizeField(kind).toLowerCase()}s`);
  const count = (kind: string, n: number) => `${numberAsRead(n)} ${n === 1 ? nounOf(definition(kind), kind) : plural(kind)}`;
  const field = (kind: string, key: string) => nameInPassing(fieldWords(definition(kind), key));

  const kinds = new Map<string, Touched>();
  const kindOfId = new Map<string, string>();
  const touched = (kind: string): Touched => {
    let one = kinds.get(kind);
    if (!one) kinds.set(kind, (one = { added: [], removed: [], changed: new Map(), labels: new Map() }));
    return one;
  };
  // A record's label, only where it is not its id: a label that falls back to the id says nothing a person should read.
  const remember = (into: Touched, node: { readonly id: string; readonly kind: string } & Record<string, unknown>) => {
    let label: string | undefined;
    try {
      label = labelOf(definition(node.kind), node as never);
    } catch {
      label = undefined;
    }
    // A label function reading a field the record lacks says "undefined": that is no name either.
    if (typeof label === "string" && label.trim().length > 0 && label !== node.id && !/^(undefined|null|NaN)$/.test(label.trim())) into.labels.set(node.id, label.trim());
  };
  for (const primitive of primitives) {
    if (primitive.op === "add-node" || primitive.op === "remove-node") kindOfId.set(primitive.node.id, primitive.node.kind);
  }
  const kindOf = (id: string): string | undefined => kindOfId.get(id) ?? context.node?.(id)?.kind;
  let linked = 0;
  let unlinked = 0;
  for (const primitive of primitives) {
    switch (primitive.op) {
      case "add-node":
      case "remove-node": {
        const one = touched(primitive.node.kind);
        (primitive.op === "add-node" ? one.added : one.removed).push(primitive.node.id);
        remember(one, primitive.node as never);
        break;
      }
      case "patch-node":
      case "splice-text": {
        const kind = kindOf(primitive.id) ?? "";
        const keys = primitive.op === "splice-text" ? [primitive.field] : Object.keys(primitive.after).filter((key) => !QUIET.has(key));
        // A record this change added is said as added, its first values with it: not "added “A” and changed note on “A”".
        if (keys.length === 0 || kinds.get(kind)?.added.includes(primitive.id)) break;
        const one = touched(kind);
        for (const key of keys) {
          const ids = one.changed.get(key) ?? new Set<string>();
          ids.add(primitive.id);
          one.changed.set(key, ids);
        }
        const node = context.node?.(primitive.id);
        if (node) remember(one, node);
        break;
      }
      case "add-edge":
        linked++;
        break;
      case "remove-edge":
        unlinked++;
        break;
    }
  }

  const kindWords = (kind: string, n: number) => (kind === "" ? `${numberAsRead(n)} ${n === 1 ? "record" : "records"}` : count(kind, n));
  const fieldOf = (kind: string, key: string) => (kind === "" ? nameInPassing(humanizeField(key)) : field(kind, key));
  const parts: string[] = [];
  const details: string[] = [];
  const named = (one: Touched, ids: readonly string[]) => {
    const labels = ids.map((id) => one.labels.get(id)).filter((label): label is string => label !== undefined);
    return labels.length === 0 ? "" : ` — ${firstFew(labels.map((label) => `“${label}”`), NAMED, (n) => `${numberAsRead(n)} more`)}`;
  };

  for (const [verb, pick] of [["added", (one: Touched) => one.added], ["removed", (one: Touched) => one.removed]] as const) {
    const each = [...kinds].filter(([, one]) => pick(one).length > 0);
    if (each.length === 0) continue;
    const only = each.length === 1 && pick(each[0]![1]).length === 1 ? each[0]![1].labels.get(pick(each[0]![1])[0]!) : undefined;
    parts.push(only ? `${verb} “${only}”` : `${verb} ${firstFew(each.map(([kind, one]) => kindWords(kind, pick(one).length)), 3, (n) => `${numberAsRead(n)} more kinds`)}`);
    for (const [kind, one] of each) details.push(`${capitalize(verb)} ${kindWords(kind, pick(one).length)}${named(one, pick(one))}`);
  }

  const changing = [...kinds].filter(([, one]) => one.changed.size > 0);
  if (changing.length > 0) {
    // Fields by how many records they changed on, the most first; the same words once though two kinds share them.
    const reach = new Map<string, number>();
    for (const [kind, one] of changing) for (const [key, ids] of one.changed) reach.set(fieldOf(kind, key), (reach.get(fieldOf(kind, key)) ?? 0) + ids.size);
    const fields = [...reach].sort((a, b) => b[1] - a[1]).map(([words]) => words);
    const records = changing.map(([kind, one]) => [kind, one, new Set([...one.changed.values()].flatMap((ids) => [...ids]))] as const);
    const total = records.reduce((sum, [, , ids]) => sum + ids.size, 0);
    const lone = total === 1 ? records[0]![1].labels.get([...records[0]![2]][0]!) : undefined;
    const on = lone ? `“${lone}”` : firstFew(records.map(([kind, , ids]) => kindWords(kind, ids.size)), 3, (n) => `${numberAsRead(n)} more kinds`);
    parts.push(`changed ${firstFew(fields, FIRST_FEW, (n) => `${numberAsRead(n)} more fields`)} on ${on}`);
    for (const [kind, one, ids] of records) {
      const keys = [...one.changed].sort((a, b) => b[1].size - a[1].size || fields.indexOf(fieldOf(kind, a[0])) - fields.indexOf(fieldOf(kind, b[0]))).map(([key, changed]) => `${fieldOf(kind, key)}${ids.size > 1 ? ` (${numberAsRead(changed.size)})` : ""}`);
      details.push(`${capitalize(kindWords(kind, ids.size))}: ${keys.length <= NAMED + 1 ? keys.join("; ") : `${keys.slice(0, NAMED).join("; ")} and ${numberAsRead(keys.length - NAMED)} more`}${named(one, [...ids])}`);
    }
  }

  if (linked > 0) parts.push(`added ${numberAsRead(linked)} ${linked === 1 ? "link" : "links"}`);
  if (unlinked > 0) parts.push(`removed ${numberAsRead(unlinked)} ${unlinked === 1 ? "link" : "links"}`);
  if (linked > 0 || unlinked > 0) details.push(capitalize(listed([...(linked > 0 ? [`added ${numberAsRead(linked)} ${linked === 1 ? "link" : "links"}`] : []), ...(unlinked > 0 ? [`removed ${numberAsRead(unlinked)} ${unlinked === 1 ? "link" : "links"}`] : [])])));

  const line = parts.length === 0 ? "Changed nothing" : capitalize(listed(parts));
  const records = new Set([...kinds.values()].flatMap((one) => [...one.added, ...one.removed, ...[...one.changed.values()].flatMap((ids) => [...ids])])).size;
  if (line.length <= CHANGE_LINE_MAX) return { line, details, records };
  // Too much for a line: only what was added, changed and removed, counted.
  const sum = (pick: (one: Touched) => number) => [...kinds.values()].reduce((total, one) => total + pick(one), 0);
  const changedRecords = sum((one) => new Set([...one.changed.values()].flatMap((ids) => [...ids])).size);
  const added = sum((one) => one.added.length);
  const removed = sum((one) => one.removed.length);
  const verbs = [...(added > 0 ? [`added ${numberAsRead(added)}`] : []), ...(changedRecords > 0 ? [`changed ${numberAsRead(changedRecords)}`] : []), ...(removed > 0 ? [`removed ${numberAsRead(removed)}`] : [])];
  const most = Math.max(added, changedRecords, removed);
  const across = kinds.size > 1 ? ` across ${numberAsRead(kinds.size)} kinds` : "";
  const links = [...(linked > 0 ? [`added ${numberAsRead(linked)} ${linked === 1 ? "link" : "links"}`] : []), ...(unlinked > 0 ? [`removed ${numberAsRead(unlinked)} ${unlinked === 1 ? "link" : "links"}`] : [])];
  const said = [...(verbs.length > 0 ? [`${listed(verbs)} ${most === 1 ? "record" : "records"}${across}`] : []), ...links];
  return { line: capitalize(said.join("; ")), details, records };
}

/** The longest sentence a change keeps as it was said; longer, it is said again from what it did. */
export const CHANGE_LINE_MAX = 120;

/**
 * WHETHER A SENTENCE NAMES ONE OF THE RECORDS A CHANGE TOUCHED BY ITS ID,
 * or is the old per-step listing a sync wrote ("seed sync: t-milk is
 * patched: done"). An id a person also reads as the record's own label
 * (`isLabel`) is a name, not an id: "Marked “follow-up” done".
 */
export function namesById(sentence: string, primitives: readonly Primitive[], isLabel: (id: string) => boolean = () => false): boolean {
  if (/^seed sync: |\bis patched: /.test(sentence)) return true;
  const ids = new Set<string>();
  for (const primitive of primitives) {
    if (primitive.op === "add-node" || primitive.op === "remove-node") ids.add(primitive.node.id);
    else if (primitive.op === "patch-node" || primitive.op === "splice-text") ids.add(primitive.id);
    else (ids.add(primitive.edge.from), ids.add(primitive.edge.to));
  }
  for (const id of ids) {
    // A plain word ("today") may be the sentence's own word; an id with a colon, a dash or a digit is the store's.
    if (id.length < 3 || /^\p{L}+$/u.test(id)) continue;
    const at = sentence.indexOf(id);
    // A whole word of the sentence, not a piece of one: "t-milk" in "t-milk is patched", never "do" in "done".
    if (at >= 0 && !/[\w:-]/.test(sentence[at - 1] ?? "") && !/[\w:-]/.test(sentence[at + id.length] ?? "") && !isLabel(id)) return true;
  }
  return false;
}

/**
 * WHETHER A CHANGE'S OWN SENTENCE CAN BE SHOWN AS IT WAS SAID: short, and
 * naming none of the records it touched by id (`namesById`). A gesture's
 * intent ("Added “Call the plumber”") is; a sync's that listed every record
 * it patched is not, and is said again from its primitives (`changeWords`).
 */
export function sayableAsSaid(sentence: string, primitives: readonly Primitive[], isLabel?: (id: string) => boolean): boolean {
  return sentence.length <= CHANGE_LINE_MAX && !namesById(sentence, primitives, isLabel);
}
