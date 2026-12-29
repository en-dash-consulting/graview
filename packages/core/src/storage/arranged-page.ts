import type { AnyGraphNode } from "../graph/types.js";
import { arrangeable, type ArrangeGraph, type ArrangeNode, type Sort } from "../arrangement.js";
import { listGroup, listOpening } from "../kind-list.js";
import { shownList } from "../shown-list.js";
import type { AnySchema } from "../schema/schema.js";
import type { KindList } from "../views/types.js";
import { compareKeys, type Key } from "./key.js";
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
 * the page says so (`unsorted`); its groups still are.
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
  /** The K key of the record the last page ended on. */
  readonly after?: Key;
  /** Today, YYYY-MM-DD, on the app's clock: what a repeating date and the horizon read. */
  readonly today: string;
  readonly timeZone?: string;
  readonly asOf: number;
}

export interface ArrangedPage {
  readonly items: readonly ArrangedEntry[];
  /** More of the list lies past this page. */
  readonly more: boolean;
  /** The record the cursor ended on is on the list no more (changed, past the horizon, in a shut group, or gone): the page is empty and says the list moved. */
  readonly lost: boolean;
  /** How many records the list holds, every group's together: exact, or at least where the read was cut. */
  readonly count: Count;
  /** The list's groups in their order, where the declaration groups it. */
  readonly groups?: readonly SeatPageGroup[];
  /** The declared sort reads a value the port cannot work out for the seat (a computed field), so the records are not sorted by it. */
  readonly unsorted?: true;
}

/** A sort's keys, first to last tiebreak. */
function keysOf(sort: Sort | undefined): string[] {
  const keys: string[] = [];
  for (let at = sort, depth = 0; at && depth < 4; at = at.then, depth++) keys.push(at.by);
  return keys;
}

/** The records a declared arrangement reads, and nothing else: a sort or a group by a field reads the record alone. */
function graphOver(shown: readonly ArrangedEntry[]): ArrangeGraph {
  const byId = new Map(shown.map((one) => [one.node.id, one.node as unknown as ArrangeNode]));
  return { getNode: (id) => byId.get(id), allNodes: () => [...byId.values()], out: () => [], in: () => [] };
}

/** The page of a kind's declared list past `after`, arranged as `shownList` arranges it for the memory store's list page. */
export function arrangedPage(ask: ArrangedPageAsk): ArrangedPage {
  const { schema, kind, list, shown, cut } = ask;
  const limit = Math.max(0, Math.floor(ask.limit));
  const definition = schema.tryDefinition(kind);
  const opening = listOpening(list);
  // A key a declaration may not sort by is passed over as the memory store's arranging passes it; a computed one is worked out over a graph the port does not hold.
  const computed = keysOf(opening?.sort).some((key) => definition?.computed?.[key] !== undefined);
  const arrangement = { ...(opening?.sort && !computed ? { sort: opening.sort } : {}), ...(opening?.group ? { group: opening.group } : {}) };
  const keyOf = new Map(shown.map((one) => [one.node.id, one.key]));
  const arranged = shownList({
    schema,
    graph: graphOver(shown),
    kind,
    nodes: shown.map((one) => one.node as unknown as ArrangeNode),
    arrangement,
    offers: arrangeable(schema, kind),
    declaredGroup: listGroup(list?.group),
    today: ask.today,
    ...(ask.timeZone !== undefined ? { timeZone: ask.timeZone } : {}),
  });
  const ordered = arranged.nodes as unknown as readonly AnyGraphNode[];
  let start = 0;
  let lost = false;
  if (ask.after) {
    const after = ask.after;
    const at = ordered.findIndex((node) => compareKeys(keyOf.get(node.id)!, after) === 0);
    if (at < 0) lost = true;
    start = at + 1;
  }
  const items = lost ? [] : ordered.slice(start, start + limit).map((node) => ({ node, key: keyOf.get(node.id)! }));
  const more = !lost && start + limit < ordered.length;
  const exact = !cut;
  const count: Count = { count: arranged.arranged.nodes.length, exact, asOf: ask.asOf };
  const onPage = new Set(items.map((one) => one.node.id));
  const groups = arranged.grouped
    ? arranged.groups.map((group) => ({
        value: group.key === "" ? "" : group.value,
        label: group.label,
        count: { count: group.nodes.length, exact, asOf: ask.asOf },
        closed: group.closed,
        shut: group.shut,
        onPage: group.shut ? 0 : group.nodes.filter((node) => onPage.has(node.id)).length,
      }))
    : undefined;
  return { items, more, lost, count, ...(groups ? { groups } : {}), ...(computed ? { unsorted: true as const } : {}) };
}
