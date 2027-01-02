import { isArchived } from "../graph/archived.js";
import type { AnyGraphNode } from "../graph/types.js";
import { compareByOrder, meetsWhere, orderValuesOf, type LinkedOf, type OrderTerm, type WhereTerm } from "../kind-where.js";
import { mayKeepField } from "../permissions/sight.js";
import type { Principal } from "../permissions/types.js";
import { MESSAGE_KIND } from "../rooms/shape.js";
import type { AnySchema } from "../schema/schema.js";
import { indexedPart } from "./field-index.js";
import { compareKeys, decodeKey, encodeKey, type Key, type KeyRange } from "./key.js";
import { hexOf } from "./kept.js";
import { layout, type IndexedValue } from "./layouts.js";
import type { Lead, PortStore, Read, SeatPageAsk } from "./port-store.js";
import { cursorAfter, cursorKey, type Count } from "./seams.js";

/*
 * A KIND'S LIST NARROWED BY `where` AND PUT IN `order`, THROUGH THE PORT
 * (Graview HQ feature:f-page-opens-on-windows): what `useKind` asks of a
 * kind, judged as `@graview/core/kind-pages` judges it over the whole
 * store (`kind-where.ts`), so a view reads the same records in the same
 * places on a page that opens on windows.
 *
 * Two ways to read one, chosen by the declaration and the seat alone,
 * never by the records:
 *
 * - LED BY THE FIELD INDEX. A `where` of one field F keeps, in the order
 *   the records were added, for a seat whose read of the kind is the kind
 *   whole (K) or led by F on that same field: the entries of the values
 *   asked (those the seat's own `where` may show, where it has one), each
 *   judged by the seat's whole sight, counted from F's counts where the
 *   seat's sight is. Taken only where the field is served to the seat as
 *   it is kept on every record it sees: a scalar no sight keeps from any
 *   role, of a kind whose records are served as kept, and a value that
 *   names a record the seat may not see is asked of no record, since every
 *   field holding it is cleared. A window on it is matched on commit from
 *   the entries the commit wrote, as a `where` sight's is.
 * - JUDGED IN MEMORY. Anything else: every record of the kind the seat is
 *   served, read through its own sight-led read as a list in its declared
 *   arrangement is (up to `NARROWED_READS` budgets of rows), each matched
 *   as it is served, put in order, and the page past where the last one
 *   ended cut from that. A relation's term reads the links of each record
 *   it names that the seat sees. A window on it is read again when a commit
 *   changes the kind or a record a relation's term names.
 *
 * What is read never turns on the values asked of a field or an order: a
 * field kept from the seat matches nothing and sorts as missing, as the
 * records it is served hold it.
 */

/** How many reads of a kind's budget a list judged in memory reads on through before it is narrowed within what it read. */
const NARROWED_READS = 16;

/** The most bytes a cursor's key takes, so a door seals every one in one block of its padding (`window-cursor.ts`). */
const MOST_CURSOR_KEY = 600;

/** The longest text a cursor keeps of a value it orders by: past it, two values that begin alike are taken as one. */
const MOST_CURSOR_TEXT = 120;

/** Whether a list is asked narrowed or put in order. */
export const isNarrowed = (ask: Pick<SeatPageAsk, "where" | "order">): boolean => (ask.where?.length ?? 0) > 0 || (ask.order?.length ?? 0) > 0;

/** A value as F keys it, as text: what tells two values apart. */
const keyed = (value: IndexedValue): string => hexOf(layout.F.count("", "", value));

/** A field's declared type, unwrapped of optional, nullable and default: whether it holds one value, never a list or an object. */
function scalarField(schema: AnySchema, kind: string, field: string): boolean {
  const shape = ((schema.tryDefinition(kind)?.fields as { readonly shape?: Readonly<Record<string, unknown>> } | undefined)?.shape ?? {}) as Readonly<Record<string, unknown>>;
  if (!Object.hasOwn(shape, field)) return false;
  let at: unknown = shape[field];
  for (let depth = 0; depth < 8; depth++) {
    const def = (at as { readonly _zod?: { readonly def?: { readonly type?: string; readonly innerType?: unknown } } } | undefined)?._zod?.def;
    if (!def) return false;
    if (def.innerType !== undefined && (def.type === "optional" || def.type === "nullable" || def.type === "default" || def.type === "prefault" || def.type === "readonly" || def.type === "catch")) {
      at = def.innerType;
      continue;
    }
    return def.type === "string" || def.type === "enum" || def.type === "number" || def.type === "boolean" || def.type === "literal";
  }
  return false;
}

/**
 * THE F LEAD A NARROWED LIST IS READ BY, or undefined where it is judged in
 * memory: said by the declaration, the seat's own lead and the values
 * asked, never by what the records hold.
 */
export function indexedLead<S extends AnySchema>(store: PortStore<S>, seat: Principal, ask: SeatPageAsk, lead: Lead): Extract<Lead, { by: "F" }> | undefined {
  if ((ask.order?.length ?? 0) > 0 || ask.where?.length !== 1) return undefined;
  const term = ask.where[0]!;
  if (!("field" in term)) return undefined;
  const { kind } = ask;
  const { field } = term;
  // A message is served its askers apart, otherwise than it is kept.
  if (kind === MESSAGE_KIND || !store.shape.indexed(kind).includes(field)) return undefined;
  if (!scalarField(store.options.app.schema, kind, field) || mayKeepField(store.policy?.sees as never, kind, field)) return undefined;
  const parts: IndexedValue[] = [];
  for (const value of term.values) {
    const part = indexedPart(value);
    if (part === undefined) return undefined;
    // A value naming a record the seat may not see is cleared from every field that holds it: no record holds it as the seat is served it.
    if (typeof value === "string" && !store.seesId(seat, value)) continue;
    parts.push(part);
  }
  const asked = new Map(parts.map((value) => [keyed(value), value]));
  if (lead.by === "K") return { by: "F", field: [...asked.values()].map((value) => ({ field, value })), counted: true };
  // A seat whose own `where` leads with the same field: the values asked that it may be shown.
  if (lead.by === "F" && lead.field.every((one) => one.field === field)) return { by: "F", field: lead.field.filter((one) => asked.has(keyed(one.value))), counted: lead.counted };
  return undefined;
}

/** A record the seat is served, with its K key. */
export interface NarrowedEntry {
  readonly node: AnyGraphNode;
  readonly key: Key;
}

/** Every record of a kind a seat is served, read on through its own sight-led read, and whether the read stopped short of the end. */
export interface ServedWhole {
  readonly shown: readonly NarrowedEntry[];
  readonly ranges: readonly KeyRange[];
  readonly led: Lead["by"];
  readonly cut: boolean;
}

/** The records each seat is served of a kind, read once a head and an instant, by store. */
const wholeReads = new WeakMap<object, { readonly head: number; readonly instant: number; readonly held: Map<string, ServedWhole> }>();

/**
 * EVERY RECORD OF A KIND A SEAT IS SERVED, in rank order, up to `reads`
 * budgets of rows: a read cut by its budget is read on from where it
 * stopped, so which records are read turns on the records the seat is
 * served, not on how many it is not that come first. Read once a head and
 * an instant for every list of the kind the seat narrows, orders or
 * arranges.
 */
export function servedWholeOf<S extends AnySchema>(store: PortStore<S>, seat: Principal, kind: string, reads = NARROWED_READS): ServedWhole {
  const asOf = store.head;
  const instant = store.wallNow();
  let held = wholeReads.get(store);
  if (held?.head !== asOf || held.instant !== instant || held.held.size >= 256) wholeReads.set(store, (held = { head: asOf, instant, held: new Map() }));
  const asked = JSON.stringify([seat, kind, store.budget, reads]);
  const kept = held.held.get(asked);
  if (kept) return kept;
  let whole = store.read(seat, { kind, limit: store.budget });
  const items = [...whole.page.items];
  const ranges = [...whole.ranges, ...(whole.counted ?? [])];
  for (let read = 1; whole.page.cursor && items.length < store.budget && read < reads; read++) {
    whole = store.read(seat, { kind, limit: store.budget - items.length, after: whole.page.cursor });
    items.push(...whole.page.items);
    ranges.push(...whole.ranges, ...(whole.counted ?? []));
  }
  const records = store.load(items.map((node) => node.id));
  const shown = items.flatMap((node, at) => (records[at] ? [{ node, key: store.kindKey(kind, records[at]!) }] : []));
  const one: ServedWhole = { shown, ranges, led: whole.page.led, cut: whole.page.cursor !== undefined || whole.page.partly === true };
  held.held.set(asked, one);
  return one;
}

/** What a relation's terms read: the records each id it names is joined to, that way, where the seat sees that id; and whether a record's links were read no further under the budget. */
export interface Linked {
  readonly of: LinkedOf;
  readonly cut: boolean;
  /** The links read, which a window is matched against. */
  readonly ranges: readonly KeyRange[];
}

/**
 * THE LINKS A NARROWED LIST'S RELATION TERMS READ: for each id a term
 * names that the seat sees, the records the relation joins it to the
 * other way, every id together under one budget. An id the seat may not see and one no
 * record has are alike: nothing is joined to either.
 */
export function linkedOf<S extends AnySchema>(store: PortStore<S>, seat: Principal, where: readonly WhereTerm[], sees: (id: string) => boolean = (id) => {
  const record = store.recordOf(id);
  return record !== undefined && !isArchived(record.node) && store.shownTo(seat, id) !== undefined;
}): Linked {
  const joined = new Map<string, ReadonlySet<string>>();
  const ranges: KeyRange[] = [];
  let cut = false;
  // One budget for every id every term names: an ask of many ids reads no more than an ask of one.
  let read = 0;
  for (const term of where) {
    if (!("relation" in term)) continue;
    const back = term.direction === "out" ? "in" : "out";
    for (const id of term.values) {
      const asked = JSON.stringify([term.relation, term.direction, id]);
      if (joined.has(asked)) continue;
      const range = layout.E.of(id, term.relation, back);
      ranges.push(range);
      const ids = new Set<string>();
      if (sees(id) && !cut) {
        for (const [key] of store.port.scan({ ...range, limit: store.budget - read + 1 })) {
          if (++read > store.budget) {
            cut = true;
            break;
          }
          ids.add(String(decodeKey(key).at(-1)));
        }
      }
      joined.set(asked, ids);
    }
  }
  return {
    cut,
    ranges,
    of: (id, term) => term.values.filter((one) => joined.get(JSON.stringify([term.relation, term.direction, one]))?.has(id) === true),
  };
}

/** A value an order reads as a cursor keeps it: one held, or none, its text cut on a whole character where it is long. */
function keptValue(value: unknown, most: number): unknown[] {
  if (value === undefined) return [];
  if (value === null || typeof value === "number" || typeof value === "boolean") return [value];
  const chars = Array.from(String(value));
  return chars.length > most ? [chars.slice(0, most).join(""), 1] : [String(value)];
}

/** The key a cursor of an ordered list ends on: the record's K key and the values it was ordered by, its texts cut until the key fits one block. */
function positionKey(key: Key, values: readonly unknown[]): Key | undefined {
  for (let most = MOST_CURSOR_TEXT; most >= 0; most = most === 0 ? -1 : Math.floor(most / 2)) {
    const at = encodeKey([...decodeKey(key), JSON.stringify(["order", values.map((value) => keptValue(value, most))])]);
    if (at.length <= MOST_CURSOR_KEY) return at;
  }
  return undefined;
}

/** Where an ordered list's page ended, read back from its cursor's key. */
function positionOf(after: Key, terms: number): { readonly key: Key; readonly values: readonly unknown[]; readonly cut: readonly boolean[] } | undefined {
  let tuple: ReturnType<typeof decodeKey>;
  try {
    tuple = decodeKey(after);
  } catch {
    return undefined;
  }
  if (tuple.length !== 5 || tuple[0] !== "K" || typeof tuple[4] !== "string") return undefined;
  let said: unknown;
  try {
    said = JSON.parse(tuple[4]);
  } catch {
    return undefined;
  }
  if (!Array.isArray(said) || said.length !== 2 || said[0] !== "order" || !Array.isArray(said[1]) || said[1].length !== terms) return undefined;
  const values: unknown[] = [];
  const cut: boolean[] = [];
  for (const one of said[1] as unknown[]) {
    if (!Array.isArray(one) || one.length > 2 || (one.length === 2 && (one[1] !== 1 || typeof one[0] !== "string"))) return undefined;
    if (one.length > 0 && !(one[0] === null || typeof one[0] === "string" || typeof one[0] === "number" || typeof one[0] === "boolean")) return undefined;
    values.push(one.length === 0 ? undefined : one[0]);
    cut.push(one.length === 2);
  }
  return { key: encodeKey(tuple.slice(0, 4)), values, cut };
}

/** What `narrowedPage` is asked. */
export interface NarrowedPageAsk {
  readonly where: readonly WhereTerm[];
  readonly order: readonly OrderTerm[];
  readonly limit: number;
  /** Where the last page ended: a K key in rank order, a position in order. */
  readonly after?: Key;
}

/** A narrowed page cut from the records a seat is served. */
export interface NarrowedPage {
  readonly items: readonly NarrowedEntry[];
  /** Where it ended, when more of what was read follows. */
  readonly cursor?: Key;
  /** How many records the ask reaches of those read. */
  readonly count: number;
  /** The cursor names no place an ordered list of this ask can hold: the page holds nothing. */
  readonly lost?: true;
}

/**
 * A PAGE OF THE RECORDS A SEAT IS SERVED, NARROWED AND IN ORDER: those
 * that meet every term of `where` as they are served, in `order`, ties in
 * the order they were added (rank), the page past `after`. Pure: what it
 * is handed is what it judges.
 */
export function narrowedPage(shown: readonly NarrowedEntry[], ask: NarrowedPageAsk, linked: LinkedOf): NarrowedPage {
  const limit = Math.max(0, Math.floor(ask.limit));
  const matched = ask.where.length === 0 ? [...shown] : shown.filter((one) => meetsWhere(one.node as never, ask.where, linked));
  const inRank = ask.order.length === 0;
  const values = new Map<string, unknown[]>();
  const valuesOf = (one: NarrowedEntry): unknown[] => {
    let held = values.get(one.node.id);
    if (!held) values.set(one.node.id, (held = orderValuesOf(one.node as never, ask.order)));
    return held;
  };
  const list = inRank ? matched : [...matched].sort((a, b) => compareByOrder(valuesOf(a), valuesOf(b), ask.order) || compareKeys(a.key, b.key));
  let start = 0;
  if (ask.after) {
    if (inRank) {
      const after = ask.after;
      start = list.findIndex((one) => compareKeys(one.key, after) > 0);
    } else {
      const at = positionOf(ask.after, ask.order.length);
      if (!at) return { items: [], count: matched.length, lost: true };
      // A value the cursor keeps cut stands with every value that begins with it.
      const asKept = (kept: readonly unknown[]): unknown[] => kept.map((value, n) => (at.cut[n] && value !== undefined && value !== null && String(value).startsWith(at.values[n] as string) ? at.values[n] : value));
      start = list.findIndex((one) => {
        const by = compareByOrder(asKept(valuesOf(one)), at.values, ask.order);
        return by !== 0 ? by > 0 : compareKeys(one.key, at.key) > 0;
      });
    }
    if (start < 0) start = list.length;
  }
  const items = list.slice(start, start + limit);
  const more = start + limit < list.length;
  const last = items.at(-1);
  const cursor = more && last ? (inRank ? last.key : positionKey(last.key, valuesOf(last))) : undefined;
  return { items, count: matched.length, ...(cursor ? { cursor } : {}) };
}

/**
 * A SEAT'S PAGE OF A KIND NARROWED AND IN ORDER, JUDGED IN MEMORY: every
 * record of it the seat is served (`servedWholeOf`), narrowed and ordered
 * as `narrowedPage` does, with the count of all it reaches, exact where the
 * whole of the kind was read. Its ranges are the read's, the kind's and
 * the links its relation terms read: a commit that changes the kind, or a
 * record a relation's term names, reads it again.
 */
export function readNarrowed<S extends AnySchema>(store: PortStore<S>, seat: Principal, ask: SeatPageAsk): Read {
  const { kind } = ask;
  const kindRange = layout.K.ofKind(kind);
  const asOf = store.head;
  const whole = servedWholeOf(store, seat, kind);
  const where = ask.where ?? [];
  const order = ask.order ?? [];
  const linked = linkedOf(store, seat, where);
  const afterKey = ask.after ? cursorKey(ask.after, kindRange) : undefined;
  const page = narrowedPage(whole.shown, { where, order, limit: ask.limit, ...(afterKey ? { after: afterKey } : {}) }, linked.of);
  const exact = !whole.cut && !linked.cut;
  const count: Count = { count: page.count, exact, asOf };
  const moved = ask.after && store.movedSince(kind, ask.after.asOf) ? { moved: true } : {};
  return {
    page: {
      kind,
      items: page.items.map((one) => one.node),
      ...(page.cursor ? { cursor: cursorAfter(page.cursor, asOf) } : {}),
      count,
      asOf,
      ...moved,
      ...(exact ? {} : { partly: true }),
      led: whole.led,
      narrowed: true,
      ...(order.length > 0 ? { ordered: true as const } : {}),
      ...(page.lost ? { lost: true as const } : {}),
    },
    ranges: [...whole.ranges, kindRange, ...linked.ranges],
  };
}
