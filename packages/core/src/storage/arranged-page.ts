import type { AnyGraphNode } from "../graph/types.js";
import { arrangeable, throughEdges, withWorkedOut, type Arrangement, type ArrangeGraph, type ArrangeNode } from "../arrangement.js";
import { admitArrangement, compareSortValues, sortsOf, sortValuesOf } from "../arranging.js";
import { listGroup, listOpening, orderListGroups } from "../kind-list.js";
import { TOUCHED_MOMENTS } from "../graph/touched.js";
import { EMPTY_GRAPH } from "../document/template.js";
import { shownList } from "../shown-list.js";
import type { AnySchema } from "../schema/schema.js";
import type { KindList } from "../views/types.js";
import { kindListOf } from "../view-items.js";
import { compareKeys, decodeKey, encodeKey, type Key } from "./key.js";
import type { Count } from "./windows.js";

/*
 * A KIND'S LIST IN THE ORDER AND GROUPS ITS APP DECLARES, A PAGE AT A TIME,
 * THROUGH THE PORT (Graview HQ feature:f-page-opens-on-windows, piece 5).
 * A list item's `sort` and `group` (`views.items`, `kindListOf`) are how a
 * kind's list opens; the list page in memory draws it with `shownList`:
 * the lifecycle's horizon, the declared sort and its tiebreaks, the declared
 * groups in their order with the closed ones last and shut. Here the same
 * function arranges the records the seat is served, read through the
 * seat's own sight-led read, and the page is cut from what it answers, so a
 * page through the port holds what the memory store's list page draws for
 * the same seat, in the same places.
 *
 * Only records the seat is served are arranged, as they are served: a
 * record it may not see is in no group, no count and no place, and a field
 * it may not see sorts and groups as a field the record does not hold, as
 * the memory store's seat lens has it. A list the seat sees more of than
 * the read's budget is arranged within what the budget read, and says so
 * (`partly`, counts "at least").
 *
 * A computed field is worked out over the whole graph a seat sees, which a
 * port does not hold: a declared sort that reads one is not applied, and
 * the page says so (`unsorted`); its groups still are. The list is the one
 * the list page opens with nothing in its address and no design's own
 * opening, whatever roles its list item names; a grouping by anything but
 * a stored field is not applied (`ungrouped`), and a cursor in a group
 * that now holds nothing, of a grouping that is not by a choice or a yes
 * or no, names no place (`lost`). A seat judged record by record reads 16
 * budgets of rows at most, and its list is arranged within what it read.
 */

/** One of an arranged list's groups, as a page is told it. */
export interface SeatPageGroup {
  /** The group's value as the declaration and an address name it (`"todo"`, `"true"`); `""` for the group with nothing to say. */
  readonly value: string;
  /** Its heading: the option's label, "Yes" or "No", or "No <field>". */
  readonly label: string;
  /** How many records of the list it holds that the seat is served: exact, or at least `count` where the read was cut. */
  readonly count: Count;
  /** The declaration closes it: drawn after the open ones. */
  readonly closed: boolean;
  /** Closed and drawn shut: its records are on no page, only its count. */
  readonly shut: boolean;
  /** How many of this page's records are in it. A page's records are in its groups' order, so each group's are the next this many. */
  readonly onPage: number;
}

/** A record the seat is served, with its K key: what a cursor ends on. */
export interface ArrangedEntry {
  readonly node: AnyGraphNode;
  readonly key: Key;
}

export interface ArrangedPageAsk {
  readonly schema: AnySchema;
  readonly kind: string;
  /** The kind's list as its app declares it (`kindListOf`), if it declares one. */
  readonly list: KindList | undefined;
  /** Every record of the kind the seat is served, in rank order, as far as its read went. */
  readonly shown: readonly ArrangedEntry[];
  /** The read stopped under its budget: more the seat is served may lie past it. */
  readonly cut: boolean;
  readonly limit: number;
  /** Where the last page ended: the key of the cursor this function handed it (`ArrangedPage.cursor`). */
  readonly after?: Key;
  /** Whether the seat is told when each record was made and touched (`toldTouches`): what a list may sort by. */
  readonly touched: boolean;
  /** Today, YYYY-MM-DD, on the app's clock: what a repeating date and the horizon read. */
  readonly today: string;
  readonly timeZone?: string;
  readonly asOf: number;
}

export interface ArrangedPage {
  readonly items: readonly ArrangedEntry[];
  /** More of the list lies past this page. */
  readonly more: boolean;
  /** The cursor names no place on this list as it is arranged now (its declaration changed since): the page is empty and the list is read again from its start. */
  readonly lost: boolean;
  /** Where this page ended, when more follows: a key in the kind's K range, its record's K key and the place it stood. */
  readonly cursor?: Key;
  /** How many records the list holds, every group's together: exact, or at least where the read was cut. */
  readonly count: Count;
  /** The list's groups in their order, where the declaration groups it. */
  readonly groups?: readonly SeatPageGroup[];
  /** The declared sort reads a value the port cannot work out for the seat (a computed field, a far end's label), so the records are not sorted by it. */
  readonly unsorted?: true;
  /** The declared grouping reads a value the port cannot work out for the seat, so the records are not grouped by it. */
  readonly ungrouped?: true;
}

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === "object" && value !== null && !Array.isArray(value);
const isNames = (value: unknown): value is readonly string[] => Array.isArray(value) && value.every((one) => typeof one === "string");

/** A declared sort, held to its shape: a key, or `{ by, direction?, then? }` with a tiebreak of the same shape; undefined for anything else. */
function sortShaped(value: unknown, depth = 0): KindList["sort"] | undefined {
  if (typeof value === "string") return value;
  if (!isObject(value) || typeof value["by"] !== "string" || depth > 4) return undefined;
  const direction = value["direction"] === "asc" || value["direction"] === "desc" ? { direction: value["direction"] as "asc" | "desc" } : {};
  const then = value["then"] === undefined ? undefined : sortShaped(value["then"], depth + 1);
  return { by: value["by"], ...direction, ...(then !== undefined ? { then: then as never } : {}) };
}

/**
 * A KIND'S LIST AS ITS APP DECLARES IT (`kindListOf`), read from a
 * declaration a host hands as it is, held to its shape: a part that is not
 * the shape a list item's sort and group take is passed over, so a
 * declaration nobody checked arranges what it can and never stops a change
 * from reaching the windows that follow it.
 */
export function declaredListOf(items: unknown, kind: string): KindList | undefined {
  if (!Array.isArray(items)) return undefined;
  const list = kindListOf(items.filter((item) => isObject(item)) as never, kind);
  if (!list) return undefined;
  const sort = sortShaped(list.sort);
  const raw = list.group as unknown;
  const group: KindList["group"] | undefined =
    typeof raw === "string"
      ? raw
      : isObject(raw) && typeof raw["by"] === "string"
        ? { by: raw["by"], ...(isNames(raw["order"]) ? { order: raw["order"] } : {}), ...(isNames(raw["closed"]) ? { closed: raw["closed"] } : {}) }
        : undefined;
  return { ...(sort !== undefined ? { sort } : {}), ...(group !== undefined ? { group } : {}) };
}

/** A list this long or longer opens by name where nothing else orders it, as the list page's `LARGE_LIST` (`@graview/pages`). */
const LARGE_LIST = 40;

/** The longest text a cursor keeps of a value it sorts by: past it, two values that begin alike are taken as one. */
const MOST_CURSOR_TEXT = 120;

/** The most bytes a cursor's key takes, so a door seals every one in one block of its padding (`window-cursor.ts`). */
const MOST_CURSOR_KEY = 600;

/** The records a declared arrangement reads, and nothing else: a sort or a group by a stored field reads the record alone. */
function graphOver(shown: readonly ArrangedEntry[]): ArrangeGraph {
  const byId = new Map(shown.map((one) => [one.node.id, one.node as unknown as ArrangeNode]));
  // Nothing a stored sort or group works out walks the graph: it is the empty one, with the served records to look up.
  return { ...EMPTY_GRAPH, getNode: (id: string) => byId.get(id) } as unknown as ArrangeGraph;
}

/** A sort value as a cursor keeps it: one held, or none for a value the record does not hold, which sorts apart from a value held as null. */
const keptValue = (value: unknown, most: number): unknown[] => {
  if (value === undefined) return [];
  if (value === null || typeof value === "number" || typeof value === "boolean") return [value];
  // Anything else sorts by its words (`compare`): kept as them, cut on a whole character.
  const text = String(value);
  const chars = Array.from(text);
  // A text cut is marked so: a record whose text begins with it stands with it, and its rank orders them.
  return chars.length > most ? [chars.slice(0, most).join(""), 1] : [text];
};

/** The key a cursor ends on: the record's K key, its group, and what it sorted by, its text cut until the key fits one block. */
function cursorKeyOf(key: Key, group: string, values: readonly unknown[]): Key | undefined {
  for (let most = MOST_CURSOR_TEXT; most >= 0; most = most === 0 ? -1 : Math.floor(most / 2)) {
    const at = encodeKey([...decodeKey(key), JSON.stringify([group, values.map((value) => keptValue(value, most))])]);
    if (at.length <= MOST_CURSOR_KEY) return at;
  }
  return undefined;
}

/** Where an arranged list's page ended, read back from its cursor's key: the record's K key, its group and what it sorted by. */
interface Position {
  readonly key: Key;
  readonly group: string;
  readonly values: readonly unknown[];
  /** Which values are a text cut to fit the cursor. */
  readonly cut: readonly boolean[];
}

function positionOf(after: Key, sorts: number): Position | undefined {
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
  if (!Array.isArray(said) || said.length !== 2 || typeof said[0] !== "string" || !Array.isArray(said[1]) || said[1].length !== sorts) return undefined;
  const values: unknown[] = [];
  const cut: boolean[] = [];
  for (const one of said[1] as unknown[]) {
    if (!Array.isArray(one) || one.length > 2 || (one.length === 2 && (one[1] !== 1 || typeof one[0] !== "string"))) return undefined;
    values.push(one.length === 0 ? undefined : one[0]);
    cut.push(one.length === 2);
  }
  return { key: encodeKey(tuple.slice(0, 4)), group: said[0], values, cut };
}

/**
 * How the memory store's list page opens a kind's list when its address
 * says nothing (`ListPage`, `@graview/pages`): by the kind's natural time
 * newest first, or by name where the list is long, under the list item's
 * own sort and grouping, each key held to what the kind offers.
 */
function openingOf(schema: AnySchema, kind: string, list: KindList | undefined, size: number, touched: boolean): Arrangement {
  const definition = schema.tryDefinition(kind);
  const offers = withWorkedOut(schema, throughEdges(schema, arrangeable(schema, kind, { touched })));
  const when = definition?.fieldRoles?.["when"];
  const natural: Arrangement = when ? { sort: { by: when, direction: "desc" } } : size >= LARGE_LIST ? { sort: { by: "label", direction: "asc" } } : {};
  const declared = listOpening(list);
  const chosen = admitArrangement(declared ? { ...natural, ...declared } : natural, offers).arrangement;
  const declaredSort = declared?.sort;
  // A declared order keeps its tiebreak while the list is in that order.
  return chosen.sort && declaredSort?.then && chosen.sort.by === declaredSort.by && chosen.sort.direction === declaredSort.direction ? { ...chosen, sort: declaredSort } : chosen;
}

/** The page of a kind's declared list past `after`, arranged as `shownList` arranges it for the memory store's list page. */
export function arrangedPage(ask: ArrangedPageAsk): ArrangedPage {
  const { schema, kind, list, shown, cut } = ask;
  const limit = Math.max(0, Math.floor(ask.limit));
  const definition = schema.tryDefinition(kind);
  // A list read only in part is long: it opens as a long list does.
  const opened = openingOf(schema, kind, list, cut ? Infinity : shown.length, ask.touched);
  const fields = (definition?.fields.shape ?? {}) as Record<string, unknown>;
  // What a record holds itself; a computed value or a far end's label is worked out over a graph the port does not hold.
  const stored = (key: string): boolean => key === "label" || TOUCHED_MOMENTS.includes(key) || Object.hasOwn(fields, key);
  const unsorted = sortsOf(opened.sort).some((one) => !stored(one.by));
  const ungrouped = opened.group !== undefined && (!Object.hasOwn(fields, opened.group.by) || opened.group.bucket !== undefined);
  const arrangement: Arrangement = { ...(opened.sort && !unsorted ? { sort: opened.sort } : {}), ...(opened.group && !ungrouped ? { group: opened.group } : {}) };
  const keyOf = new Map(shown.map((one) => [one.node.id, one.key]));
  const graph = graphOver(shown);
  const declaredGroup = listGroup(list?.group);
  const offers = arrangeable(schema, kind, { touched: ask.touched });
  const arranged = shownList({
    schema,
    graph,
    kind,
    nodes: shown.map((one) => one.node as unknown as ArrangeNode),
    arrangement,
    offers,
    declaredGroup,
    today: ask.today,
    ...(ask.timeZone !== undefined ? { timeZone: ask.timeZone } : {}),
  });
  const ordered = arranged.nodes as unknown as readonly AnyGraphNode[];
  /*
   * WHERE EACH RECORD STANDS: its group's place, what it sorts by, then its
   * rank, which is how `arrange` keeps the records that tie. A cursor keeps
   * the last record's, so the next page goes on from that place however the
   * record moved since, as a list in rank order goes on from a rank.
   */
  const sorts = sortsOf(arrangement.sort);
  const ctx = { schema, graph, today: ask.today, ...(ask.timeZone !== undefined ? { timeZone: ask.timeZone } : {}) };
  const groupOf = new Map<string, string>();
  for (const group of arranged.groups) for (const node of group.nodes) groupOf.set(node.id, group.key);
  const groupField = arrangement.group ? offers.groups.find((offer) => offer.key === arrangement.group!.by) : undefined;
  const groupAt = (key: string): number | undefined => {
    if (!arranged.grouped) return 0;
    const at = arranged.groups.findIndex((group) => group.key === key);
    if (at >= 0) return at * 2;
    // A group that holds nothing now stands where the declaration orders it, between those that hold something.
    if (!declaredGroup || !groupField || (groupField.type !== "choice" && groupField.type !== "boolean")) return undefined;
    const keys = orderListGroups([...arranged.groups, { key, label: "", nodes: [] }], declaredGroup, { type: groupField.type, ...(groupField.options ? { options: groupField.options } : {}) }).map((group) => group.key);
    const placed = keys.indexOf(key);
    const before = keys.slice(0, placed).filter((one) => one !== key).length;
    return before * 2 - 1;
  };
  const valuesOf = (node: AnyGraphNode): unknown[] => sortValuesOf(ctx, node as unknown as ArrangeNode, sorts);
  let start = 0;
  let lost = false;
  if (ask.after) {
    const at = positionOf(ask.after, sorts.length);
    const group = at ? groupAt(at.group) : undefined;
    if (!at || group === undefined) lost = true;
    else {
      // A value the cursor keeps cut stands with every value that begins with it.
      const asKept = (values: unknown[]): unknown[] => values.map((value, n) => (at.cut[n] && value !== undefined && value !== null && String(value).startsWith(at.values[n] as string) ? at.values[n] : value));
      const past = (node: AnyGraphNode): boolean => {
        const byGroup = groupAt(groupOf.get(node.id) ?? "")! - group;
        if (byGroup !== 0) return byGroup > 0;
        const byValue = compareSortValues(asKept(valuesOf(node)), at.values, sorts);
        if (byValue !== 0) return byValue > 0;
        return compareKeys(keyOf.get(node.id)!, at.key) > 0;
      };
      // The record the page ended on, still on the list where it stood: the next page is the records after it, however its values compare (a text the cursor keeps cut, a null among values unsaid).
      const endedAt = ordered.findIndex((node) => compareKeys(keyOf.get(node.id)!, at.key) === 0);
      const stood = (node: AnyGraphNode): boolean => (groupOf.get(node.id) ?? "") === at.group && JSON.stringify(valuesOf(node).map((value, n) => keptValue(value, at.cut[n] ? Array.from(at.values[n] as string).length : MOST_CURSOR_TEXT))) === JSON.stringify(at.values.map((value, n) => (value === undefined ? [] : at.cut[n] ? [value, 1] : [value])));
      const ended = endedAt >= 0 && stood(ordered[endedAt]!) ? endedAt : -1;
      start = ended >= 0 ? ended + 1 : ordered.findIndex(past);
      if (start < 0) start = ordered.length;
    }
  }
  const items = lost ? [] : ordered.slice(start, start + limit).map((node) => ({ node, key: keyOf.get(node.id)! }));
  const more = !lost && start + limit < ordered.length;
  const last = items.at(-1);
  // A record whose id and group alone are too long for one block ends a page with no cursor: its list is read no further than that page.
  const cursor = more && last ? cursorKeyOf(last.key, groupOf.get(last.node.id) ?? "", valuesOf(last.node)) : undefined;
  const exact = !cut;
  const count: Count = { count: arranged.arranged.nodes.length, exact, asOf: ask.asOf };
  const onPage = new Set(items.map((one) => one.node.id));
  // A list with nothing in it is said as one that is not grouped: its groups say nothing a seat may read of its declaration.
  const groups =
    arranged.grouped && arranged.groups.length > 0
      ? arranged.groups.map((group) => ({
          value: group.key === "" ? "" : group.value,
          label: group.label,
          count: { count: group.nodes.length, exact, asOf: ask.asOf },
          closed: group.closed,
          shut: group.shut,
          onPage: group.shut ? 0 : group.nodes.filter((node) => onPage.has(node.id)).length,
        }))
      : undefined;
  // What a list's declaration reads is said only of a list the seat is served records of: an empty one says no more than a kind the app does not declare.
  const said = shown.length > 0;
  return { items, more, lost, count, ...(cursor ? { cursor } : {}), ...(groups ? { groups } : {}), ...(unsorted && said ? { unsorted: true as const } : {}), ...(ungrouped && said ? { ungrouped: true as const } : {}) };
}
