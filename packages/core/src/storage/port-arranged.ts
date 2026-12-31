import type { AnyGraphNode } from "../graph/types.js";
import type { Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { toldTouches } from "../seen.js";
import { dayZoneOf } from "../store/day-zone.js";
import { isoToday } from "../days.js";
import { arrangedPage, declaredListOf } from "./arranged-page.js";
import type { Key, KeyRange } from "./key.js";
import { layout } from "./layouts.js";
import { cursorAfter, cursorKey } from "./seams.js";
import { memoOf, type ArrangedListsPart, type Lead, type PortStore, type Read, type SeatPageAsk } from "./port-store.js";

/*
 * LISTS IN THEIR DECLARED ORDER AND GROUPS, THROUGH THE PORT, AS A PART A
 * HOST LOADS APART (Graview HQ feature:f-port-store-serving-under-half):
 * `arrangedLists`, from `@graview/core/storage/arranged`, handed to
 * `openPortStore` in `parts`. A store opened without it refuses a page
 * asked in its declared arrangement (`PortPartNotLoaded`) rather than
 * answer it in rank order, so a host that serves no arranged list parses
 * none of the arranging.
 */

/** How many reads of a kind's budget an arranged list reads on through before it is arranged within what it read. */
const ARRANGED_READS = 16;

type Held = { readonly shown: readonly { readonly node: AnyGraphNode; readonly key: Key }[]; readonly ranges: readonly KeyRange[]; readonly led: Lead["by"]; readonly cut: boolean };

/** The records each seat is served of a kind for its arranged lists, read once a head and an instant, by store. */
const arrangedReads = new WeakMap<object, { readonly head: number; readonly instant: number; readonly held: Map<string, Held> }>();

/**
 * A SEAT'S PAGE OF A KIND'S LIST IN ITS DECLARED ORDER AND GROUPS
 * (`arranged-page.ts`): every record of the kind the seat is served, read
 * through its own sight-led read under the budget, arranged as the memory
 * store's list page arranges it, and the page past where the last one
 * ended cut from that. A cursor is a key in the kind's K range: the K key
 * of the record a page ended on and the place it stood (its group and what
 * it sorted by), so the next page goes on from that place however the
 * record moved since. Its ranges are the read's and the kind's, and a
 * commit that changes the kind, or a day turning, reads it again (`step`).
 * The records one seat is served of a kind are read once a head and an
 * instant, for every page and window of its list.
 */
function readArranged<S extends AnySchema>(store: PortStore<S>, seat: Principal, ask: SeatPageAsk): Read {
  const { kind } = ask;
  const kindRange = layout.K.ofKind(kind);
  const afterKey = ask.after ? cursorKey(ask.after, kindRange) : undefined;
  const asOf = store.head;
  /*
   * Every record the seat is served, up to the budget of them: a read cut
   * by its budget of rows judged is read on from where it stopped, so
   * which records are arranged turns on the records the seat is served,
   * not on how many it is not that come first. Past `ARRANGED_READS`
   * budgets of rows the list is arranged within what was read.
   */
  const instant = store.wallNow();
  let reads = arrangedReads.get(store);
  if (reads?.head !== asOf || reads.instant !== instant || reads.held.size >= 256) arrangedReads.set(store, (reads = { head: asOf, instant, held: new Map() }));
  const served = memoOf(reads.held, JSON.stringify([seat, kind, store.budget]), () => {
    let whole = store.read(seat, { kind, limit: store.budget });
    const items = [...whole.page.items];
    const ranges = [...whole.ranges, ...(whole.counted ?? [])];
    for (let read = 1; whole.page.cursor && items.length < store.budget && read < ARRANGED_READS; read++) {
      whole = store.read(seat, { kind, limit: store.budget - items.length, after: whole.page.cursor });
      items.push(...whole.page.items);
      ranges.push(...whole.ranges, ...(whole.counted ?? []));
    }
    const records = store.load(items.map((node) => node.id));
    const shown = items.flatMap((node, at) => (records[at] ? [{ node, key: store.kindKey(kind, records[at]!) }] : []));
    return { shown, ranges, led: whole.page.led, cut: whole.page.cursor !== undefined || whole.page.partly === true };
  });
  const zone = dayZoneOf(store.options);
  const today = isoToday(zone, instant);
  // A kind the seat sees none of is answered as a kind the app does not declare: nothing of its list's declaration is said.
  const declared = served.led === "nothing" ? undefined : declaredListOf(store.options.app.viewItems, kind);
  const page = arrangedPage({
    schema: store.options.app.schema,
    kind,
    list: declared,
    shown: served.shown,
    cut: served.cut,
    limit: ask.limit,
    ...(afterKey ? { after: afterKey } : {}),
    today,
    ...(zone !== undefined ? { timeZone: zone } : {}),
    touched: toldTouches(store.judged, seat),
    asOf,
  });
  const moved = ask.after && store.movedSince(kind, ask.after.asOf) ? { moved: true } : {};
  return {
    day: today,
    page: {
      kind,
      items: page.items.map((one) => one.node),
      ...(page.cursor ? { cursor: cursorAfter(page.cursor, asOf) } : {}),
      count: page.count,
      asOf,
      ...moved,
      ...(page.count.exact ? {} : { partly: true }),
      led: served.led,
      arranged: "declared",
      ...(page.lost ? { lost: true as const } : {}),
      ...(page.groups ? { groups: page.groups } : {}),
      ...(page.unsorted ? { unsorted: true as const } : {}),
      ...(page.ungrouped ? { ungrouped: true as const } : {}),
    },
    ranges: [...served.ranges, kindRange],
  };
}

/**
 * LISTS IN THEIR DECLARED ORDER AND GROUPS, for `openPortStore`'s `parts`:
 * a page asked with `arrangement: "declared"` (`SeatPageAsk.arrangement`)
 * is arranged as the memory store's list page arranges it.
 */
export const arrangedLists: ArrangedListsPart = Object.freeze({ part: "arranged lists" as const, read: readArranged });
