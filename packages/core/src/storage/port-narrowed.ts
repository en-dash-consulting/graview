import { isArchived } from "../graph/archived.js";
import type { AnyGraphNode } from "../graph/types.js";
import { compareByOrder, meetsWhere, orderValuesOf, type LinkedOf, type OrderTerm, type WhereTerm } from "../kind-where.js";
import { mayKeepField } from "../permissions/sight.js";
import type { Principal } from "../permissions/types.js";
import { namesUnseen } from "../ops/withheld.js";
import { MESSAGE_KIND } from "../rooms/shape.js";
import type { AnySchema } from "../schema/schema.js";
import { indexedPart } from "./field-index.js";
import { compareKeys, decodeKey, encodeKey, type Key, type KeyRange } from "./key.js";
import { hexOf, parsed } from "./kept.js";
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
 *   arrangement is, up to `NARROWED_MOST` of them (fewer where the store's
 *   budget is smaller), each matched as it is served, put in order, and
 *   the page past where the last one ended cut from that. A list of more
 *   than that is narrowed and ordered within the first it reads, and says
 *   so (`partly`, its count not exact): read again on every commit to the
 *   kind, a longer one would hold the thread for every act. A relation's term reads the links of each record
 *   it names that the seat sees. A window on it is read again when a commit
 *   changes the kind or a record a relation's term names.
 *
 * What is read never turns on the values asked of a field or an order: a
 * field kept from the seat matches nothing and sorts as missing, as the
 * records it is served hold it.
 */

/** How many reads of a kind's budget a list judged in memory reads on through before it is narrowed within what it read. */
const NARROWED_READS = 16;
/** The most records of a kind a list judged in memory reads for a seat, a commit at a time: past them it is narrowed and ordered within what it read. */
export const NARROWED_MOST = 2_000;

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
export function servedWholeOf<S extends AnySchema>(store: PortStore<S>, seat: Principal, kind: string, reads = NARROWED_READS, most = store.budget): ServedWhole {
  const asOf = store.head;
  const instant = store.wallNow();
  let held = wholeReads.get(store);
  if (held?.head !== asOf || held.instant !== instant || held.held.size >= 256) wholeReads.set(store, (held = { head: asOf, instant, held: new Map() }));
  const budget = Math.min(most, store.budget);
  const asked = JSON.stringify([seat, kind, budget, reads]);
  const kept = held.held.get(asked);
  if (kept) return kept;
  let whole = store.read(seat, { kind, limit: budget });
  const items = [...whole.page.items];
  const ranges = [...whole.ranges, ...(whole.counted ?? [])];
  for (let read = 1; whole.page.cursor && items.length < budget && read < reads; read++) {
    whole = store.read(seat, { kind, limit: budget - items.length, after: whole.page.cursor });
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
 * other way, each id under a budget of its own, as a record window judges
 * each of a record's relations: an id whose links run past it joins
 * nothing and the list says it is partly read, so what one id's links hold
 * never cuts another's short, and links past the budget never decide which
 * of the first are matched. A link whose own data names a record the seat
 * may not see is none of the seat's, as the memory store's view of the
 * seat drops it. An id the seat may not see and one no record has are
 * alike: nothing is joined to either.
 */
export function linkedOf<S extends AnySchema>(store: PortStore<S>, seat: Principal, where: readonly WhereTerm[], sees: (id: string) => boolean = (id) => {
  const record = store.recordOf(id);
  return record !== undefined && !isArchived(record.node) && store.shownTo(seat, id) !== undefined;
}): Linked {
  const joined = new Map<string, ReadonlySet<string>>();
  const ranges: KeyRange[] = [];
  let cut = false;
  const seesNamed = (id: string) => store.seesId(seat, id);
  for (const term of where) {
    if (!("relation" in term)) continue;
    const back = term.direction === "out" ? "in" : "out";
    for (const id of term.values) {
      const asked = JSON.stringify([term.relation, term.direction, id]);
      if (joined.has(asked)) continue;
      const range = layout.E.of(id, term.relation, back);
      ranges.push(range);
      let ids = new Set<string>();
      if (sees(id)) {
        let read = 0;
        for (const [key, value] of store.port.scan({ ...range, limit: store.budget + 1 })) {
          if (++read > store.budget) {
            cut = true;
            ids = new Set();
            break;
          }
          const data = parsed<{ data?: unknown }>(value).data;
          if (data !== undefined && namesUnseen(data, seesNamed)) continue;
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

/** Each list of records narrowed and ordered, by the records it was read from, the ask, and the links its terms read. */
const sortedLists = new WeakMap<readonly NarrowedEntry[], Map<string, { readonly linked: LinkedOf; readonly matched: readonly NarrowedEntry[]; readonly list: readonly NarrowedEntry[]; readonly valuesOf: (one: NarrowedEntry) => unknown[] }>>();

/**
 * A PAGE OF THE RECORDS A SEAT IS SERVED, NARROWED AND IN ORDER: those
 * that meet every term of `where` as they are served, in `order`, ties in
 * the order they were added (rank), the page past `after`. Pure: what it
 * is handed is what it judges.
 */
export function narrowedPage(shown: readonly NarrowedEntry[], ask: NarrowedPageAsk, linked: LinkedOf): NarrowedPage {
  const limit = Math.max(0, Math.floor(ask.limit));
  const inRank = ask.order.length === 0;
  // Narrowed and ordered once for every page and window of the same ask over the same records: a window is read again a commit at a time.
  let sorted = sortedLists.get(shown);
  if (!sorted) sortedLists.set(shown, (sorted = new Map()));
  const asked = JSON.stringify([ask.where, ask.order]);
  let held = sorted.get(asked);
  if (held?.linked !== linked) {
    const matched = ask.where.length === 0 ? [...shown] : shown.filter((one) => meetsWhere(one.node as never, ask.where, linked));
    const values = new Map<string, unknown[]>();
    const valuesOf = (one: NarrowedEntry): unknown[] => {
      let kept = values.get(one.node.id);
      if (!kept) values.set(one.node.id, (kept = orderValuesOf(one.node as never, ask.order)));
      return kept;
    };
    const list = inRank ? matched : [...matched].sort((a, b) => compareByOrder(valuesOf(a), valuesOf(b), ask.order) || compareKeys(a.key, b.key));
    if (sorted.size >= 64) sorted.clear();
    sorted.set(asked, (held = { linked, matched, list, valuesOf }));
  }
  const { matched, list, valuesOf } = held;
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
/** What each set of relation terms read, by the records of the seat's they narrow: once a head and an instant, as those are. */
const linkedReads = new WeakMap<readonly NarrowedEntry[], Map<string, Linked>>();

export function readNarrowed<S extends AnySchema>(store: PortStore<S>, seat: Principal, ask: SeatPageAsk): Read {
  const { kind } = ask;
  const kindRange = layout.K.ofKind(kind);
  const asOf = store.head;
  const whole = servedWholeOf(store, seat, kind, NARROWED_READS, NARROWED_MOST);
  const where = ask.where ?? [];
  const order = ask.order ?? [];
  let links = linkedReads.get(whole.shown);
  if (!links) linkedReads.set(whole.shown, (links = new Map()));
  const linkedAsked = JSON.stringify(where.filter((term) => "relation" in term));
  let linked = links.get(linkedAsked);
  if (!linked) {
    if (links.size >= 64) links.clear();
    links.set(linkedAsked, (linked = linkedOf(store, seat, where)));
  }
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
